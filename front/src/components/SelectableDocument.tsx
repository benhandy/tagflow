import React from 'react';
import { useBatchAnnotation } from '../contexts/BatchAnnotationContext';
import { Card } from '../design-system/components/Card';
import { Typography } from '../design-system/components/Typography';

interface SelectableDocumentProps {
  id: string;
  filename?: string | null;
  content: string;
  status: string;
  onClick?: () => void;
}

export const SelectableDocument: React.FC<SelectableDocumentProps> = ({
  id,
  filename,
  content,
  status,
  onClick,
}) => {
  const { isSelected, addDocument, removeDocument } = useBatchAnnotation();
  const selected = isSelected(id);
  const displayName = filename?.trim() || `Document ${id.slice(0, 8)}`;

  const handleSelectionChange = () => {
    if (selected) {
      removeDocument(id);
    } else {
      addDocument(id);
    }
  };

  return (
    <Card
      className={`
        p-4 transition-all
        ${selected ? 'border-primary-main bg-primary-light/10' : ''}
      `}
    >
      <div className="flex items-start space-x-4">
        <input
          type="checkbox"
          checked={selected}
          onChange={handleSelectionChange}
          aria-label={`Select document ${id} for batch annotation`}
          className="mt-1"
        />
        <button
          type="button"
          className="flex-1 text-left"
          onClick={onClick}
          aria-label={`Open ${displayName} for annotation`}
        >
          <Typography variant="body2" className="mb-1 font-medium">
            {displayName}
          </Typography>
          <Typography variant="body1" className="mb-2">
            {content.substring(0, 100)}
            {content.length > 100 ? '…' : ''}
          </Typography>
          <Typography variant="caption" color="secondary">
            Status: {status}
          </Typography>
        </button>
      </div>
    </Card>
  );
};
