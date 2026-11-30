// Published desktop tags survive independently of tags in the source repository.
export function nextDesktopVersion(current, published) {
  const parse = value => String(value).replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
  const base = parse(current);
  if (!base) throw new Error('Invalid desktop package version');
  const versions = published.map(parse).filter(Boolean);
  const compare = (a,b) => a[0]-b[0] || a[1]-b[1] || a[2]-b[2];
  const latest = versions.sort(compare).at(-1);
  return latest && compare(latest,base)>=0 ? [latest[0],latest[1],latest[2]+1].join('.') : base.join('.');
}
