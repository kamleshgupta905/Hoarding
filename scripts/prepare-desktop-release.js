import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { nextDesktopVersion } from './next-desktop-version.js';
const tags=[];
for(let page=1;page<=10;page++) {
  const response=await fetch(`https://api.github.com/repos/kamleshgupta905/hoarding-desktop-releases/releases?per_page=100&page=${page}`,{headers:{Accept:'application/vnd.github+json','User-Agent':'Hoarding-desktop-release'}});
  if(!response.ok) throw new Error(`Cannot inspect published desktop versions (${response.status})`);
  const releases=await response.json();
  tags.push(...releases.map(release=>release.tag_name));
  if(releases.length<100) break;
  if(page===10) throw new Error('Desktop release history exceeded safe scan limit');
}
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
const version=nextDesktopVersion(pkg.version,tags);
execFileSync(process.platform==='win32'?'npm.cmd':'npm',['version',version,'--no-git-tag-version','--allow-same-version'],{stdio:'inherit',shell:process.platform==='win32'});
console.log(`Desktop release version: ${version}`);
