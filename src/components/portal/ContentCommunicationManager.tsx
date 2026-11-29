import React, { useCallback, useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, Megaphone, MessageSquare, Plus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useOrganization } from '../../contexts/OrganizationContext';
import { getSupabaseClient } from '../../lib/supabase';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';

export const ContentCommunicationManager: React.FC<{
  mode: 'media' | 'documents' | 'announcements' | 'sms';
}> = ({ mode }) => {
  const { organizationId, userId } = useAuth();
  const { refreshPublicData } = useOrganization();
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(
    mode === 'documents' ? 'Constitution' : mode === 'media' ? 'Cultural Dance' : 'all_members'
  );
  const [description, setDescription] = useState('');
  const [accessLevel, setAccessLevel] = useState('executives');
  const [isPublished, setIsPublished] = useState(true);
  const [fileObj, setFileObj] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const table =
      mode === 'media'
        ? 'media_assets'
        : mode === 'documents'
        ? 'documents'
        : mode === 'announcements'
        ? 'announcements'
        : 'sms_logs';

    const { data } = await supabase
      .from(table)
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    setItems((data || []) as Array<Record<string, unknown>>);
    setLoading(false);
  }, [organizationId, mode]);

  useEffect(() => {
    void load();

    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    const table =
      mode === 'media'
        ? 'media_assets'
        : mode === 'documents'
        ? 'documents'
        : mode === 'announcements'
        ? 'announcements'
        : 'sms_logs';

    const channel = supabase
      .channel(`portal-cc-${table}-${organizationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `organization_id=eq.${organizationId}` },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [load, mode, organizationId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;
    setBusy(true);
    setError(null);

    try {
      if (mode === 'announcements') {
        const { error: err } = await supabase.from('announcements').insert({
          organization_id: organizationId,
          title: title.trim(),
          body: description.trim(),
          audience: category,
          published_by: userId,
        });
        if (err) throw new Error(err.message);
      } else if (mode === 'media') {
        let fileUrl: string | null = null;
        let storagePath: string | null = null;
        let mediaType: 'image' | 'video' | 'story' = 'story';

        if (fileObj) {
          storagePath = `${organizationId}/${Date.now()}-${fileObj.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          const { error: upErr } = await supabase.storage
            .from('organization-media')
            .upload(storagePath, fileObj);
          if (upErr) throw new Error(upErr.message);
          const { data: pub } = supabase.storage.from('organization-media').getPublicUrl(storagePath);
          fileUrl = pub.publicUrl;
          mediaType = fileObj.type.startsWith('video/') ? 'video' : 'image';
        }

        const { error: err } = await supabase.from('media_assets').insert({
          organization_id: organizationId,
          title: title.trim(),
          description: description.trim() || null,
          category,
          media_type: mediaType,
          file_url: fileUrl,
          storage_path: storagePath,
          story_content: mediaType === 'story' ? description.trim() : null,
          is_published: isPublished,
          uploaded_by: userId,
        });
        if (err) throw new Error(err.message);
      } else if (mode === 'documents') {
        if (!fileObj) throw new Error('Select a document file to upload to Supabase Storage.');
        const storagePath = `${organizationId}/${Date.now()}-${fileObj.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error: upErr } = await supabase.storage
          .from('organization-documents')
          .upload(storagePath, fileObj);
        if (upErr) throw new Error(upErr.message);

        const { data: signed } = await supabase.storage
          .from('organization-documents')
          .createSignedUrl(storagePath, 60 * 60 * 24 * 365);

        const { error: err } = await supabase.from('documents').insert({
          organization_id: organizationId,
          title: title.trim(),
          category,
          description: description.trim() || null,
          file_url: signed?.signedUrl || storagePath,
          storage_path: storagePath,
          file_size_bytes: fileObj.size,
          mime_type: fileObj.type,
          access_level: accessLevel,
          uploaded_by: userId,
        });
        if (err) throw new Error(err.message);
      }

      setModalOpen(false);
      setTitle('');
      setDescription('');
      setFileObj(null);
      await load();
      if (mode === 'announcements' || mode === 'media') {
        await refreshPublicData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {mode === 'media'
              ? 'Cultural Heritage & Media Library'
              : mode === 'documents'
              ? 'Organizational Document Archive'
              : mode === 'announcements'
              ? 'Announcements'
              : 'SasuSync SMS & Notification Logs'}
          </h1>
          <p className="text-xs text-slate-500">
            {mode === 'sms'
              ? 'Live delivery records from SasuSync SMS dispatches.'
              : 'All media and documents are stored in Supabase Storage with access controls.'}
          </p>
        </div>

        {mode !== 'sms' && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {mode === 'media'
              ? 'Upload Cultural Media / Story'
              : mode === 'documents'
              ? 'Upload Document'
              : 'Publish Announcement'}
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-40 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={
            mode === 'media'
              ? ImageIcon
              : mode === 'documents'
              ? FileText
              : mode === 'announcements'
              ? Megaphone
              : MessageSquare
          }
          title="No records yet"
          description="Real records stored in Supabase will appear here as soon as they are created."
        />
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {items.map((item) => (
            <div key={String(item.id)} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">
                  {String(item.title || item.template_key || 'Record')}
                </p>
                <p className="text-xs text-slate-600">
                  {String(item.description || item.body || item.message_body || '')}
                </p>
                {Boolean(item.recipient_phone) && (
                  <p className="text-[11px] font-mono text-slate-500">
                    To: {String(item.recipient_phone)}
                    {item.error_message ? ` · ${String(item.error_message)}` : ''}
                  </p>
                )}
              </div>
              <div className="shrink-0">
                {item.status ? (
                  <StatusText status={String(item.status)} />
                ) : typeof item.is_published === 'boolean' ? (
                  <StatusText status={item.is_published ? 'published' : 'draft'} />
                ) : item.access_level ? (
                  <span className="text-xs font-semibold text-[#006D77] capitalize">
                    {String(item.access_level).replace('_', ' ')}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          mode === 'media'
            ? 'Add Cultural Media or Heritage Story'
            : mode === 'documents'
            ? 'Upload Organizational Document'
            : 'Publish Announcement'
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="cc-title" className="block text-xs font-semibold text-slate-700">
              Title *
            </label>
            <input
              id="cc-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cc-cat" className="block text-xs font-semibold text-slate-700">
              {mode === 'announcements' ? 'Audience' : 'Category'}
            </label>
            <select
              id="cc-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {mode === 'announcements' ? (
                <>
                  <option value="all_members">All Members</option>
                  <option value="executives">Executives Only</option>
                  <option value="public">Public Website</option>
                </>
              ) : mode === 'documents' ? (
                <>
                  <option value="Constitution">Constitution</option>
                  <option value="Meeting Minutes">Meeting Minutes</option>
                  <option value="Resolution">Resolution</option>
                  <option value="Financial Statement">Financial Statement</option>
                  <option value="Agreement">Agreement</option>
                  <option value="Policy">Policy</option>
                  <option value="Letter">Letter</option>
                  <option value="Other">Other</option>
                </>
              ) : (
                <>
                  <option value="Cultural Dance">Cultural Dance</option>
                  <option value="Drumming">Drumming</option>
                  <option value="Music">Music</option>
                  <option value="Costumes">Costumes</option>
                  <option value="Cultural Story">Cultural Story</option>
                  <option value="Historical Archive">Historical Archive</option>
                  <option value="Performance Photo">Performance Photo</option>
                  <option value="Performance Video">Performance Video</option>
                </>
              )}
            </select>
          </div>

          {mode === 'documents' && (
            <div>
              <label htmlFor="cc-access" className="block text-xs font-semibold text-slate-700">
                Access Control Level
              </label>
              <select
                id="cc-access"
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="executives">Executives & Super Admin</option>
                <option value="members">All Registered Members</option>
                <option value="super_admin">Super Admin Confidential</option>
                <option value="public">Public</option>
              </select>
            </div>
          )}

          {(mode === 'media' || mode === 'documents') && (
            <div>
              <label htmlFor="cc-file" className="block text-xs font-semibold text-slate-700">
                Upload File {mode === 'documents' ? '*' : '(Optional for text stories)'}
              </label>
              <input
                id="cc-file"
                type="file"
                onChange={(e) => setFileObj(e.target.files?.[0] || null)}
                className="mt-1 w-full text-xs text-slate-600"
              />
            </div>
          )}

          <div>
            <label htmlFor="cc-desc" className="block text-xs font-semibold text-slate-700">
              {mode === 'announcements' ? 'Announcement Message *' : 'Description / Story Content'}
            </label>
            <textarea
              id="cc-desc"
              rows={4}
              required={mode === 'announcements'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          {mode === 'media' && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="rounded border-slate-300 text-[#006D77]"
              />
              Publish on public website gallery / heritage page
            </label>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white"
            >
              {busy ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
