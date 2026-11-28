import { GoogleGenAI } from '@google/genai';
import type { SupabaseClient } from '@supabase/supabase-js';
import mammoth from 'mammoth';
import {
  chunkDocumentText,
  cosineSimilarity,
  keywordOverlapScore,
} from '../../src/utils/knowledgeChunker';

function createGeminiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function extractDocumentText(params: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<string> {
  const lower = params.filename.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md') || params.mimeType.startsWith('text/')) {
    return params.buffer.toString('utf8');
  }

  if (
    lower.endsWith('.docx') ||
    params.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const res = await mammoth.extractRawText({ buffer: params.buffer });
    return res.value || '';
  }

  if (lower.endsWith('.pdf') || params.mimeType === 'application/pdf') {
    const ai = createGeminiClient();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is required to extract text from PDF documents.');
    }
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: params.buffer.toString('base64'),
            },
          },
          {
            text: 'Extract all readable text faithfully from this organizational document. Preserve headings and prices verbatim without summarizing or adding outside commentary.',
          },
        ],
      },
    });
    return response.text || '';
  }

  throw new Error('Unsupported document format. Please upload PDF, DOCX, or TXT.');
}

async function generateEmbedding(ai: GoogleGenAI, text: string): Promise<number[] | null> {
  try {
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: [text],
    });
    const values = res.embeddings?.[0]?.values;
    return Array.isArray(values) ? values.slice(0, 768) : null;
  } catch {
    return null;
  }
}

export async function indexKnowledgeDocument(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    title: string;
    category: string;
    sourceFilename?: string | null;
    storagePath?: string | null;
    rawContent: string;
    uploadedBy: string;
  }
) {
  const { data: doc, error: docErr } = await admin
    .from('knowledge_documents')
    .insert({
      organization_id: params.organizationId,
      title: params.title,
      category: params.category,
      source_filename: params.sourceFilename ?? null,
      storage_path: params.storagePath ?? null,
      raw_content: params.rawContent,
      uploaded_by: params.uploadedBy,
      is_active: true,
    })
    .select()
    .single();

  if (docErr || !doc) {
    throw new Error(docErr?.message || 'Failed to save knowledge document.');
  }

  const chunks = chunkDocumentText(params.rawContent);
  const ai = createGeminiClient();

  const rows: Array<{
    organization_id: string;
    document_id: string;
    chunk_index: number;
    content: string;
    embedding?: number[] | null;
  }> = [];

  for (let i = 0; i < chunks.length; i++) {
    const embedding = ai ? await generateEmbedding(ai, chunks[i]) : null;
    rows.push({
      organization_id: params.organizationId,
      document_id: doc.id,
      chunk_index: i,
      content: chunks[i],
      ...(embedding && embedding.length === 768 ? { embedding } : {}),
    });
  }

  if (rows.length > 0) {
    const { error: chunkErr } = await admin.from('knowledge_chunks').insert(rows);
    if (chunkErr) {
      throw new Error(chunkErr.message);
    }
  }

  return { document: doc, chunkCount: rows.length };
}

export async function retrieveRelevantKnowledge(
  admin: SupabaseClient,
  organizationId: string,
  query: string,
  limit = 5
): Promise<Array<{ title: string; category: string; content: string; score: number }>> {
  const { data: rows } = await admin
    .from('knowledge_chunks')
    .select('content, embedding, knowledge_documents!inner(title, category, is_active)')
    .eq('organization_id', organizationId)
    .eq('knowledge_documents.is_active', true)
    .limit(120);

  if (!rows || rows.length === 0) return [];

  const ai = createGeminiClient();
  const queryEmbedding = ai ? await generateEmbedding(ai, query) : null;

  const scored = rows.map((row) => {
    const docMeta = Array.isArray(row.knowledge_documents)
      ? row.knowledge_documents[0]
      : row.knowledge_documents;
    let vectorScore = 0;
    if (queryEmbedding && Array.isArray(row.embedding)) {
      vectorScore = cosineSimilarity(queryEmbedding, row.embedding as number[]);
    }
    const kwScore = keywordOverlapScore(query, row.content);
    const combined = queryEmbedding ? vectorScore * 0.7 + kwScore * 0.3 : kwScore;
    return {
      title: docMeta?.title || 'Approved Document',
      category: docMeta?.category || 'General',
      content: row.content,
      score: combined,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).filter((item) => item.score > 0.02 || scored.indexOf(item) < 2);
}
