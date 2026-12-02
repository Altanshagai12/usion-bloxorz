import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, join, relative, sep } from 'node:path';
const root = process.cwd();
const config = JSON.parse(readFileSync('deployment/hosting.json','utf8'));
const revision = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const out = resolve('hosting-release',revision);
if (existsSync(out)) throw new Error('Release exists; use a new clean build directory');
mkdirSync(out,{recursive:true});
for (const item of config.files) {
  const from = typeof item === 'string' ? item : item.from;
  const to = typeof item === 'string' ? item : item.to;
  const dst=resolve(out,to);
  if(dst !== out && !dst.startsWith(out+sep)) throw new Error('Invalid release path');
  cpSync(resolve(root,from),dst,{recursive:true});
}
if (config.injectSdk) {
  const file=join(out,'index.html');
  const html=readFileSync(file,'utf8');
  if(!html.includes('usion-sdk.js')) writeFileSync(file,html.replace('<head>','<head>\n<script src="https://usions.com/usion-sdk.js"></script>'));
}
writeFileSync(join(out,'release.json'),JSON.stringify({revision,serviceId:config.serviceId,origin:config.origin})+'\n');
console.log(out);
