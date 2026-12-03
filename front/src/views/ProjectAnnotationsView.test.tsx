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
import type { ProjectAnnotation } from '../types/annotation';
import { ProjectAnnotationsView } from './ProjectAnnotationsView';

vi.mock('../services/api', () => ({
  apiClient: { getProject: vi.fn(), getProjectAnnotations: vi.fn() },
}));

afterEach(cleanup);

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
