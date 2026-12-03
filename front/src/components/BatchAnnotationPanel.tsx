import React, { useState } from 'react';
import axios from 'axios';
import { useBatchAnnotation } from '../contexts/BatchAnnotationContext';
import { annotationService } from '../services/annotation';
import { Button } from '../design-system/components/Button';
import { Alert } from '../design-system/components/Alert';
import { LoadingSpinner } from '../design-system/components/LoadingSpinner';
import { Typography } from '../design-system/components/Typography';
import { Card } from '../design-system/components/Card';

type BatchAnnotationError =
  'no-documents' | 'ai_not_configured' | 'ai_auth_failed' | 'generic';

const getBatchAnnotationError = (error: unknown): BatchAnnotationError => {
  if (axios.isAxiosError(error)) {
    const code = error.response?.data?.error?.code;
    if (code === 'ai_not_configured' || code === 'ai_auth_failed') {
      return code;
    }
  }
  return 'generic';
};

interface BatchAnnotationPanelProps {
  projectId: string;
  onComplete?: () => void;
}

export const BatchAnnotationPanel: React.FC<BatchAnnotationPanelProps> = ({
  projectId,
  onComplete,
}) => {
  const { selectedDocuments, clearSelection } = useBatchAnnotation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<BatchAnnotationError | null>(null);
  const [model, setModel] = useState<'gpt-3.5-turbo' | 'gpt-4'>(
    'gpt-3.5-turbo',
  );

  const handleAnnotate = async () => {
    if (selectedDocuments.length === 0) {
      setError('no-documents');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await annotationService.batchAnnotate(projectId, {
        documentIds: selectedDocuments,
        model,
      });
      if (result?.failed_document_ids?.length) {
        onComplete?.();
        setError('generic');
        return;
      }
      clearSelection();
      onComplete?.();
    } catch (caughtError) {
      setError(getBatchAnnotationError(caughtError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-4 mb-4">
      <div className="space-y-4">
        <Typography variant="h3">Batch Annotation</Typography>

        <div className="flex items-center space-x-4">
          <Typography variant="body2">
            Selected: {selectedDocuments.length} documents
          </Typography>

          <select
            value={model}
            onChange={(e) => setModel(e.target.value as typeof model)}
            className="px-2 py-1 border rounded"
          >
            <option value="gpt-3.5-turbo">GPT-3.5</option>
            <option value="gpt-4">GPT-4</option>
          </select>
        </div>

        {error && (
          <Alert
            variant="error"
            message={
              error === 'no-documents' ? (
                'Please select documents to annotate.'
              ) : error === 'ai_not_configured' ? (
                <>
                  No OpenAI API key is configured. Follow the{' '}
                  <a
                    href="https://github.com/benhandy/tagflow#first-five-minutes-annotate-a-sample-document"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    README setup step
                  </a>{' '}
                  to add one. Manual annotation still works.
                </>
              ) : error === 'ai_auth_failed' ? (
                <>
                  OpenAI authentication failed. The configured key may be
                  invalid or expired. Check your{' '}
                  <a
                    href="https://platform.openai.com/api-keys"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    OpenAI API keys
                  </a>
                  .
                </>
              ) : (
                'Failed to annotate documents. Please try again.'
              )
            }
            onClose={() => setError(null)}
          />
        )}

        <div className="flex space-x-4">
          <Button
            variant="primary"
            onClick={handleAnnotate}
            disabled={loading || selectedDocuments.length === 0}
          >
            {loading ? <LoadingSpinner size="small" /> : 'Annotate Selected'}
          </Button>

          <Button
            variant="secondary"
            onClick={clearSelection}
            disabled={loading || selectedDocuments.length === 0}
          >
            Clear Selection
          </Button>
        </div>
      </div>
    </Card>
  );
};
