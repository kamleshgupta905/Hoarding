import { expect, it } from 'vitest';
import { buildGenerateConfig } from './_shared.js';

it('preserves zero temperature for precise vision comparisons', () => {
  expect(buildGenerateConfig({ config: { temperature: 0, maxOutputTokens: 1900 } }, 'gemini-3.1-flash-lite'))
    .toMatchObject({ temperature: 0, maxOutputTokens: 1900 });
  expect(buildGenerateConfig({ config: { temperature: 0 } }, 'gemini-4-hydrogen'))
    .not.toHaveProperty('temperature');
});
