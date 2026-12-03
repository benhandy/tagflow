import { Card } from '../design-system/components/Card';
import { Typography } from '../design-system/components/Typography';

interface Suggestion {
  label: string;
  text?: string;
  confidence?: number;
}

function readSuggestion(value: unknown): Suggestion[] {
  if (!value || typeof value !== 'object') return [];
  if (!('label' in value) || typeof value.label !== 'string') return [];
  return [
    {
      label: value.label,
      text:
        'text' in value && typeof value.text === 'string'
          ? value.text
          : undefined,
      confidence:
        'confidence' in value && typeof value.confidence === 'number'
          ? value.confidence
          : undefined,
    },
  ];
}

export function AiSuggestions({
  suggestions,
}: {
  suggestions: { id: string; content: unknown }[];
}) {
  return (
    <section aria-label="AI suggestions">
      <Card className="space-y-2">
        <Typography variant="h3">AI suggestions</Typography>
        <Typography variant="body2">
          These suggestions are separate from your saved annotations.
        </Typography>
        <ul className="list-disc space-y-1 pl-5">
          {suggestions.map(({ id, content }) => {
            const entries =
              content &&
              typeof content === 'object' &&
              'entities' in content &&
              Array.isArray(content.entities)
                ? content.entities.flatMap(readSuggestion)
                : readSuggestion(content);
            return (
              <li key={id}>
                {entries.length === 0
                  ? 'No displayable suggestion was returned.'
                  : entries.map(({ label, text, confidence }, index) => (
                      <div key={index}>
                        <strong>{label}</strong>
                        {text && <> — {text}</>}
                        {confidence !== undefined && (
                          <> ({Math.round(confidence * 100)}% confidence)</>
                        )}
                      </div>
                    ))}
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
