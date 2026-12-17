import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const pythonCode = 'def add(a, b):\n    return a + b\n\nprint(add(2, 3))';
const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/analysis-success.json', import.meta.url), 'utf8')
);
const analysis = {
  ...fixture,
  explanation: {
    ...fixture.explanation,
    language: 'Python',
    summary: 'A short Python function that adds two values.',
  },
  debugging: {
    ...fixture.debugging,
    code: pythonCode,
  },
};

test.beforeEach(async ({ page }) => {
  await page.route('**/history/**', route => route.abort());
  await page.route('**/analyze/', route => route.fulfill({ json: analysis }));
});

test('mobile analysis fits 320px and 390px viewports without page overflow', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/app/');
    const editor = page.locator('#codeEditor');
    await editor.fill(pythonCode);

    const pendingRequest = page.waitForRequest(
      request => request.url().endsWith('/analyze/') && request.method() === 'POST'
    );
    await page.locator('#analyzeBtn').click();
    const request = await pendingRequest;
    expect(request.postDataJSON()).toMatchObject({ code: pythonCode, language: 'python' });

    await expect(page.locator('#explainResult .explain-summary')).toHaveText(
      analysis.explanation.summary
    );

    const layout = await page.evaluate(() => {
      const bounds = selector => {
        const { x, right, y } = document.querySelector(selector).getBoundingClientRect();
        return { x, right, y };
      };

      return {
        documentClientWidth: document.documentElement.clientWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        editorPanel: bounds('#workspace > .panel:first-child'),
        editor: bounds('#codeEditor'),
        modeRow: bounds('.mode-row'),
        modeButtonTops: [...document.querySelectorAll('.mode-btn')].map(button =>
          button.getBoundingClientRect().y
        ),
        analyzeButton: bounds('#analyzeBtn'),
        resultsPanel: bounds('#workspace > .panel:last-child'),
      };
    });

    expect(layout.documentScrollWidth).toBe(layout.documentClientWidth);
    expect(layout.editorPanel.x).toBeGreaterThanOrEqual(0);
    expect(layout.editor.right).toBeLessThanOrEqual(width);
    expect(layout.modeRow.x).toBeGreaterThanOrEqual(layout.editorPanel.x);
    expect(layout.modeRow.right).toBeLessThanOrEqual(layout.editorPanel.right);
    expect(new Set(layout.modeButtonTops).size).toBe(1);
    expect(layout.analyzeButton.right).toBeLessThanOrEqual(layout.editorPanel.right);
    expect(layout.resultsPanel.right).toBeLessThanOrEqual(width);
  }
});

test('desktop analysis workspace remains side by side', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/app/');
  await page.locator('#codeEditor').fill(pythonCode);
  await page.locator('#analyzeBtn').click();

  await expect(page.locator('#explainResult .explain-summary')).toHaveText(
    analysis.explanation.summary
  );

  const layout = await page.evaluate(() => ({
    documentClientWidth: document.documentElement.clientWidth,
    documentScrollWidth: document.documentElement.scrollWidth,
    editorPanelX: document.querySelector('#workspace > .panel:first-child').getBoundingClientRect().x,
    resultsPanelX: document.querySelector('#workspace > .panel:last-child').getBoundingClientRect().x,
  }));

  expect(layout.documentScrollWidth).toBe(layout.documentClientWidth);
  expect(layout.resultsPanelX).toBeGreaterThan(layout.editorPanelX);
});
