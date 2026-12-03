import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from '../services/api';
import { downloadProjectAnnotations } from '../services/annotationCsv';
import type { ProjectAnnotation } from '../types/annotation';
import { ProjectAnnotationsView } from './ProjectAnnotationsView';

vi.mock('../services/api', () => ({
  apiClient: { getProject: vi.fn(), getProjectAnnotations: vi.fn() },
}));

vi.mock('../services/annotationCsv', () => ({
  downloadProjectAnnotations: vi.fn(),
}));

afterEach(cleanup);

const renderAnnotations = () =>
  render(
    <MemoryRouter initialEntries={['/projects/example/annotations']}>
      <Routes>
        <Route
          path="/projects/:projectId/annotations"
          element={<ProjectAnnotationsView />}
        />
      </Routes>
    </MemoryRouter>,
  );

it('counts exact labels across documents and filters the rows without reloading', async () => {
  const annotation = (
    id: string,
    document_id: string,
    excerpt: string,
    label: string,
  ): ProjectAnnotation => ({
    id,
    document_id,
    document_name: document_id + '.txt',
    excerpt,
    label,
    start: 0,
    end: excerpt.length,
    confidence: 1,
    source: 'manual',
    saved_at: null,
  });
  vi.mocked(apiClient.getProject).mockResolvedValue({
    name: 'Example project',
  });
  vi.mocked(apiClient.getProjectAnnotations).mockResolvedValue({
    annotations: [
      annotation('1', 'first', 'First excerpt', 'Theme'),
      annotation('2', 'second', 'Second excerpt', 'Theme'),
      annotation('3', 'second', 'Third excerpt', 'Action'),
    ],
    skipped: 0,
  });
  renderAnnotations();

  const filter = await screen.findByLabelText('Filter by label');
  const table = within(
    screen.getByRole('table', { name: 'Saved annotations' }),
  );
  expect(
    within(filter).getByRole('option', { name: 'Theme (2)' }),
  ).toBeVisible();
  expect(
    within(filter).getByRole('option', { name: 'Action (1)' }),
  ).toBeVisible();
  expect(table.getByText('Third excerpt')).toBeVisible();

  fireEvent.change(filter, { target: { value: 'label:Theme' } });
  expect(table.getByText('First excerpt')).toBeVisible();
  expect(table.getByText('Second excerpt')).toBeVisible();
  expect(table.queryByText('Third excerpt')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent(
    'Showing 2 of 3 saved annotations',
  );

  fireEvent.change(filter, { target: { value: '' } });
  expect(table.getByText('Third excerpt')).toBeVisible();
  expect(apiClient.getProjectAnnotations).toHaveBeenCalledTimes(1);
});

it('warns about dropped stale rows and exports only the validated rows', async () => {
  const valid: ProjectAnnotation = {
    id: '1',
    document_id: 'doc',
    document_name: 'example.txt',
    excerpt: 'B',
    label: 'Label',
    start: 1,
    end: 2,
    confidence: 1,
    source: 'manual',
    saved_at: null,
  };
  vi.mocked(apiClient.getProject).mockResolvedValue({
    name: 'Example project',
  });
  vi.mocked(apiClient.getProjectAnnotations).mockResolvedValue({
    annotations: [valid],
    skipped: 1,
  });
  renderAnnotations();

  expect(
    await screen.findByText(/excluded from this list and the CSV/),
  ).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Download project CSV' }));
  expect(downloadProjectAnnotations).toHaveBeenCalledWith('example', [valid]);
});
