import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import { apiRequest } from '../../lib/api';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';

interface KnowledgeDocRow {
  id: string;
  title: string;
  category: string;
  source_filename: string | null;
  is_active: boolean;
  created_at: string;
}

export const KnowledgeBaseManager: React.FC = () => {
  const { organizationId } = useAuth();
  const [docs, setDocs] = useState<KnowledgeDocRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Booking Policy');
  const [textContent, setTextContent] = useState('');
  const [filePayload, setFilePayload] = useState<{
    filename: string;
    mimeType: string;
    fileBase64: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('knowledge_documents')
      .select('id, title, category, source_filename, is_active, created_at')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    setDocs((data || []) as KnowledgeDocRow[]);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFilePayload({
          filename: file.name,
          mimeType: file.type,
          fileBase64: reader.result,
        });
        if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/knowledge/upload', {
        method: 'POST',
        requireAuth: true,
        body: {
          title,
          category,
          textContent: filePayload ? undefined : textContent,
          ...(filePayload || {}),
        },
      });
      setModalOpen(false);
      setTitle('');
      setTextContent('');
      setFilePayload(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload knowledge document.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.from('knowledge_documents').delete().eq('id', id);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">AI Concierge Knowledge Base</h1>
          <p className="text-xs text-slate-500">
            Upload PDF, DOCX, TXT, or approved FAQs & policies. The AI Concierge retrieves strictly from these indexed chunks and live published services.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005861]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Upload Knowledge Document
        </button>
      </div>

      {loading ? (
        <div className="h-40 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : docs.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No AI knowledge documents indexed yet"
          description="Upload booking policies, cancellation rules, cultural heritage notes, or FAQs (PDF, DOCX, TXT) so the AI Concierge can answer customer questions accurately."
        />
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {docs.map((doc) => (
            <div key={doc.id} className="flex items-center justify-between gap-4 p-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <p className="text-sm font-bold text-slate-900">{doc.title}</p>
                  <StatusText status={doc.is_active ? 'active' : 'inactive'} />
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {doc.category}
                  {doc.source_filename ? ` · ${doc.source_filename}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(doc.id)}
                aria-label={`Delete ${doc.title}`}
                className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Index Knowledge Document">
        <form onSubmit={handleUpload} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="kb-title" className="block text-xs font-semibold text-slate-700">
              Document Title *
            </label>
            <input
              id="kb-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="kb-cat" className="block text-xs font-semibold text-slate-700">
              Knowledge Category *
            </label>
            <select
              id="kb-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="Booking Policy">Booking Policy</option>
              <option value="Cancellation Policy">Cancellation Policy</option>
              <option value="Price Policy">Price Policy</option>
              <option value="FAQ">FAQ</option>
              <option value="Organizational History">Organizational History</option>
              <option value="Cultural Information">Cultural Information</option>
              <option value="Performance Description">Performance Description</option>
              <option value="Package Description">Package Description</option>
              <option value="General">General</option>
            </select>
          </div>

          <div className="rounded-xl border border-dashed border-slate-300 bg-[#F1F8F7]/60 p-4 text-center">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white border border-slate-200 px-4 py-2 text-xs font-semibold text-[#006D77] hover:bg-slate-50">
              <Upload className="h-4 w-4" aria-hidden="true" />
              {filePayload ? filePayload.filename : 'Select PDF, DOCX, or TXT File'}
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleFileSelect}
                className="sr-only"
              />
            </label>
          </div>

          {!filePayload && (
            <div>
              <label htmlFor="kb-text" className="block text-xs font-semibold text-slate-700">
                Or Paste Approved Text / FAQ Content
              </label>
              <textarea
                id="kb-text"
                rows={5}
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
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
              className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
            >
              {busy ? 'Extracting & Indexing...' : 'Save & Index'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
