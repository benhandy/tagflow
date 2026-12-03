import type { ProjectAnnotation } from '../types/annotation';

const columns = [
  'document_id',
  'document_name',
  'excerpt',
  'label',
  'start',
  'end',
  'confidence',
  'source',
  'saved_at',
] as const;

function csvCell(value: string | number | null): string {
  const text = String(value ?? '');
  // Force formula-like text to remain text when opened in a spreadsheet.
  const safeText =
    typeof value === 'string' &&
    (/^[\t\r\n]/u.test(text) || /^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(text))
      ? "'" + text
      : text;
  return '"' + safeText.replaceAll('"', '""') + '"';
}

export function serializeProjectAnnotations(rows: ProjectAnnotation[]): string {
  return (
    [
      columns.join(','),
      ...rows.map((row) =>
        columns.map((column) => csvCell(row[column])).join(','),
      ),
    ].join('\r\n') + '\r\n'
  );
}

export function downloadProjectAnnotations(
  projectId: string,
  rows: ProjectAnnotation[],
) {
  const file = new Blob(['\uFEFF', serializeProjectAnnotations(rows)], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tagflow-' + projectId + '-annotations.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
