import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DocumentAnnotator } from './DocumentAnnotator';

afterEach(cleanup);

function selectText(text: Text, start: number, end: number) {
  const range = document.createRange();
  range.setStart(text, start);
  range.setEnd(text, end);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  fireEvent.mouseUp(document);
}

it('rejects a nested selection on apply and saves an adjacent span', async () => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const existing = {
    text: 'ab',
    label: 'FIRST',
    confidence: 1,
    start: 2,
    end: 4,
  };
  render(
    <DocumentAnnotator
      document={{ id: 'doc', content: '😀abcd', annotations: [existing] }}
      projectSchema={{
        labels: ['FIRST', 'SECOND'],
        type: 'text_classification',
      }}
      onSave={onSave}
    />,
  );
  const source = screen.getByTestId('annotatable-text');
  const existingText = source.querySelector('mark')?.firstChild as Text;
  selectText(existingText, 1, 2);
  fireEvent.click(screen.getByRole('button', { name: /^SECOND/ }));

  expect(screen.getByRole('alert')).toHaveTextContent(
    'The selection overlaps "ab" (label: FIRST). Choose a non-overlapping span.',
  );
  expect(
    screen.getByRole('heading', { name: 'Annotations (1)' }),
  ).toBeVisible();
  expect(onSave).not.toHaveBeenCalled();
  expect(source.textContent).toBe('😀abcd');

  selectText(source.lastChild?.firstChild as Text, 0, 2);
  fireEvent.click(screen.getByRole('button', { name: /^SECOND/ }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save Annotations' }));
  });
  expect(onSave).toHaveBeenCalledWith([
    existing,
    { text: 'cd', label: 'SECOND', confidence: 1, start: 4, end: 6 },
  ]);
});
