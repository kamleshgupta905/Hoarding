import { expect, it, vi } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';
const code = fs.readFileSync(new URL('../../google_apps_script/Code.gs', import.meta.url), 'utf8');
function script() {
  const context = vm.createContext({ console });
  vm.runInContext(code, context);
  return context;
}
it('scheduled image writes preserve a photo uploaded after the folder scan', () => {
  const s=script();
  const setValue=vi.fn();
  const sheet={getRange:()=>({getValue:()=> 'https://example.com/admin-new.jpg',setValue})};
  expect(s.fillMissingMasterPhoto_(sheet,12,19,'https://example.com/old-match.jpg')).toBe(false);
  expect(setValue).not.toHaveBeenCalled();
});
it.each(['', 'https://placehold.co/120x84', 'https://images.unsplash.com/missing'])('fills a missing master: %s', (existing) => {
  const s=script();const setValue=vi.fn();
  expect(s.fillMissingMasterPhoto_({getRange:()=>({getValue:()=>existing,setValue})},12,19,'https://example.com/matched.jpg')).toBe(true);
  expect(setValue).toHaveBeenCalledWith('https://example.com/matched.jpg');
});
