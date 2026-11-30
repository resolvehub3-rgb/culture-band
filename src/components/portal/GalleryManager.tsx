import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  Film,
  Globe,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { notifyPublicContentSync, useOrganization } from '../../contexts/OrganizationContext';
import { getSupabaseClient } from '../../lib/supabase';
import type { MediaAsset } from '../../types/database';
import {
  ALLOWED_GALLERY_IMAGE_MIME_TYPES,
  ALLOWED_GALLERY_VIDEO_MIME_TYPES,
  buildGalleryStoragePath,
  cleanStoragePath,
  computeGalleryStudioStats,
  filterAdminGalleryItems,
  normalizeMediaAssets,
  ORGANIZATION_MEDIA_BUCKET,
  validateGalleryUploadFile,
  type AdminGalleryStatusFilter,
} from '../../utils/galleryMedia';
import { extractOrganizationMediaPath, formatImageFileSize } from '../../utils/serviceMedia';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';

const GALLERY_CATEGORIES = [
  'Cultural Dance',
  'Drumming',
  'Music',
  'Costumes',
  'Performance Photo',
  'Performance Video',
  'Cultural Story',
  'Historical Archive',
] as const;

const ACCEPTED_MEDIA_ATTR = [
  ...ALLOWED_GALLERY_IMAGE_MIME_TYPES,
  ...ALLOWED_GALLERY_VIDEO_MIME_TYPES,
].join(',');

