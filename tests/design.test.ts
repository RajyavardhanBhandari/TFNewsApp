import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const files = ['app', 'src'].flatMap((root) => (readdirSync(root, { recursive: true }) as string[]).filter((name) => name.endsWith('.tsx')).map((name) => join(root, name)));

test('only four font sizes exist: 32, 22, 17 and 13', () => {
  const theme = readFileSync('src/theme.tsx', 'utf8');
  assert.match(theme, /SIZE = \{ title: 32, lead: 22, body: 17, meta: 13 \}/);
  for (const file of files) {
    for (const [, size] of readFileSync(file, 'utf8').matchAll(/fontSize: ?(\d+(?:\.\d+)?)/g)) {
      assert.ok([32, 22, 17, 13].includes(Number(size)), `${file} uses font size ${size}`);
    }
  }
});

test('spacing, sizes and corners sit on the 8-point grid, with 4 as the half step', () => {
  const property = /\b(padding\w*|margin\w*|gap|columnGap|rowGap|minHeight|minWidth|height|width|borderRadius|radius|lineHeight)(?:: ?|=\{)(-?\d+(?:\.\d+)?)(?=[\s,}])/g;
  for (const file of files) {
    for (const [, name, raw] of readFileSync(file, 'utf8').matchAll(property)) {
      const value = Math.abs(Number(raw));
      // Lines and dots drawn at 1 to 3 points are marks, not spacing.
      if (value <= 3 || value === 4 || value % 8 === 0 || (name === 'lineHeight' && value % 4 === 0)) continue;
      assert.fail(`${file}: ${name} ${raw} is off the grid`);
    }
  }
});
