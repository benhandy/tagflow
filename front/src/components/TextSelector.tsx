import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '../design-system/components/Alert';
import { Typography } from '../design-system/components/Typography';

interface Selection {
  text: string;
  start: number;
  end: number;
}

interface TextSelectorProps {
  content: string;
  onSelection: (selection: Selection | null) => void;
  highlights?: Array<{
    start: number;
    end: number;
    text: string;
    label: string;
    confidence: number;
  }>;
}

const getSourceOffset = (root: HTMLElement, node: Node, offset: number) => {
  const boundary = document.createRange();
  boundary.setStart(node, offset);
  boundary.collapse(true);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let lastEnd: number | null = null;

  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    const text = current as Text;
    const position = text.parentElement?.dataset.sourceStart;
    if (position === undefined) return null;
    const start = Number(position);
    if (text === node) return start + offset;
    // Element boundaries resolve to the start of the following source segment.
    if (boundary.comparePoint(text, 0) >= 0) return start;
    lastEnd = start + text.length;
  }

  return lastEnd;
};

export const TextSelector: React.FC<TextSelectorProps> = ({
  content,
  onSelection,
  highlights = [],
}) => {
  const [currentSelection, setCurrentSelection] = useState<Selection | null>(
    null,
  );
  const contentRef = useRef<HTMLDivElement>(null);

  const handleSelection = useCallback(() => {
    const selection = window.getSelection();
    const root = contentRef.current;
    if (!selection || selection.isCollapsed || !root) {
      setCurrentSelection(null);
      onSelection(null);
      return;
    }

    const range = selection.getRangeAt(0);
    if (
      !root.contains(range.startContainer) ||
      !root.contains(range.endContainer)
    ) {
      setCurrentSelection(null);
      onSelection(null);
      return;
    }

    const start = getSourceOffset(
      root,
      range.startContainer,
      range.startOffset,
    );
    const end = getSourceOffset(root, range.endContainer, range.endOffset);
    if (
      start === null ||
      end === null ||
      start >= end ||
      end > content.length
    ) {
      setCurrentSelection(null);
      onSelection(null);
      return;
    }
    const text = content.slice(start, end);

    setCurrentSelection({
      text,
      start,
      end,
    });

    onSelection({
      text,
      start,
      end,
    });
  }, [content, onSelection]);

  useEffect(() => {
    document.addEventListener('mouseup', handleSelection);
    return () => document.removeEventListener('mouseup', handleSelection);
  }, [handleSelection]);

  let lastIndex = 0;
  let skippedHighlights = false;
  const segments: JSX.Element[] = [];

  for (const highlight of [...highlights].sort((a, b) => a.start - b.start)) {
    const { start, end, text, label, confidence } = highlight;
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < lastIndex ||
      end <= start ||
      end > content.length ||
      content.slice(start, end) !== text
    ) {
      skippedHighlights = true;
      continue;
    }

    if (start > lastIndex) {
      segments.push(
        <span key={lastIndex} data-source-start={lastIndex}>
          {content.slice(lastIndex, start)}
        </span>,
      );
    }

    segments.push(
      <mark
        key={start}
        data-source-start={start}
        className="bg-primary-light rounded px-1 relative group"
        title={`${label} (${Math.round(confidence * 100)}%)`}
        style={{ backgroundColor: `rgba(0, 102, 204, ${confidence})` }}
      >
        {content.slice(start, end)}
      </mark>,
    );
    lastIndex = end;
  }

  if (lastIndex < content.length) {
    segments.push(
      <span key={lastIndex} data-source-start={lastIndex}>
        {content.slice(lastIndex)}
      </span>,
    );
  }

  return (
    <>
      {skippedHighlights && (
        <Alert
          variant="warning"
          message="Some annotations could not be highlighted because they overlap or no longer match the document. Review them in the Annotations list."
        />
      )}
      <div className="relative">
        <div
          ref={contentRef}
          data-testid="annotatable-text"
          className="p-4 border rounded-lg bg-white font-mono whitespace-pre-wrap"
          style={{ userSelect: 'text' }}
        >
          {segments}
        </div>

        {currentSelection && (
          <div className="absolute bottom-full left-0 bg-white shadow-lg rounded-lg p-2 mb-2">
            <Typography variant="caption">
              Selected: {currentSelection.text}
            </Typography>
          </div>
        )}
      </div>
    </>
  );
};
