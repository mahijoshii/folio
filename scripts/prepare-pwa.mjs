import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const files=await readdir('dist/client',{recursive:true});
const assets=files.map(f=>f.replaceAll('\\','/')).filter(f=>/^(_next\/static\/|fonts\/|icons\/)/.test(f)&&/\.(js|css|woff2|png)$/.test(f)).map(f=>'/'+f);
const hash=createHash('sha256').update(assets.sort().join('|')).digest('hex').slice(0,12);
const source=await readFile('public/sw.js','utf8');
const final=source.replace("const CACHE='folio-shell-v1';",`const CACHE='folio-shell-${hash}';`).replace(/const PRECACHE=\[[^;]+;/,`const PRECACHE=${JSON.stringify(['/','/manifest.webmanifest','/favicon.svg',...assets])};`);
await writeFile('dist/client/sw.js',final);
console.log(`Prepared offline app shell: ${assets.length} static assets.`);