export const GalleryManager: React.FC = () => {
  const { organizationId, userId, hasPermission } = useAuth();
  const { refreshPublicData } = useOrganization();
  const canManage = hasPermission('media.manage');

  const [items, setItems] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<AdminGalleryStatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaAsset | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Modal form fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Cultural Dance');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [storyOnlyMode, setStoryOnlyMode] = useState(false);

  // File upload / preview state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFileKind, setSelectedFileKind] = useState<'image' | 'video' | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [existingMediaCleared, setExistingMediaCleared] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resolveItems = useCallback((rows: MediaAsset[]): MediaAsset[] => {
    const supabase = getSupabaseClient();
    if (!supabase) return normalizeMediaAssets(rows);
    return normalizeMediaAssets(
      rows,
      (storagePath) =>
        supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl
    );
  }, []);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from('media_assets')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (fetchErr) {
      setError(fetchErr.message);
      setLoading(false);
      return;
    }

    setItems(resolveItems((data || []) as MediaAsset[]));
    setLoading(false);
  }, [organizationId, resolveItems]);

  useEffect(() => {
    void load();

    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    const channel = supabase
      .channel(`portal-gallery-${organizationId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'media_assets',
          filter: `organization_id=eq.${organizationId}`,
        },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [load, organizationId]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const stats = useMemo(() => computeGalleryStudioStats(items), [items]);

  const filteredItems = useMemo(
    () =>
      filterAdminGalleryItems(items, {
        status: statusFilter,
        category: categoryFilter,
        searchQuery,
      }),
    [items, statusFilter, categoryFilter, searchQuery]
  );

  const clearSelectedFile = useCallback(() => {
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setSelectedFile(null);
    setSelectedFileKind(null);
    setLocalPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [localPreviewUrl]);

  const resetModalForm = useCallback(() => {
    clearSelectedFile();
    setEditingItem(null);
    setTitle('');
    setCategory('Cultural Dance');
    setDescription('');
    setIsPublished(true);
    setStoryOnlyMode(false);
    setExistingMediaCleared(false);
    setDragActive(false);
    setModalError(null);
  }, [clearSelectedFile]);

  const openCreateModal = () => {
    resetModalForm();
    setModalOpen(true);
  };

  const openEditModal = (item: MediaAsset) => {
    resetModalForm();
    setEditingItem(item);
    setTitle(item.title);
    setCategory(item.category || 'Cultural Dance');
    setDescription(item.story_content || item.description || '');
    setIsPublished(Boolean(item.is_published));
    setStoryOnlyMode(item.media_type === 'story' || (!item.file_url && !item.storage_path));
    setModalOpen(true);
  };

  const handleFilePicked = (file: File | null | undefined) => {
    if (!file) return;
    setModalError(null);

    const validation = validateGalleryUploadFile(file);
    if (!validation.valid || !validation.mediaType) {
      setModalError(validation.error || 'Invalid media file selected.');
      return;
    }

    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setSelectedFile(file);
    setSelectedFileKind(validation.mediaType);
    setLocalPreviewUrl(URL.createObjectURL(file));
    setStoryOnlyMode(false);
    setExistingMediaCleared(false);

    if (validation.mediaType === 'video' && category === 'Performance Photo') {
      setCategory('Performance Video');
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (busy) return;
    const dropped = e.dataTransfer.files?.[0];
    handleFilePicked(dropped);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || busy) return;

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    if (!trimmedTitle) {
      setModalError('Please enter a clear title for this gallery item.');
      return;
    }

    const willHaveExistingMedia =
      Boolean(editingItem) &&
      !existingMediaCleared &&
      !storyOnlyMode &&
      Boolean(editingItem?.file_url || editingItem?.storage_path);

    if (!storyOnlyMode && !selectedFile && !willHaveExistingMedia) {
      setModalError(
        'Upload a photo or video, or switch to Text Story Only to publish a written heritage entry.'
      );
      return;
    }

    if (storyOnlyMode && !trimmedDesc) {
      setModalError('Please enter the heritage story text before saving a text story entry.');
      return;
    }

    setBusy(true);
    setModalError(null);
    setError(null);
    setSuccessMsg(null);

    try {
      let nextFileUrl: string | null = editingItem?.file_url ?? null;
      let nextStoragePath: string | null = editingItem?.storage_path ?? null;
      let nextMediaType: MediaAsset['media_type'] = editingItem?.media_type ?? 'story';
      let oldPathToDelete: string | null = null;

      if (selectedFile && selectedFileKind) {
        const uploadPath = buildGalleryStoragePath(organizationId, selectedFile.name);
        const { error: uploadErr } = await supabase.storage
          .from(ORGANIZATION_MEDIA_BUCKET)
          .upload(uploadPath, selectedFile, {
            cacheControl: '3600',
            upsert: false,
            contentType: selectedFile.type,
          });

        if (uploadErr) {
          throw new Error(
            uploadErr.message ||
              'Failed to upload media to Supabase Storage. Ensure storage policies are applied.'
          );
        }

        const { data: pub } = supabase.storage
          .from(ORGANIZATION_MEDIA_BUCKET)
          .getPublicUrl(uploadPath);

        if (editingItem) {
          const previousPath =
            editingItem.storage_path || extractOrganizationMediaPath(editingItem.file_url);
          if (previousPath && previousPath !== uploadPath) {
            oldPathToDelete = cleanStoragePath(previousPath);
          }
        }

        nextStoragePath = uploadPath;
        nextFileUrl = pub.publicUrl;
        nextMediaType = selectedFileKind;
      } else if (storyOnlyMode || existingMediaCleared) {
        if (editingItem) {
          const previousPath =
            editingItem.storage_path || extractOrganizationMediaPath(editingItem.file_url);
          if (previousPath) {
            oldPathToDelete = cleanStoragePath(previousPath);
          }
        }
        nextStoragePath = null;
        nextFileUrl = null;
        nextMediaType = 'story';
      }

      const isHeritageStory =
        nextMediaType === 'story' ||
        category === 'Cultural Story' ||
        category === 'Historical Archive';

      if (editingItem) {
        const { error: updErr } = await supabase
          .from('media_assets')
          .update({
            title: trimmedTitle,
            description: trimmedDesc || null,
            category,
            media_type: nextMediaType,
            file_url: nextFileUrl,
            storage_path: nextStoragePath,
            story_content: isHeritageStory ? trimmedDesc || null : null,
            is_published: isPublished,
          })
          .eq('id', editingItem.id)
          .eq('organization_id', organizationId);

        if (updErr) throw new Error(updErr.message);

        if (oldPathToDelete) {
          await supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).remove([oldPathToDelete]);
        }

        setSuccessMsg(
          isPublished
            ? `Updated "${trimmedTitle}" and synced to the public gallery in real time.`
            : `Saved "${trimmedTitle}" as a hidden draft.`
        );
      } else {
        const { error: insErr } = await supabase.from('media_assets').insert({
          organization_id: organizationId,
          title: trimmedTitle,
          description: trimmedDesc || null,
          category,
          media_type: nextMediaType,
          file_url: nextFileUrl,
          storage_path: nextStoragePath,
          story_content: isHeritageStory ? trimmedDesc || null : null,
          is_published: isPublished,
          uploaded_by: userId,
        });

        if (insErr) throw new Error(insErr.message);

        setSuccessMsg(
          isPublished
            ? `Published "${trimmedTitle}" directly to the live website gallery.`
            : `Saved "${trimmedTitle}" to the private archive draft.`
        );
      }

      setModalOpen(false);
      resetModalForm();
      await Promise.all([load(), refreshPublicData()]);
    notifyPublicContentSync();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save gallery item.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublished = async (item: MediaAsset) => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || togglingId) return;

    setTogglingId(item.id);
    setError(null);
    setSuccessMsg(null);
    const nextPublished = !item.is_published;

    const { error: updErr } = await supabase
      .from('media_assets')
      .update({ is_published: nextPublished })
      .eq('id', item.id)
      .eq('organization_id', organizationId);

    setTogglingId(null);

    if (updErr) {
      setError(updErr.message);
      return;
    }

    setSuccessMsg(
      nextPublished
        ? `"${item.title}" is now live on the public gallery.`
        : `"${item.title}" is now hidden from public view.`
    );
    await Promise.all([load(), refreshPublicData()]);
    notifyPublicContentSync();
  };

  const handleDeleteItem = async (item: MediaAsset) => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || deletingId) return;

    setDeletingId(item.id);
    setError(null);
    setSuccessMsg(null);

    const { error: delErr } = await supabase
      .from('media_assets')
      .delete()
      .eq('id', item.id)
      .eq('organization_id', organizationId);

    if (delErr) {
      setError(delErr.message);
      setDeletingId(null);
      return;
    }

    const storageTarget = item.storage_path || extractOrganizationMediaPath(item.file_url);
    if (storageTarget) {
      await supabase.storage
        .from(ORGANIZATION_MEDIA_BUCKET)
        .remove([cleanStoragePath(storageTarget)]);
    }

    setConfirmDeleteId(null);
    setDeletingId(null);
    setSuccessMsg(`Deleted "${item.title}" from the gallery archive.`);
    await Promise.all([load(), refreshPublicData()]);
    notifyPublicContentSync();
  };

  const activePreviewUrl =
    localPreviewUrl || (!existingMediaCleared && !storyOnlyMode ? editingItem?.file_url || null : null);
  const activePreviewKind: 'image' | 'video' | null = selectedFileKind
    ? selectedFileKind
    : !existingMediaCleared && !storyOnlyMode && editingItem
    ? editingItem.media_type === 'video'
      ? 'video'
      : editingItem.media_type === 'image'
      ? 'image'
      : null
    : null;

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#00B894]">
            Media Archive &amp; Public Showcase
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            Public Gallery &amp; Cultural Archive
          </h1>
          <p className="mt-1 text-xs text-slate-500 max-w-2xl">
            Upload performance photos, cultural drumming videos, and heritage stories to Supabase Storage. Published updates appear automatically across the public gallery and landing showcase in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/gallery"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-[#006D77] hover:text-[#006D77] transition-colors"
          >
            <span>View Live Gallery</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#005861] transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Upload Gallery Media
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Architectural Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Items
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.totalItems}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Published Live
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#006D77] tabular-nums">
            {stats.publishedCount}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Photos &amp; Videos
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.visualCount}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Heritage Stories
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.storiesCount}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter gallery items by visibility"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-[#F1F8F7] p-1 w-fit"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'published', label: 'Published' },
              { id: 'draft', label: 'Hidden Draft' },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-[#006D77] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="sm:w-48">
            <label htmlFor="admin-gallery-category-filter" className="sr-only">
              Filter by category
            </label>
            <select
              id="admin-gallery-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#006D77] focus:outline-none"
            >
              <option value="All">All Categories</option>
              {GALLERY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="admin-gallery-search" className="sr-only">
              Search gallery archive
            </label>
            <input
              id="admin-gallery-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, story, category..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-[#006D77] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#00B894]/35 bg-[#F1F8F7] px-4 py-3 text-xs font-medium text-[#006D77]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00B894]" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Gallery Archive Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-80 rounded-xl border border-slate-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title="No gallery media published yet"
          description="Upload performance photos, Borborbor drumming videos, or cultural heritage stories to Supabase Storage to showcase them live on the public website."
          action={
            canManage ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white hover:bg-[#005861]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Upload First Gallery Item
              </button>
            ) : undefined
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching gallery items"
          description="Try resetting your category filter, status tab, or search term."
          action={
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setCategoryFilter('All');
                setSearchQuery('');
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const typeLabel =
              item.media_type === 'video'
                ? 'Video'
                : item.media_type === 'image'
                ? 'Photo'
                : 'Heritage Story';
            const isDeleting = confirmDeleteId === item.id;

            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
              >
                {/* Preview Surface */}
                <div className="relative aspect-[16/10] bg-[#F1F8F7] border-b border-slate-200 overflow-hidden">
                  {item.media_type === 'image' && item.file_url ? (
                    <img
                      src={item.file_url}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : item.media_type === 'video' && item.file_url ? (
                    <video
                      src={item.file_url}
                      muted
                      playsInline
                      preload="metadata"
                      controls
                      className="h-full w-full object-cover bg-slate-950"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#006D77]/20 bg-white text-[#006D77]">
                        <BookOpen className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="mt-3 text-xs font-bold text-slate-800">
                        Written Cultural Story
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 max-w-[220px]">
                        Published on the Cultural Heritage &amp; Oral Traditions archive.
                      </p>
                    </div>
                  )}
                </div>

                {/* Details & Actions */}
                <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-semibold text-[#006D77]">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{typeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <StatusText status={item.is_published ? 'published' : 'draft'} />
                    </div>

                    <h2 className="text-base font-extrabold text-slate-900 leading-snug">
                      {item.title}
                    </h2>

                    {(item.story_content || item.description) && (
                      <p className="text-xs leading-relaxed text-slate-600 line-clamp-3">
                        {item.story_content || item.description}
                      </p>
                    )}

                    <p className="text-[11px] text-slate-400 tabular-nums">
                      Added {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </div>

                  {canManage && (
                    <div className="border-t border-slate-100 pt-3">
                      {isDeleting ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-rose-700">
                            Remove permanently?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDeleteItem(item)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              {deletingId === item.id ? 'Deleting...' : 'Confirm Delete'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={togglingId === item.id}
                            onClick={() => void handleTogglePublished(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F1F8F7] px-3 py-1.5 text-xs font-semibold text-[#006D77] hover:bg-[#006D77] hover:text-white transition-colors disabled:opacity-60"
                          >
                            {item.is_published ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Hide</span>
                              </>
                            ) : (
                              <>
                                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Publish</span>
                              </>
                            )}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#006D77] hover:text-[#006D77] transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={`Delete ${item.title}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Upload / Edit Gallery Media Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!busy) {
            setModalOpen(false);
            resetModalForm();
          }
        }}
        title={editingItem ? 'Edit Gallery Item' : 'Upload Gallery Media or Cultural Story'}
        subtitle="Files upload directly to Supabase Storage (organization-media) and sync live to the public showcase."
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {modalError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Upload & Instant Preview */}
            <div className="lg:col-span-5 space-y-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">Media Format</span>
                <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-[#F1F8F7] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStoryOnlyMode(false);
                      setExistingMediaCleared(false);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      !storyOnlyMode
                        ? 'bg-white text-[#006D77] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Photo / Video
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearSelectedFile();
                      setStoryOnlyMode(true);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      storyOnlyMode
                        ? 'bg-white text-[#006D77] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Text Story Only
                  </button>
                </div>
              </div>

              {storyOnlyMode ? (
                <div className="rounded-xl border border-slate-200 bg-[#F1F8F7] p-6 text-center space-y-2.5">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#006D77]/20 bg-white text-[#006D77]">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-bold text-slate-900">
                    Written Heritage Story Mode
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    Publishes oral traditions, drum language explanations, and cultural notes on the Heritage page without requiring a photo or video file.
                  </p>
                </div>
              ) : (
                <>
                  <input
                    ref={fileInputRef}
                    id="gallery-file-input"
                    type="file"
                    accept={ACCEPTED_MEDIA_ATTR}
                    onChange={(e) => handleFilePicked(e.target.files?.[0])}
                    className="sr-only"
                  />

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!busy) setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    className={`overflow-hidden rounded-xl border transition-colors ${
                      dragActive
                        ? 'border-[#006D77] bg-[#F1F8F7]'
                        : 'border-slate-200 bg-[#F1F8F7]/60'
                    }`}
                  >
                    {activePreviewUrl && activePreviewKind ? (
                      <div className="space-y-2.5 p-2.5">
                        <div className="relative aspect-[16/10] overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                          {activePreviewKind === 'video' ? (
                            <video
                              src={activePreviewUrl}
                              muted
                              playsInline
                              controls
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <img
                              src={activePreviewUrl}
                              alt={title || 'Selected gallery preview'}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 px-1 text-[11px]">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-800">
                              {selectedFile
                                ? selectedFile.name
                                : editingItem?.title || 'Current media asset'}
                            </p>
                            <p className="text-slate-500 tabular-nums">
                              {selectedFile
                                ? `${selectedFileKind === 'video' ? 'Video' : 'Photo'} · ${formatImageFileSize(
                                    selectedFile.size
                                  )}`
                                : 'Stored in Supabase Storage'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#006D77] hover:border-[#006D77]"
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                clearSelectedFile();
                                setExistingMediaCleared(true);
                              }}
                              aria-label="Remove selected media"
                              className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:text-rose-600"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex w-full flex-col items-center justify-center px-5 py-8 text-center hover:bg-[#F1F8F7] transition-colors"
                      >
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#006D77]/20 bg-white text-[#006D77]">
                          <UploadCloud className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-xs font-bold text-slate-800">
                          Click or drop photo or performance video
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Images: JPG, PNG, WEBP up to 10 MB
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Film className="h-3 w-3 text-[#00B894]" aria-hidden="true" />
                          <span>Videos: MP4, WEBM, MOV up to 50 MB</span>
                        </p>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Right Column: Metadata & Story */}
            <div className="lg:col-span-7 space-y-4">
              <div>
                <label htmlFor="gallery-title" className="block text-xs font-semibold text-slate-700">
                  Title *
                </label>
                <input
                  id="gallery-title"
                  type="text"
                  required
                  placeholder="e.g. Hogbetsotso Grand Procession"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="gallery-category" className="block text-xs font-semibold text-slate-700">
                  Category *
                </label>
                <select
                  id="gallery-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                >
                  {GALLERY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="gallery-desc" className="block text-xs font-semibold text-slate-700">
                  {storyOnlyMode ? 'Cultural Story Content *' : 'Caption / Cultural Story'}
                </label>
                <textarea
                  id="gallery-desc"
                  rows={5}
                  required={storyOnlyMode}
                  placeholder="Share context about the dance rhythm, traditional regalia, venue, or historical significance..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-[#F1F8F7]/65 px-3.5 py-3 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#006D77] focus:ring-[#006D77]"
                />
                <span>
                  <span className="block font-bold text-slate-900">
                    Publish immediately to public website gallery
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Live items auto-display on /gallery and the landing page highlight grid immediately upon save.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setModalOpen(false);
                resetModalForm();
              }}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#006D77] px-5 py-2 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-50 transition-colors"
            >
              {busy
                ? selectedFile
                  ? 'Uploading & Saving...'
                  : 'Saving...'
                : editingItem
                ? 'Save Gallery Changes'
                : 'Publish Gallery Item'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
