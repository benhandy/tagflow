import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const documentText =
  'This browser test selects one known sentence for annotation.';

test('sign in, create, upload, annotate, save, and reopen a document', async ({
  page,
}) => {
  const password = process.env.TAGFLOW_SEED_ANNOTATOR_PASSWORD;
  if (!password) {
    throw new Error('TAGFLOW_SEED_ANNOTATOR_PASSWORD must be set for E2E.');
  }

  const projectName = `Playwright walkthrough ${Date.now()}`;

  await page.goto('/login');
  await page.getByLabel('Email').fill('annotator@tagflow.ai');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/projects\/?$/);

  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill(projectName);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: projectName })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Upload a document' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Batch Annotation' }),
  ).toHaveCount(0);

  await page.getByLabel('Text file').setInputFiles({
    name: 'playwright-sample.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(documentText, 'utf8'),
  });
  await page.getByRole('button', { name: 'Upload and annotate' }).click();
  await expect(
    page.getByRole('heading', { name: 'Document Annotation' }),
  ).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

  await page.getByTestId('annotatable-text').evaluate((element, phrase) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let textNode = walker.nextNode();

    while (textNode) {
      const text = textNode.textContent || '';
      const start = text.indexOf(phrase);
      if (start >= 0) {
        const range = document.createRange();
        range.setStart(textNode, start);
        range.setEnd(textNode, start + phrase.length);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        return;
      }
      textNode = walker.nextNode();
    }

    throw new Error('Known annotation text was not present in the document.');
  }, documentText);

  await expect(page.getByText(`Selected: ${documentText}`)).toBeVisible();
  await page.getByRole('button', { name: /positive/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Annotations (1)' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save Annotations' }).click();
  await expect(page.getByRole('heading', { name: projectName })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Annotations saved.');
  await expect(
    page.getByRole('heading', { name: 'Batch Annotation' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Documents (1)' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/[^/]+\/?$/);

  await page.getByRole('link', { name: 'View project annotations' }).click();
  await expect(
    page.getByRole('heading', { name: 'Project annotations' }),
  ).toBeVisible();
  const datasetRow = page
    .getByRole('table', { name: 'Saved annotations' })
    .getByRole('row')
    .filter({ hasText: documentText });
  await expect(datasetRow).toContainText('playwright-sample.txt');
  await expect(datasetRow).toContainText('positive');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project CSV' }).click();
  const csv = await downloaded;
  expect(csv.suggestedFilename()).toMatch(/^tagflow-.*-annotations\.csv$/);
  const csvText = await readFile(await csv.path(), 'utf8');
  expect(csvText.replace(/^\uFEFF/, '')).toMatch(
    /^document_id,document_name,excerpt,label,start,end,confidence,source,saved_at\r\n/,
  );
  expect(csvText).toContain(
    [
      '"playwright-sample.txt"',
      '"' + documentText + '"',
      '"positive"',
      '"0"',
      '"' + documentText.length + '"',
      '"1"',
      '"manual"',
    ].join(','),
  );
  await page.getByRole('link', { name: 'Back to project' }).click();

  await page
    .getByRole('button', {
      name: 'Open playwright-sample.txt for annotation',
    })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Annotations (1)' }),
  ).toBeVisible();
  await expect(page.locator('mark[title="positive (100%)"]')).toHaveText(
    documentText,
  );
});
