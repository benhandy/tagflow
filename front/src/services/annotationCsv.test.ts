import { expect, it } from 'vitest';
import type { ProjectAnnotation } from '../types/annotation';
import { serializeProjectAnnotations } from './annotationCsv';

it('exports stable columns and preserves punctuation, line breaks, and Unicode', () => {
  const row: ProjectAnnotation = {
    id: 'row-1',
    document_id: 'doc-1',
    document_name: 'notes, café.txt',
    excerpt: 'She wrote "hi".\nNext line.',
    label: '  =formula-like text',
    start: 0,
    end: 26,
    confidence: 1,
    source: 'manual',
    saved_at: null,
  };
  expect(serializeProjectAnnotations([row])).toBe(
    'document_id,document_name,excerpt,label,start,end,confidence,source,saved_at\r\n' +
      '"doc-1","notes, café.txt","She wrote ""hi"".\nNext line.","\'  =formula-like text","0","26","1","manual",""\r\n',
  );
});
