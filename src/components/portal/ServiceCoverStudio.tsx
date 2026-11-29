import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FolderOpen,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabase';
import type { MediaAsset } from '../../types/database';
import { normalizeMediaAssets, ORGANIZATION_MEDIA_BUCKET } from '../../utils/galleryMedia';
import {
  buildServiceStoragePath,
  formatImageFileSize,
  validateServiceImageFile,
} from '../../utils/serviceMedia';

interface ServiceCoverStudioProps {
  organizationId: string;
  serviceName: string;
  serviceCategory: string;
  priceLabel: string;
  durationLabel?: string;
  coverImageUrl: string | null;
  onChangeCoverUrl: (nextUrl: string | null) => void;
  onUploadingChange?: (busy: boolean) => void;
}

export const ServiceCoverStudio: React.FC<ServiceCoverStudioProps> = ({
  organizationId,
  serviceName,
  serviceCategory,
  priceLabel,
  durationLabel,
  coverImageUrl,
  onChangeCoverUrl,
  onUploadingChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [aspectMode, setAspectMode] = useState<'card' | 'detail'>('card');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<{
    name: string;
    sizeLabel: string;
    dimensions?: string;
  } | null>(null);

  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveItems, setArchiveItems] = useState<MediaAsset[]>([]);

  useEffect(() => {
    onUploadingChange?.(uploading);
  }, [uploading, onUploadingChange]);

  const readImageDimensions = (src: string): Promise<string | undefined> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        resolve(img.naturalWidth && img.naturalHeight ? `${img.naturalWidth} × ${img.naturalHeight}` : undefined);
      };
      img.onerror = () => resolve(undefined);
      img.src = src;
    });

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    const validation = validateServiceImageFile({
      type: file.type,
      size: file.size,
      name: file.name,
    });

    if (!validation.valid) {
      setUploadError(validation.error || 'Invalid image file.');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setUploadError('Supabase client or organization session is unavailable.');
      return;
    }

    setUploading(true);
    const localObjectUrl = URL.createObjectURL(file);

    try {
      const dimensions = await readImageDimensions(localObjectUrl);
      const storagePath = buildServiceStoragePath(organizationId, file.name);

      const { error: upErr } = await supabase.storage
        .from(ORGANIZATION_MEDIA_BUCKET)
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (upErr) {
        throw new Error(upErr.message);
      }

      const { data: pub } = supabase.storage
        .from(ORGANIZATION_MEDIA_BUCKET)
        .getPublicUrl(storagePath);

      if (!pub?.publicUrl) {
        throw new Error('Uploaded file succeeded, but public URL could not be resolved.');
      }

      setFileMeta({
        name: file.name,
        sizeLabel: formatImageFileSize(file.size),
        dimensions,
      });
      onChangeCoverUrl(pub.publicUrl);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Unable to upload service cover image to Supabase Storage.'
      );
    } finally {
      URL.revokeObjectURL(localObjectUrl);
      setUploading(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void handleFileUpload(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileUpload(file);
    }
  };

  const toggleArchivePicker = async () => {
    const nextOpen = !archiveOpen;
    setArchiveOpen(nextOpen);
    if (!nextOpen || archiveItems.length > 0) return;

    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    setArchiveLoading(true);
    try {
      const { data } = await supabase
        .from('media_assets')
        .select('id, organization_id, title, description, category, media_type, file_url, storage_path, story_content, is_published, created_at')
        .eq('organization_id', organizationId)
        .eq('media_type', 'image')
        .order('created_at', { ascending: false })
        .limit(24);

      const normalized = normalizeMediaAssets(
        (data || []) as MediaAsset[],
        (storagePath) =>
          supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl
      ).filter((item) => Boolean(item.file_url));

      setArchiveItems(normalized);
    } finally {
      setArchiveLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-[#006D77]">
            Cover Photography
          </p>
          <p className="text-[11px] text-slate-500">
            Supabase Storage · Public Media
          </p>
        </div>

        <div
          role="group"
          aria-label="Preview aspect ratio"
          className="flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5"
        >
          <button
            type="button"
            onClick={() => setAspectMode('card')}
            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              aspectMode === 'card'
                ? 'bg-white text-[#006D77] shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            4:3 Card
          </button>
          <button
            type="button"
            onClick={() => setAspectMode('detail')}
            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              aspectMode === 'detail'
                ? 'bg-white text-[#006D77] shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            16:10 Banner
          </button>
        </div>
      </div>

      {/* Interactive Live Preview + Drag-and-Drop Stage */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`overflow-hidden rounded-xl border transition-colors ${
          dragging
            ? 'border-[#00B894] bg-[#F1F8F7] ring-2 ring-[#00B894]/25'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div
          className={`relative w-full overflow-hidden bg-[#F1F8F7] ${
            aspectMode === 'card' ? 'aspect-[4/3]' : 'aspect-[16/10]'
          }`}
        >
          {coverImageUrl ? (
            <>
              <img
                src={coverImageUrl}
                alt={serviceName || 'Service cover preview'}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 text-white">
                <p className="text-[11px] font-semibold text-[#6EE7B7]">
                  {serviceCategory || 'Performance Service'}
                  {durationLabel ? ` · ${durationLabel}` : ''}
                </p>
                <p className="mt-0.5 truncate text-sm font-bold">
                  {serviceName.trim() || 'Untitled Performance Service'}
                </p>
              </div>
            </>
          ) : (
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-6 text-center transition-colors hover:bg-[#E7F4F2]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#006D77]"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#006D77]/20 bg-white text-[#006D77] shadow-sm">
                {uploading ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : (
                  <UploadCloud className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {uploading
                    ? 'Uploading image to Supabase Storage...'
                    : 'Drop service cover image here or click to browse'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  JPG, PNG, or WEBP · Recommended ≥ 1200×900 · Max 8 MB
                </p>
              </div>
            </button>
          )}

          {uploading && coverImageUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/60 text-white backdrop-blur-[2px]">
              <Loader2 className="h-6 w-6 animate-spin text-[#00B894]" aria-hidden="true" />
              <span className="text-xs font-semibold">Uploading new cover image...</span>
            </div>
          )}
        </div>

        {/* Live Card Footer Preview Strip */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/75 px-4 py-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 truncate">
              {fileMeta
                ? `${fileMeta.name} · ${fileMeta.sizeLabel}${fileMeta.dimensions ? ` · ${fileMeta.dimensions}` : ''}`
                : coverImageUrl
                ? 'Active public showcase photography'
                : 'Live Customer Card Preview'}
            </p>
          </div>
          <span className="shrink-0 text-xs font-extrabold text-[#006D77] tabular-nums">
            {priceLabel}
          </span>
        </div>
      </div>

      {/* Studio Action Controls */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Upload service cover image file"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#006D77] bg-white px-3 py-2 text-xs font-semibold text-[#006D77] hover:bg-[#F1F8F7] disabled:opacity-50 transition-colors"
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          {coverImageUrl ? 'Replace Photo' : 'Upload Photo'}
        </button>

        <button
          type="button"
          disabled={uploading}
          onClick={() => void toggleArchivePicker()}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
            archiveOpen
              ? 'border-[#006D77] bg-[#F1F8F7] text-[#006D77]'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Media Archive
        </button>

        {coverImageUrl && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => {
              onChangeCoverUrl(null);
              setFileMeta(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove
          </button>
        )}
      </div>

      {uploadError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {uploadError}
        </div>
      )}

      {/* Existing Supabase Media Archive Selector */}
      {archiveOpen && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Select from Cultural Media Archive
            </p>
            <button
              type="button"
              onClick={() => setArchiveOpen(false)}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>

          {archiveLoading ? (
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="aspect-[4/3] rounded-lg bg-slate-200 animate-pulse" />
              ))}
            </div>
          ) : archiveItems.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-3 text-xs text-slate-500">
              <ImageIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span>No photographs uploaded to the Media Archive yet. Upload directly above.</span>
            </div>
          ) : (
            <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto pr-0.5">
              {archiveItems.map((asset) => {
                const isSelected = coverImageUrl === asset.file_url;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      if (asset.file_url) {
                        onChangeCoverUrl(asset.file_url);
                        setFileMeta(null);
                        setUploadError(null);
                      }
                    }}
                    title={asset.title}
                    className={`group relative aspect-[4/3] overflow-hidden rounded-lg border text-left transition-all ${
                      isSelected
                        ? 'border-[#00B894] ring-2 ring-[#00B894]/40'
                        : 'border-slate-200 hover:border-[#006D77]'
                    }`}
                  >
                    <img
                      src={asset.file_url || ''}
                      alt={asset.title}
                      className="h-full w-full object-cover"
                    />
                    {isSelected && (
                      <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#00B894] text-white shadow">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      {asset.title}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
