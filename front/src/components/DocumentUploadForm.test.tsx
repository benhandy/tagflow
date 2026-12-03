import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import {
  isSafeTextUploadFilename,
  MAX_TEXT_UPLOAD_BYTES,
  MAX_TEXT_UPLOAD_LABEL,
  TEXT_UPLOAD_ACCEPT,
} from '../constants/documentUpload';
import { ThemeProvider } from '../design-system/ThemeProvider';
import { apiClient } from '../services/api';
import { DocumentUploadForm } from './DocumentUploadForm';

vi.mock('../services/api', () => ({
  apiClient: { uploadTextDocument: vi.fn() },
}));

const AnnotatorDestination = () => {
  const { documentId } = useParams();
  return <p>Annotator document {documentId}</p>;
};

const renderUploadForm = () =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/projects/project-123']}>
        <Routes>
          <Route
            path="/projects/project-123"
            element={<DocumentUploadForm projectId="project-123" />}
          />
          <Route
            path="/projects/:projectId/documents/:documentId"
            element={<AnnotatorDestination />}
          />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );

const chooseFile = (file: File) =>
  fireEvent.change(screen.getByLabelText('Text file'), {
    target: { files: [file] },
  });

const submitUpload = () => {
  const form = screen.getByLabelText('Text file').closest('form');
  if (!form) throw new Error('Upload form was not rendered');
  fireEvent.submit(form);
};

const apiError = (code: string, status: number) =>
  Object.assign(new Error('private raw provider message'), {
    response: { data: { error: { code } }, status },
  });

const expectAccessibleAlert = (alert: HTMLElement) => {
  expect(alert).toHaveAttribute('role', 'alert');
  expect(alert).toHaveAttribute('tabindex', '0');
  expect(screen.getByRole('button', { name: 'Dismiss alert' })).toHaveAttribute(
    'type',
    'button',
  );
};

describe('DocumentUploadForm', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.mocked(apiClient.uploadTextDocument).mockReset();
  });

  it('uses the shared .txt accept rule and redirects to the new annotator document', async () => {
    renderUploadForm();
    const fileInput = screen.getByLabelText('Text file');
    expect(fileInput).toHaveAttribute('accept', TEXT_UPLOAD_ACCEPT);
    expect((fileInput as HTMLInputElement).tabIndex).toBe(0);

    vi.mocked(apiClient.uploadTextDocument).mockResolvedValueOnce({
      id: 'document-456',
    });

    const file = new File(['A short note.'], 'note.txt', {
      type: 'text/plain',
    });
    chooseFile(file);
    submitUpload();

    expect(
      await screen.findByText('Annotator document document-456'),
    ).toBeInTheDocument();
    expect(apiClient.uploadTextDocument).toHaveBeenCalledWith(
      'project-123',
      file,
    );
  });

  it('rejects a non-.txt file before sending the request', async () => {
    renderUploadForm();
    chooseFile(
      new File(['document'], 'notes.pdf', { type: 'application/pdf' }),
    );
    const alert = await screen.findByRole('alert');

    expect(alert).toHaveTextContent('Choose a .txt file.');
    expectAccessibleAlert(alert);
    submitUpload();
    expect(apiClient.uploadTextDocument).not.toHaveBeenCalled();
  });

  it('explains a MIME mismatch when the filename ends in .txt', async () => {
    renderUploadForm();
    chooseFile(
      new File(['not actually plain text'], 'notes.txt', {
        type: 'application/pdf',
      }),
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      "That file isn't recognized as plain text. Choose a plain-text .txt file.",
    );
    expectAccessibleAlert(alert);
    submitUpload();
    expect(apiClient.uploadTextDocument).not.toHaveBeenCalled();
  });

  it('rejects a file larger than the imported byte limit before upload', async () => {
    renderUploadForm();
    const oversizedFile = new File(
      [new Uint8Array(MAX_TEXT_UPLOAD_BYTES + 1)],
      'large.txt',
      { type: 'text/plain' },
    );
    chooseFile(oversizedFile);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Choose a file no larger than ${MAX_TEXT_UPLOAD_LABEL}.`,
    );
    submitUpload();
    expect(apiClient.uploadTextDocument).not.toHaveBeenCalled();
  });

  it.each(['../path.txt', '..%5Cpath.txt', 'bad%0Aname.txt'])(
    'rejects unsafe filename %s before upload',
    async (filename) => {
      renderUploadForm();
      const unsafeFile = new File(['text'], filename, {
        type: 'text/plain',
      });
      expect(isSafeTextUploadFilename(unsafeFile.name)).toBe(false);
      chooseFile(unsafeFile);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The filename contains unsupported characters.',
      );
      submitUpload();
      expect(apiClient.uploadTextDocument).not.toHaveBeenCalled();
    },
  );

  const maxFileSizeMessage = `Choose a file no larger than ${MAX_TEXT_UPLOAD_LABEL}.`;

  it.each([
    ['upload_file_type_invalid', 'Choose a .txt file.', 415],
    [
      'upload_file_mime_invalid',
      "That file isn't recognized as plain text. Choose a plain-text .txt file.",
      415,
    ],
    ['upload_file_too_large', maxFileSizeMessage, 413],
    [
      'upload_filename_invalid',
      'The filename contains unsupported characters. Rename the file and try again.',
      422,
    ],
    [
      'upload_file_invalid_utf8',
      'The file must contain valid UTF-8 text.',
      422,
    ],
    [
      'not_found',
      'This project is unavailable or you do not have access to it.',
      404,
    ],
  ] as const)(
    'maps the backend %s response to an Alert',
    async (code, message, status) => {
      vi.mocked(apiClient.uploadTextDocument).mockRejectedValueOnce(
        apiError(code, status),
      );
      renderUploadForm();
      chooseFile(
        new File(['valid UTF-8'], 'valid.txt', { type: 'text/plain' }),
      );
      submitUpload();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(message);
      expect(alert).not.toHaveTextContent('private raw provider message');
      expectAccessibleAlert(alert);
    },
  );

  it('uses the generic alert fallback for network, timeout, and unexpected server errors', async () => {
    const failures = [
      new Error('network unavailable'),
      new Error('request timeout'),
      apiError('internal_error', 500),
    ];

    for (const failure of failures) {
      vi.mocked(apiClient.uploadTextDocument).mockRejectedValueOnce(failure);
      const view = renderUploadForm();
      chooseFile(
        new File(['valid UTF-8'], 'valid.txt', { type: 'text/plain' }),
      );
      submitUpload();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        'Could not upload the file. Check your connection and try again.',
      );
      expect(alert).not.toHaveTextContent('network unavailable');
      expect(alert).not.toHaveTextContent('request timeout');
      expectAccessibleAlert(alert);
      view.unmount();
    }
  });
});
