import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TextSelector } from './TextSelector';

afterEach(cleanup);

describe('TextSelector', () => {
  it('reports offsets across highlighted text in the original content', () => {
    const onSelection = vi.fn();
    const { container } = render(
      <TextSelector
        content="abc def ghi"
        highlights={[
          { start: 4, end: 7, text: 'def', label: 'WORD', confidence: 0.9 },
        ]}
        onSelection={onSelection}
      />,
    );

    const textContainer = container.querySelector('.font-mono');
    const firstText = textContainer?.firstChild?.firstChild;
    const lastText = textContainer?.lastChild?.firstChild;
    expect(firstText).toBeInstanceOf(Text);
    expect(lastText).toBeInstanceOf(Text);

    const range = document.createRange();
    range.setStart(firstText as Text, 1);
    range.setEnd(lastText as Text, 2);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    fireEvent.mouseUp(document);

    expect(onSelection).toHaveBeenLastCalledWith({
      text: 'bc def g',
      start: 1,
      end: 9,
    });
  });

  it('keeps UTF-16 offsets and emits source text once with legacy overlaps', () => {
    const onSelection = vi.fn();
    const content = '😀 abc def';
    const { getByTestId, getByText } = render(
      <TextSelector
        content={content}
        highlights={[
          { start: 3, end: 6, text: 'abc', label: 'ONE', confidence: 1 },
          { start: 4, end: 6, text: 'bc', label: 'NESTED', confidence: 1 },
          { start: 5, end: 8, text: 'c d', label: 'OVERLAP', confidence: 1 },
          { start: 7, end: 10, text: 'bad', label: 'STALE', confidence: 1 },
        ]}
        onSelection={onSelection}
      />,
    );
    const textContainer = getByTestId('annotatable-text');
    expect(textContainer.textContent).toBe(content);
    expect(textContainer.querySelectorAll('mark')).toHaveLength(1);
    expect(
      getByText(/Some annotations could not be highlighted/),
    ).toBeVisible();

    const tail = textContainer.lastChild?.firstChild as Text;
    const range = document.createRange();
    range.setStart(tail, 1);
    range.setEnd(textContainer, textContainer.childNodes.length);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    fireEvent.mouseUp(document);

    // The emoji takes two UTF-16 code units, so "def" starts at 7.
    expect(onSelection).toHaveBeenLastCalledWith({
      text: 'def',
      start: 7,
      end: 10,
    });
  });
});
