import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '../design-system/ThemeProvider';
import { apiClient } from '../services/api';
import { ProjectView } from './ProjectView';

vi.mock('../services/api', () => ({
  apiClient: {
    getProject: vi.fn(),
    getProjectDocuments: vi.fn(),
  },
}));

vi.mock('../components/BatchAnnotationPanel', () => ({
  BatchAnnotationPanel: () => null,
}));

vi.mock('../components/DocumentUploadForm', () => ({
  DocumentUploadForm: () => null,
}));

vi.mock('../components/SelectableDocument', () => ({
  SelectableDocument: () => null,
}));

const renderProjectView = () =>
  render(
    <ThemeProvider>
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/projects/saved-project',
            state: { annotationsSaved: true },
          },
        ]}
      >
        <Routes>
          <Route path="/projects/:projectId" element={<ProjectView />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );

describe('ProjectView save confirmation', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.mocked(apiClient.getProject).mockResolvedValue({
      id: 'saved-project',
      name: 'Saved project',
      schema: { labels: ['positive', 'negative', 'neutral'] },
    });
    vi.mocked(apiClient.getProjectDocuments).mockResolvedValue([]);
  });

  it('announces successful saves until the user dismisses the message', async () => {
    renderProjectView();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Annotations saved.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss alert' }));

    await waitFor(() => {
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });
});
