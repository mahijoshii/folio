import sharp from 'sharp';
import {mkdir,readFile} from 'node:fs/promises';
await mkdir('public/icons',{recursive:true});
const svg=await readFile('public/favicon.svg');
for(const size of [192,512])await sharp(svg).resize(size,size).png().toFile(`public/icons/icon-${size}.png`);
await sharp(svg).resize(180,180).png().toFile('public/icons/apple-touch-icon.png');
const safe=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#7455df"/><path d="M22 43V21h22v6H29v4h12v6H29v6z" fill="#fff"/><circle cx="44" cy="44" r="4" fill="#b9f2d2"/></svg>');
await sharp(safe).resize(512,512).png().toFile('public/icons/maskable-512.png');
