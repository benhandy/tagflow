import React, { useState } from 'react';
import { Card } from '../design-system/components/Card';
import { Typography } from '../design-system/components/Typography';
import { TextSelector } from './TextSelector';
import { AnnotationToolbar } from './AnnotationToolbar';
import { Alert } from '../design-system/components/Alert';
import { LoadingSpinner } from '../design-system/components/LoadingSpinner';
import { Button } from '../design-system/components/Button';
import { AnnotationSaveConflict } from '../services/api';

interface DocumentAnnotatorProps {
  document: {
    id: string;
    content: string;
    annotations?: Array<{
      text: string;
      label: string;
      confidence: number;
      start: number;
      end: number;
    }>;
  };
  projectSchema: {
    labels: string[];
    type: string;
  };
  onSave: (annotations: any) => Promise<void>;
}

export const DocumentAnnotator: React.FC<DocumentAnnotatorProps> = ({
  document,
  projectSchema,
  onSave,
}) => {
  const [selection, setSelection] = useState<any>(null);
  const [annotations, setAnnotations] = useState(document.annotations || []);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnnotate = async (label: string) => {
    if (!selection) return;

    const overlap = annotations.find(
      (annotation) =>
        selection.start < annotation.end && annotation.start < selection.end,
    );
    if (overlap) {
      const excerpt =
        overlap.text.length > 80
          ? `${overlap.text.slice(0, 80)}…`
          : overlap.text;
      setError(
        `The selection overlaps "${excerpt}" (label: ${overlap.label}). Choose a non-overlapping span.`,
      );
      return;
    }

    const newAnnotation = {
      text: selection.text,
      label,
      confidence: 1, // Manual annotations get 100% confidence
      start: selection.start,
      end: selection.end,
    };

    setAnnotations((current) => [...current, newAnnotation]);
    setHasUnsavedChanges(true);
    setError(null);
    setSelection(null);
  };

  const handleSave = async () => {
    setLoading(true);
    setError(null);
    try {
      await onSave(annotations);
      setHasUnsavedChanges(false);
    } catch (error) {
      setError(
        error instanceof AnnotationSaveConflict
          ? 'Annotations changed after you opened this document. Your edits are still here. Open the document in another tab to review the latest version.'
          : 'Failed to save annotations',
      );
    } finally {
      setLoading(false);
    }
  };

  const annotationRowClasses =
    'flex min-h-[5rem] flex-wrap items-center justify-between gap-3 rounded bg-gray-50 p-2 sm:min-h-[3.5rem]';

  return (
    <Card className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <Typography variant="h3">Document Annotation</Typography>
        <div className="flex flex-col items-end gap-1">
          <Button
            variant="primary"
            onClick={handleSave}
            disabled={loading || !hasUnsavedChanges}
          >
            {loading ? <LoadingSpinner size="small" /> : 'Save Annotations'}
          </Button>
          <div role="status" aria-live="polite">
            <Typography variant="caption">
              {hasUnsavedChanges
                ? 'Unsaved changes. Additions and removals persist when you save.'
                : 'No unsaved changes.'}
            </Typography>
          </div>
        </div>
      </div>

      {error && (
        <Alert variant="error" message={error} onClose={() => setError(null)} />
      )}

      <AnnotationToolbar
        labels={projectSchema.labels}
        onAnnotate={handleAnnotate}
      />

      <TextSelector
        content={document.content}
        onSelection={setSelection}
        highlights={annotations}
      />

      <div className="mt-4">
        <Typography variant="h3" className="mb-2">
          Annotations ({annotations.length})
        </Typography>
        <div className="space-y-2">
          {annotations.length === 0 && !loading && !error ? (
            <div
              className={annotationRowClasses}
              role="status"
              aria-live="polite"
            >
              <div className="min-w-0 flex-1">
                <Typography variant="body2">
                  Select text, choose a label, then select Save Annotations.
                </Typography>
              </div>
            </div>
          ) : (
            annotations.map((ann, index) => (
              <div key={index} className={annotationRowClasses}>
                <div className="min-w-0 flex-1">
                  <Typography variant="body2" className="font-medium">
                    {ann.label}
                  </Typography>
                  <Typography variant="caption">"{ann.text}"</Typography>
                </div>
                <Typography variant="caption">
                  {Math.round(ann.confidence * 100)}% confident
                </Typography>
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  disabled={loading}
                  aria-label={`Remove ${ann.label} annotation for ${ann.text}`}
                  onClick={() => {
                    setAnnotations((current) =>
                      current.filter(
                        (_, currentIndex) => currentIndex !== index,
                      ),
                    );
                    setHasUnsavedChanges(true);
                  }}
                >
                  Remove
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </Card>
  );
};
