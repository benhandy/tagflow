import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { TextSelector } from './TextSelector';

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
});
