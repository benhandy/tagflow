import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BatchAnnotationProvider } from '../contexts/BatchAnnotationContext';
import { ThemeProvider } from '../design-system/ThemeProvider';
import { SelectableDocument } from './SelectableDocument';

const renderDocument = (filename: string | null) =>
  render(
    <ThemeProvider>
      <BatchAnnotationProvider>
        <SelectableDocument
          id="12345678-abcd-efgh"
          filename={filename}
          content="A short document preview."
          status="pending"
        />
      </BatchAnnotationProvider>
    </ThemeProvider>,
  );

describe('SelectableDocument', () => {
  afterEach(cleanup);

  it('shows the uploaded filename in the row and accessible name', () => {
    renderDocument('meeting-notes.txt');

    expect(screen.getByText('meeting-notes.txt')).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Open meeting-notes.txt for annotation',
      }),
    ).toBeInTheDocument();
  });

  it('uses a stable document label when a legacy file has no filename', () => {
    renderDocument(null);

    expect(screen.getByText('Document 12345678')).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Open Document 12345678 for annotation',
      }),
    ).toBeInTheDocument();
  });
});
