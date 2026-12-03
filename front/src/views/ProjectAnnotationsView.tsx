import { useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../design-system/components/Alert';
import { Button } from '../design-system/components/Button';
import { LoadingSpinner } from '../design-system/components/LoadingSpinner';
import { Typography } from '../design-system/components/Typography';
import { apiClient } from '../services/api';
import { downloadProjectAnnotations } from '../services/annotationCsv';
import type { ProjectAnnotations } from '../types/annotation';

type LoadResult =
  | { projectId: string; projectName: string; data: ProjectAnnotations }
  | { projectId: string; error: true };

export function ProjectAnnotationsView() {
  const { projectId = '' } = useParams<{ projectId: string }>();
  const [result, setResult] = useState<LoadResult | null>(null);
  const [filter, setFilter] = useState<{
    projectId: string;
    label: string;
  } | null>(null);
  const filterId = useId();
  const projectPath = `/projects/${projectId}`;

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.getProject(projectId),
      apiClient.getProjectAnnotations(projectId),
    ])
      .then(([project, data]) => {
        if (active) setResult({ projectId, projectName: project.name, data });
      })
      .catch(() => {
        if (active) setResult({ projectId, error: true });
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  const rows =
    result?.projectId === projectId && 'data' in result
      ? result.data.annotations
      : [];
  const labelCounts = new Map<string, number>();
  for (const { label } of rows) {
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  }
  const labels = [...labelCounts.keys()].sort((a, b) => a.localeCompare(b));
  const activeLabel =
    filter?.projectId === projectId && labelCounts.has(filter.label)
      ? filter.label
      : null;
  const visibleRows =
    activeLabel === null
      ? rows
      : rows.filter(({ label }) => label === activeLabel);

  return (
    <section className="mx-auto max-w-5xl space-y-4 p-6">
      <Link to={projectPath} className="text-link hover:text-link-hover">
        ← Back to project
      </Link>
      <Typography variant="h2">Project annotations</Typography>
      {result?.projectId !== projectId ? (
        <LoadingSpinner />
      ) : 'error' in result ? (
        <Alert variant="error" message="Could not load project annotations." />
      ) : (
        <>
          <Typography variant="body2">{result.projectName}</Typography>
          {result.data.annotations.length > 0 && (
            <Button
              type="button"
              onClick={() =>
                downloadProjectAnnotations(projectId, result.data.annotations)
              }
            >
              Download project CSV
            </Button>
          )}
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor={filterId}>Filter by label</label>
              <select
                id={filterId}
                className="rounded border px-2 py-1"
                value={activeLabel === null ? '' : `label:${activeLabel}`}
                onChange={({ target: { value } }) =>
                  setFilter(
                    value
                      ? { projectId, label: value.slice('label:'.length) }
                      : null,
                  )
                }
              >
                <option value="">All labels ({rows.length})</option>
                {labels.map((label) => (
                  <option key={label} value={`label:${label}`}>
                    {label || '(Blank label)'} ({labelCounts.get(label)})
                  </option>
                ))}
              </select>
              <p role="status" className="text-sm text-neutral-text-secondary">
                Showing {visibleRows.length} of {rows.length} saved annotations
              </p>
            </div>
          )}
          {result.data.skipped > 0 && (
            <Alert
              variant="warning"
              message="Some saved annotations are excluded from this list and the CSV because they are invalid or no longer match the document."
            />
          )}
          {result.data.annotations.length === 0 ? (
            <Typography variant="body1">No saved annotations yet.</Typography>
          ) : (
            <div className="overflow-x-auto">
              <table
                aria-label="Saved annotations"
                className="w-full text-left"
              >
                <thead className="bg-primary-light">
                  <tr>
                    {['Document', 'Excerpt', 'Label', 'Saved at'].map(
                      (column) => (
                        <th key={column} scope="col" className="p-3">
                          {column}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.id} className="border-b border-neutral-border">
                      <td className="p-3 align-top">
                        <Link
                          to={`${projectPath}/documents/${row.document_id}`}
                        >
                          {row.document_name ??
                            `Document ${row.document_id.slice(0, 8)}`}
                        </Link>
                      </td>
                      <td className="whitespace-pre-wrap break-words p-3 align-top">
                        {row.excerpt}
                      </td>
                      <td className="p-3 align-top">{row.label}</td>
                      <td className="p-3 align-top">
                        {row.saved_at ? (
                          <time dateTime={row.saved_at}>
                            {new Date(row.saved_at).toLocaleString()}
                          </time>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
