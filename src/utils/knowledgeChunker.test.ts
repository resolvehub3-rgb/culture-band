import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkDocumentText,
  cosineSimilarity,
  keywordOverlapScore,
} from './knowledgeChunker';

test('chunkDocumentText splits long text with overlap and preserves content', () => {
  const sample = Array.from({ length: 12 }, (_, i) => `Paragraph ${i + 1}. Efadzinam Borborbor Band performs traditional Ewe rhythms.`).join('\n\n');
  const chunks = chunkDocumentText(sample, 240, 40);
  assert.ok(chunks.length > 2);
  assert.ok(chunks[0].includes('Paragraph 1'));
  assert.ok(chunks[chunks.length - 1].includes('Paragraph 12'));
});

test('cosineSimilarity and keywordOverlapScore rank relevant text higher', () => {
  assert.equal(Math.round(cosineSimilarity([1, 0], [1, 0]) * 100), 100);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);

  const relevant = keywordOverlapScore('booking cancellation policy', 'Our booking cancellation policy requires 7 days notice.');
  const irrelevant = keywordOverlapScore('booking cancellation policy', 'Traditional drums are carved from cedar wood.');
  assert.ok(relevant > irrelevant);
});
