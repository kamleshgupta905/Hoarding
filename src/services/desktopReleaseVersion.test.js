import {expect,it} from 'vitest';
import {nextDesktopVersion} from '../../scripts/next-desktop-version';
it('does not reuse a pruned source tag or regress below published desktop releases',()=>{
 expect(nextDesktopVersion('1.8.67',['v1.8.70','v1.8.69','v1.8.67'])).toBe('1.8.71');
 expect(nextDesktopVersion('1.8.67',['v1.8.71','v1.8.67'])).toBe('1.8.72');
});
it('preserves an unpublished higher package version and compares numeric versions',()=>{
 expect(nextDesktopVersion('1.9.0',['v1.8.70'])).toBe('1.9.0');
 expect(nextDesktopVersion('1.8.9',['v1.8.10'])).toBe('1.8.11');
});
