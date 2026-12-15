import { expect, test, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

async function selectExcerpt(source: Locator, excerpt: string) {
  await source.evaluate((element, phrase) => {
    const start = (element.textContent ?? '').indexOf(phrase);
    if (start === -1) throw new Error('Expected excerpt was not displayed.');
    const end = start + phrase.length;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let offset = 0;
    let anchored = false;

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const next = offset + (node.textContent ?? '').length;
      if (!anchored && start < next) {
        range.setStart(node, start - offset);
        anchored = true;
      }
      if (anchored && end <= next) {
        range.setEnd(node, end - offset);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        return;
      }
      offset = next;
    }
    throw new Error('Expected excerpt could not be selected.');
  }, excerpt);
}

test('sign in, upload, reject an overlap, save, export, and reopen a document', async ({
  page,
}) => {
  const password = process.env.TAGFLOW_SEED_ANNOTATOR_PASSWORD;
  if (!password) {
    throw new Error('TAGFLOW_SEED_ANNOTATOR_PASSWORD must be set for E2E.');
  }

  const projectName = `Playwright walkthrough ${Date.now()}`;
  const documentText = await readFile(resolve('../samples/sample.txt'), 'utf8');
  const first = 'A small neighborhood garden';
  const overlap = 'neighborhood garden opened';
  const later = 'old library';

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

  const source = page.getByTestId('annotatable-text');
  const secondEditor = await page.context().newPage();
  await secondEditor.goto(page.url());
  await selectExcerpt(secondEditor.getByTestId('annotatable-text'), later);
  await secondEditor.getByRole('button', { name: /^positive/ }).click();

  await selectExcerpt(source, first);
  await expect(page.getByText(`Selected: ${first}`)).toBeVisible();
  await page.getByRole('button', { name: /^neutral/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Annotations (1)' }),
  ).toBeVisible();

  await selectExcerpt(source, overlap);
  await expect(page.getByText(`Selected: ${overlap}`)).toBeVisible();
  await page.getByRole('button', { name: /^positive/ }).click();
  await expect(
    page
      .getByRole('alert')
      .getByText(
        `The selection overlaps "${first}" (label: neutral). Choose a non-overlapping span.`,
        { exact: true },
      ),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Annotations (1)' }),
  ).toBeVisible();
  expect(await source.textContent()).toBe(documentText);

  await selectExcerpt(source, later);
  await expect(page.getByText(`Selected: ${later}`)).toBeVisible();
  await page.getByRole('button', { name: /^negative/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Annotations (2)' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save Annotations' }).click();
  await expect(page.getByRole('heading', { name: projectName })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Annotations saved.');
  const staleSave = secondEditor.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().endsWith('/annotations'),
  );
  await secondEditor.getByRole('button', { name: 'Save Annotations' }).click();
  expect((await staleSave).status()).toBe(409);
  await expect(secondEditor.getByRole('alert')).toContainText(
    'Annotations changed after you opened this document.',
  );
  await expect(secondEditor.getByRole('status')).toContainText(
    'Unsaved changes.',
  );
  await expect(
    secondEditor.getByRole('button', {
      name: `Remove positive annotation for ${later}`,
    }),
  ).toBeVisible();
  await secondEditor.close();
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
    .filter({ hasText: later });
  await expect(datasetRow).toContainText('playwright-sample.txt');
  await expect(datasetRow).toContainText('negative');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project CSV' }).click();
  const csv = await downloaded;
  expect(csv.suggestedFilename()).toMatch(/^tagflow-.*-annotations\.csv$/);
  const csvText = (await readFile(await csv.path(), 'utf8')).replace(
    /^\uFEFF/,
    '',
  );
  const [header, ...dataRows] = csvText.trimEnd().split('\r\n');
  expect(header).toBe(
    'document_id,document_name,excerpt,label,start,end,confidence,source,saved_at',
  );
  expect(dataRows).toHaveLength(2);
  const rows = dataRows.map((line) => {
    // These test excerpts contain no quotes, commas, or newlines.
    const row =
      /^"[^"]+","playwright-sample.txt","([^"]+)","([^"]+)","(\d+)","(\d+)","1","manual","[^"]+"$/.exec(
        line,
      );
    if (!row) throw new Error('Unexpected annotation CSV row.');
    const [, excerpt, label, start, end] = row;
    return { excerpt, label, start: Number(start), end: Number(end) };
  });
  expect(rows).toEqual([
    { excerpt: first, label: 'neutral', start: 0, end: first.length },
    { excerpt: later, label: 'negative', start: 46, end: 57 },
  ]);
  for (const { excerpt, start, end } of rows) {
    expect(documentText.slice(start, end)).toBe(excerpt);
  }
  await page.getByRole('link', { name: 'Back to project' }).click();

  await page
    .getByRole('button', {
      name: 'Open playwright-sample.txt for annotation',
    })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Annotations (2)' }),
  ).toBeVisible();
  await expect(page.locator('mark[title="negative (100%)"]')).toHaveText(later);
});
