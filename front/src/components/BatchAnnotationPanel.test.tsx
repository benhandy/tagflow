import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BatchAnnotationPanel } from './BatchAnnotationPanel';
import {
  BatchAnnotationProvider,
  useBatchAnnotation,
} from '../contexts/BatchAnnotationContext';
import { ThemeProvider } from '../design-system/ThemeProvider';
import { annotationService } from '../services/annotation';

vi.mock('../services/annotation', () => ({
  annotationService: { batchAnnotate: vi.fn() },
}));

const apiError = (code: string, status: number) =>
  Object.assign(new Error('private provider response'), {
    isAxiosError: true,
    response: { data: { error: { code } }, status },
  });

const SelectTestDocument = () => {
  const { addDocument } = useBatchAnnotation();
  return (
    <button type="button" onClick={() => addDocument('test-document')}>
      Select test document
    </button>
  );
};

const renderPanel = (onComplete?: () => void) =>
  render(
    <ThemeProvider>
      <BatchAnnotationProvider>
        <SelectTestDocument />
        <BatchAnnotationPanel
          projectId="test-project"
          onComplete={onComplete}
        />
      </BatchAnnotationProvider>
    </ThemeProvider>,
  );

const submitSelectedDocument = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Select test document' }));
  fireEvent.click(screen.getByRole('button', { name: 'Annotate Selected' }));
};

describe('BatchAnnotationPanel AI setup errors', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.mocked(annotationService.batchAnnotate).mockReset();
  });

  it('links missing-key errors to setup and says manual annotation still works', async () => {
    vi.mocked(annotationService.batchAnnotate).mockRejectedValueOnce(
      apiError('ai_not_configured', 503),
    );
    renderPanel();
    submitSelectedDocument();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No OpenAI API key is configured.');
    expect(alert).toHaveTextContent('Manual annotation still works.');
    expect(
      screen.getByRole('link', { name: 'README setup step' }),
    ).toHaveAttribute(
      'href',
      'https://github.com/benhandy/tagflow#first-five-minutes-annotate-a-sample-document',
    );
  });

  it('links authentication failures to OpenAI key management without showing provider text', async () => {
    vi.mocked(annotationService.batchAnnotate).mockRejectedValueOnce(
      apiError('ai_auth_failed', 502),
    );
    renderPanel();
    submitSelectedDocument();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('OpenAI authentication failed.');
    expect(alert).toHaveTextContent('invalid or expired');
    expect(alert).not.toHaveTextContent('private provider response');
    expect(
      screen.getByRole('link', { name: 'OpenAI API keys' }),
    ).toHaveAttribute('href', 'https://platform.openai.com/api-keys');
  });

  it('uses the generic retry message for network errors', async () => {
    vi.mocked(annotationService.batchAnnotate).mockRejectedValueOnce(
      new Error('temporary connection failure'),
    );
    renderPanel();
    submitSelectedDocument();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Failed to annotate documents. Please try again.',
    );
    expect(alert).not.toHaveTextContent('temporary connection failure');
  });

  it('shows the generic fallback when some batch documents fail', async () => {
    vi.mocked(annotationService.batchAnnotate).mockResolvedValueOnce({
      failed_document_ids: ['test-document'],
    });
    const onComplete = vi.fn();
    renderPanel(onComplete);
    submitSelectedDocument();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to annotate documents. Please try again.',
    );
    expect(onComplete).toHaveBeenCalledOnce();
  });
});
