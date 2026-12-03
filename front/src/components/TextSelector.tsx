import React, { useCallback, useEffect, useRef, useState } from 'react';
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
    label: string;
    confidence: number;
  }>;
}

const getTextOffset = (root: HTMLElement, node: Node, offset: number) => {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return range.toString().length;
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

    const text = selection.toString();
    const start = getTextOffset(root, range.startContainer, range.startOffset);
    const end = getTextOffset(root, range.endContainer, range.endOffset);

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
  }, [onSelection]);

  useEffect(() => {
    document.addEventListener('mouseup', handleSelection);
    return () => document.removeEventListener('mouseup', handleSelection);
  }, [handleSelection]);

  const renderHighlightedText = () => {
    let lastIndex = 0;
    const elements: JSX.Element[] = [];

    [...highlights]
      .sort((a, b) => a.start - b.start)
      .forEach((highlight, index) => {
        // Add text before highlight
        if (highlight.start > lastIndex) {
          elements.push(
            <span key={`text-${index}`}>
              {content.slice(lastIndex, highlight.start)}
            </span>,
          );
        }

        // Add highlighted text
        elements.push(
          <mark
            key={`highlight-${index}`}
            className="bg-primary-light rounded px-1 relative group"
            title={`${highlight.label} (${Math.round(highlight.confidence * 100)}%)`}
            style={{
              backgroundColor: `rgba(59, 130, 246, ${highlight.confidence})`,
            }}
          >
            {content.slice(highlight.start, highlight.end)}
          </mark>,
        );

        lastIndex = highlight.end;
      });

    // Add remaining text
    if (lastIndex < content.length) {
      elements.push(<span key="text-final">{content.slice(lastIndex)}</span>);
    }

    return elements;
  };

  return (
    <div className="relative">
      <div
        ref={contentRef}
        data-testid="annotatable-text"
        className="p-4 border rounded-lg bg-white font-mono whitespace-pre-wrap"
        style={{ userSelect: 'text' }}
      >
        {renderHighlightedText()}
      </div>

      {currentSelection && (
        <div className="absolute bottom-full left-0 bg-white shadow-lg rounded-lg p-2 mb-2">
          <Typography variant="caption">
            Selected: {currentSelection.text}
          </Typography>
        </div>
      )}
    </div>
  );
};
