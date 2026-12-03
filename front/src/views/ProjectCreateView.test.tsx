import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { ProjectCreateView } from './ProjectCreateView';
import { ThemeProvider } from '../design-system/ThemeProvider';
import { apiClient } from '../services/api';

vi.mock('../services/api', () => ({
  apiClient: { createProject: vi.fn() },
}));

const ProjectDestination = () => {
  const { projectId } = useParams();
  return <p>Project {projectId}</p>;
};

const renderProjectCreateView = () =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/projects/new']}>
        <Routes>
          <Route path="/projects/new" element={<ProjectCreateView />} />
          <Route path="/projects/:projectId" element={<ProjectDestination />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );

describe('ProjectCreateView', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.mocked(apiClient.createProject).mockReset();
  });

  it('creates a project and redirects to it', async () => {
    vi.mocked(apiClient.createProject).mockResolvedValueOnce({
      id: 'created-project',
    });
    renderProjectCreateView();

    fireEvent.change(screen.getByRole('textbox', { name: 'Project name' }), {
      target: { value: '  Reading queue  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));

    expect(
      await screen.findByText('Project created-project'),
    ).toBeInTheDocument();
    expect(apiClient.createProject).toHaveBeenCalledWith({
      name: 'Reading queue',
      schema: {
        type: 'text_classification',
        labels: ['positive', 'negative', 'neutral'],
        multi_label: false,
      },
    });
  });

  it('shows a project-name error through Alert when the API rejects the name', async () => {
    vi.mocked(apiClient.createProject).mockRejectedValueOnce({
      response: { data: { error: { code: 'project_name_invalid' } } },
    });
    renderProjectCreateView();

    fireEvent.change(screen.getByRole('textbox', { name: 'Project name' }), {
      target: { value: 'Example' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Project names must be 1 to 100 characters.',
    );
  });
});
