import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  Quote,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { notifyPublicContentSync, useOrganization } from '../../contexts/OrganizationContext';
import { getSupabaseClient } from '../../lib/supabase';
import type { FounderProfile, OrganizationSettings } from '../../types/database';
import {
  ALLOWED_FOUNDER_IMAGE_MIME_TYPES,
  buildFounderStoragePath,
  extractFoundersFromSettings,
  getFounderInitials,
  mergeFoundersIntoSocialLinks,
  validateFounderInput,
  validateFounderPhotoFile,
} from '../../utils/founders';
import { cleanStoragePath, ORGANIZATION_MEDIA_BUCKET } from '../../utils/galleryMedia';
import { extractOrganizationMediaPath, formatImageFileSize } from '../../utils/serviceMedia';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';

const ACCEPTED_PORTRAIT_ATTR = ALLOWED_FOUNDER_IMAGE_MIME_TYPES.join(',');

export const FoundersManager: React.FC = () => {
  const { organizationId, hasPermission } = useAuth();
  const { refreshPublicData } = useOrganization();
  const canManage = hasPermission('settings.manage');

  const [settingsRow, setSettingsRow] = useState<OrganizationSettings | null>(null);
  const [founders, setFounders] = useState<FounderProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingFounder, setEditingFounder] = useState<FounderProfile | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal form fields
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [foundedYear, setFoundedYear] = useState('');
  const [displayOrder, setDisplayOrder] = useState('1');
  const [bio, setBio] = useState('');
  const [quote, setQuote] = useState('');

  // Portrait file state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [existingPhotoCleared, setExistingPhotoCleared] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resolveStorageUrl = useCallback((storagePath: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    return supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl;
  }, []);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from('organization_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (fetchErr) {
      setError(fetchErr.message);
      setLoading(false);
      return;
    }

    const row = (data as OrganizationSettings | null) || null;
    setSettingsRow(row);
    setFounders(extractFoundersFromSettings(row, resolveStorageUrl));
    setLoading(false);
  }, [organizationId, resolveStorageUrl]);

  useEffect(() => {
    void load();

    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    const channel = supabase
      .channel(`portal-founders-${organizationId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'organization_settings',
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

  const withPortraitCount = useMemo(
    () => founders.filter((f) => Boolean(f.photo_url)).length,
    [founders]
  );

  const clearSelectedFile = useCallback(() => {
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setSelectedFile(null);
    setLocalPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [localPreviewUrl]);

  const resetModalForm = useCallback(() => {
    clearSelectedFile();
    setEditingFounder(null);
    setName('');
    setRoleTitle('');
    setFoundedYear('');
    setDisplayOrder(String(founders.length + 1));
    setBio('');
    setQuote('');
    setExistingPhotoCleared(false);
    setDragActive(false);
    setModalError(null);
  }, [clearSelectedFile, founders.length]);

  const openCreateModal = () => {
    resetModalForm();
    setDisplayOrder(String(founders.length + 1));
    setModalOpen(true);
  };

  const openEditModal = (founder: FounderProfile) => {
    clearSelectedFile();
    setEditingFounder(founder);
    setName(founder.name);
    setRoleTitle(founder.role_title);
    setFoundedYear(founder.founded_year || '');
    setDisplayOrder(String(founder.display_order || 1));
    setBio(founder.bio || '');
    setQuote(founder.quote || '');
    setExistingPhotoCleared(false);
    setModalError(null);
    setModalOpen(true);
  };

  const handleFilePicked = (file: File | null | undefined) => {
    if (!file) return;
    setModalError(null);

    const validation = validateFounderPhotoFile(file);
    if (!validation.valid) {
      setModalError(validation.error || 'Invalid portrait photo selected.');
      return;
    }

    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setSelectedFile(file);
    setLocalPreviewUrl(URL.createObjectURL(file));
    setExistingPhotoCleared(false);
  };

  const persistFoundersList = async (nextList: FounderProfile[]) => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      throw new Error('Supabase client is not initialized.');
    }

    // Re-read latest social_links so concurrent edits to social URLs are preserved
    const { data: latestSettings, error: readErr } = await supabase
      .from('organization_settings')
      .select('id, social_links')
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (readErr) throw new Error(readErr.message);

    const mergedSocialLinks = mergeFoundersIntoSocialLinks(
      (latestSettings?.social_links as Record<string, unknown> | undefined) ||
        settingsRow?.social_links,
      nextList
    );

    if (latestSettings?.id) {
      const { error: updErr } = await supabase
        .from('organization_settings')
        .update({
          social_links: mergedSocialLinks,
          updated_at: new Date().toISOString(),
        })
        .eq('organization_id', organizationId);

      if (updErr) throw new Error(updErr.message);
    } else {
      const { error: insErr } = await supabase.from('organization_settings').insert({
        organization_id: organizationId,
        social_links: mergedSocialLinks,
      });

      if (insErr) throw new Error(insErr.message);
    }

    await Promise.all([load(), refreshPublicData()]);
    notifyPublicContentSync();
  };

  const handleSaveFounder = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || busy) return;

    const validation = validateFounderInput({ name, roleTitle });
    if (!validation.valid) {
      setModalError(validation.error || 'Please check the founder details.');
      return;
    }

    setBusy(true);
    setModalError(null);
    setError(null);
    setSuccessMsg(null);

    try {
      let nextPhotoUrl: string | null = existingPhotoCleared
        ? null
        : editingFounder?.photo_url || null;
      let nextStoragePath: string | null = existingPhotoCleared
        ? null
        : editingFounder?.storage_path || null;
      let oldPathToRemove: string | null = null;

      if (selectedFile) {
        const uploadPath = buildFounderStoragePath(organizationId, selectedFile.name);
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
              'Failed to upload portrait photo to Supabase Storage. Ensure storage policies are applied.'
          );
        }

        const { data: pub } = supabase.storage
          .from(ORGANIZATION_MEDIA_BUCKET)
          .getPublicUrl(uploadPath);

        if (editingFounder) {
          const previousPath =
            editingFounder.storage_path || extractOrganizationMediaPath(editingFounder.photo_url);
          if (previousPath && previousPath !== uploadPath) {
            oldPathToRemove = cleanStoragePath(previousPath);
          }
        }

        nextStoragePath = uploadPath;
        nextPhotoUrl = pub.publicUrl;
      } else if (existingPhotoCleared && editingFounder) {
        const previousPath =
          editingFounder.storage_path || extractOrganizationMediaPath(editingFounder.photo_url);
        if (previousPath) {
          oldPathToRemove = cleanStoragePath(previousPath);
        }
      }

      const parsedOrder = Math.max(1, Number.parseInt(displayOrder, 10) || founders.length + 1);
      const savedRecord: FounderProfile = {
        id:
          editingFounder?.id ||
          (typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `founder-${Date.now()}`),
        name: name.trim(),
        role_title: roleTitle.trim(),
        photo_url: nextPhotoUrl,
        storage_path: nextStoragePath,
        bio: bio.trim() || null,
        quote: quote.trim() || null,
        founded_year: foundedYear.trim() || null,
        display_order: parsedOrder,
      };

      const nextFounders = editingFounder
        ? founders.map((item) => (item.id === editingFounder.id ? savedRecord : item))
        : [...founders, savedRecord];

      await persistFoundersList(nextFounders);

      if (oldPathToRemove) {
        await supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).remove([oldPathToRemove]);
      }

      setModalOpen(false);
      resetModalForm();
      setSuccessMsg(
        editingFounder
          ? `Updated founder profile for "${savedRecord.name}" and synced to /about in real time.`
          : `Added founder "${savedRecord.name}" — now visible live on /about.`
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save founder profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveFounder = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= founders.length || busyId) return;

    const reordered = [...founders];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    const normalized = reordered.map((item, idx) => ({
      ...item,
      display_order: idx + 1,
    }));

    setBusyId(moved.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await persistFoundersList(normalized);
      setSuccessMsg(`Updated founder display order on /about.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder founders.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFounder = async (founder: FounderProfile) => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || busyId) return;

    setBusyId(founder.id);
    setError(null);
    setSuccessMsg(null);

    try {
      const remaining = founders.filter((f) => f.id !== founder.id);
      await persistFoundersList(remaining);

      const storageTarget =
        founder.storage_path || extractOrganizationMediaPath(founder.photo_url);
      if (storageTarget) {
        await supabase.storage
          .from(ORGANIZATION_MEDIA_BUCKET)
          .remove([cleanStoragePath(storageTarget)]);
      }

      setConfirmDeleteId(null);
      setSuccessMsg(`Removed "${founder.name}" from the Founders showcase.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove founder.');
    } finally {
      setBusyId(null);
    }
  };

  const activePreviewUrl =
    localPreviewUrl || (!existingPhotoCleared ? editingFounder?.photo_url || null : null);

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#00B894]">
            Founding Legacy &amp; Leadership Portraits
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            Founders &amp; Pioneers
          </h1>
          <p className="mt-1 text-xs text-slate-500 max-w-2xl">
            Curate founder names, portrait photography, titles, and founding stories in Supabase. Updates appear automatically on the public About page without refreshing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/about"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-[#006D77] hover:text-[#006D77] transition-colors"
          >
            <span>View Live About Page</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#005861] transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Founder
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Architectural Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Published Founders
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {founders.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            With Portrait Photo
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#006D77] tabular-nums">
            {withPortraitCount}
            <span className="ml-1 text-xs font-semibold text-slate-400">
              / {founders.length}
            </span>
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Public Showcase
          </p>
          <p className="mt-1 text-sm font-bold text-[#006D77]">
            Live Sync to /about
          </p>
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

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-96 rounded-xl border border-slate-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : founders.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No founders added yet"
          description="Add Efadzinam Borborbor Band founders with portrait photos, roles, and biographies. Every published profile renders automatically on the public About page."
          action={
            canManage ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white hover:bg-[#005861]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add First Founder
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {founders.map((founder, index) => {
            const isDeleting = confirmDeleteId === founder.id;
            const isBusy = busyId === founder.id;

            return (
              <article
                key={founder.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
              >
                {/* Portrait Frame (object-top protects faces) */}
                <div className="relative aspect-[4/4] bg-[#F1F8F7] border-b border-slate-200 overflow-hidden">
                  {founder.photo_url ? (
                    <img
                      src={founder.photo_url}
                      alt={`${founder.name} — ${founder.role_title}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F1F8F7] to-white">
                      <div className="flex h-20 w-20 items-center justify-center rounded-full border border-[#006D77]/20 bg-white text-2xl font-extrabold text-[#006D77]">
                        {getFounderInitials(founder.name)}
                      </div>
                      <p className="mt-3 text-xs font-semibold text-slate-600">
                        Portrait Photo Pending
                      </p>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => openEditModal(founder)}
                          className="mt-2.5 text-xs font-bold text-[#006D77] hover:underline"
                        >
                          Upload Portrait
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-semibold text-[#006D77]">{founder.role_title}</span>
                      {founder.founded_year && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Est. {founder.founded_year}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">#{index + 1}</span>
                    </div>

                    <h2 className="text-lg font-extrabold text-slate-900 leading-snug">
                      {founder.name}
                    </h2>

                    {founder.bio && (
                      <p className="text-xs leading-relaxed text-slate-600 line-clamp-4">
                        {founder.bio}
                      </p>
                    )}

                    {founder.quote && (
                      <div className="flex items-start gap-2 rounded-lg border border-slate-100 bg-[#F1F8F7]/65 p-3 text-xs italic text-slate-700">
                        <Quote className="h-3.5 w-3.5 text-[#00B894] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>&ldquo;{founder.quote}&rdquo;</span>
                      </div>
                    )}
                  </div>

                  {canManage && (
                    <div className="border-t border-slate-100 pt-3">
                      {isDeleting ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-rose-700">
                            Remove founder?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteFounder(founder)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              {isBusy ? 'Removing...' : 'Confirm Remove'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {founders.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={index === 0 || Boolean(busyId)}
                                  onClick={() => void handleMoveFounder(index, -1)}
                                  aria-label={`Move ${founder.name} up`}
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-[#006D77] hover:text-[#006D77] disabled:opacity-40"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === founders.length - 1 || Boolean(busyId)}
                                  onClick={() => void handleMoveFounder(index, 1)}
                                  aria-label={`Move ${founder.name} down`}
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-[#006D77] hover:text-[#006D77] disabled:opacity-40"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(founder)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#006D77] hover:text-[#006D77] transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(founder.id)}
                              aria-label={`Delete ${founder.name}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Remove</span>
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

      {/* Split-View Founder Portrait & Biography Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!busy) {
            setModalOpen(false);
            resetModalForm();
          }
        }}
        title={editingFounder ? `Edit Founder: ${editingFounder.name}` : 'Add Organization Founder'}
        subtitle="Portrait photos upload securely to Supabase Storage and reflect automatically on the public /about page."
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSaveFounder} className="space-y-5">
          {modalError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Studio Column: Portrait Upload & Live Frame */}
            <div className="lg:col-span-5 space-y-2.5">
              <span className="block text-xs font-semibold text-slate-700">
                Founder Portrait Photo
              </span>

              <input
                ref={fileInputRef}
                id="founder-portrait-input"
                type="file"
                accept={ACCEPTED_PORTRAIT_ATTR}
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
                className="sr-only"
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!busy) setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(false);
                  if (!busy) handleFilePicked(e.dataTransfer.files?.[0]);
                }}
                className={`overflow-hidden rounded-xl border transition-colors ${
                  dragActive
                    ? 'border-[#006D77] bg-[#F1F8F7]'
                    : 'border-slate-200 bg-[#F1F8F7]/65'
                }`}
              >
                {activePreviewUrl ? (
                  <div className="space-y-2.5 p-3">
                    <div className="relative aspect-[4/5] overflow-hidden rounded-lg border border-slate-200 bg-white">
                      <img
                        src={activePreviewUrl}
                        alt={name || 'Founder portrait preview'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-top"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {selectedFile
                            ? selectedFile.name
                            : editingFounder?.name || 'Current portrait'}
                        </p>
                        <p className="text-slate-500 tabular-nums">
                          {selectedFile
                            ? formatImageFileSize(selectedFile.size)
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
                            setExistingPhotoCleared(true);
                          }}
                          aria-label="Remove portrait photo"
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
                    className="flex w-full aspect-[4/5] flex-col items-center justify-center px-6 py-8 text-center hover:bg-[#F1F8F7] transition-colors"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#006D77]/20 bg-white text-[#006D77]">
                      <UploadCloud className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <p className="mt-3 text-xs font-bold text-slate-800">
                      Click or drop founder portrait
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      JPG, PNG, or WEBP up to 8 MB
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Portrait framing keeps faces centered cleanly
                    </p>
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: Biographical Specification */}
            <div className="lg:col-span-7 space-y-4">
              <div>
                <label htmlFor="founder-name" className="block text-xs font-semibold text-slate-700">
                  Founder Full Name *
                </label>
                <input
                  id="founder-name"
                  type="text"
                  required
                  placeholder="e.g. Togbe Kofi Mensah"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="founder-role" className="block text-xs font-semibold text-slate-700">
                  Founding Role / Title *
                </label>
                <input
                  id="founder-role"
                  type="text"
                  required
                  placeholder="e.g. Founder & Master Borborbor Drummer"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="founder-year" className="block text-xs font-semibold text-slate-700">
                    Founding Year / Tenure
                  </label>
                  <input
                    id="founder-year"
                    type="text"
                    placeholder="e.g. 2012"
                    value={foundedYear}
                    onChange={(e) => setFoundedYear(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="founder-order" className="block text-xs font-semibold text-slate-700">
                    Display Order
                  </label>
                  <input
                    id="founder-order"
                    type="number"
                    min={1}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="founder-bio" className="block text-xs font-semibold text-slate-700">
                  Founder Biography &amp; Cultural Legacy
                </label>
                <textarea
                  id="founder-bio"
                  rows={4}
                  placeholder="Share their vision, leadership journey, and contribution to preserving Borborbor drumming, dance, and choral heritage..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="founder-quote" className="block text-xs font-semibold text-slate-700">
                  Signature Quote or Guiding Principle (Optional)
                </label>
                <input
                  id="founder-quote"
                  type="text"
                  placeholder="e.g. Every drumbeat carries the gratitude and unity of our ancestors."
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                />
              </div>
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
                : editingFounder
                ? 'Save Founder Profile'
                : 'Publish Founder Profile'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
