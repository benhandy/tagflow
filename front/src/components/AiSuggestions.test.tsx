import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { AiSuggestions } from './AiSuggestions';

afterEach(cleanup);

it('renders document labels and entity excerpts separately as AI suggestions', () => {
  render(
    <AiSuggestions
      suggestions={[
        { id: 'label', content: { label: 'topic', confidence: 0.9 } },
        {
          id: 'entities',
          content: { entities: [{ text: 'Avery Lane', label: 'PERSON' }] },
        },
      ]}
    />,
  );

  const region = within(screen.getByRole('region', { name: 'AI suggestions' }));
  expect(region.getByText('topic')).toBeVisible();
  expect(region.getByText('PERSON')).toBeVisible();
  expect(region.getByText(/Avery Lane/)).toBeVisible();
  expect(region.queryByRole('button')).not.toBeInTheDocument();
});
