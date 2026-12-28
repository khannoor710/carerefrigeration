import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

// Only public Vite output and optimized default photos go into the asset binding.
const dir = '.worker-dist';
await rm(dir, { recursive: true, force: true });
await mkdir(dir + '/gallery', { recursive: true });
for (const path of ['index.html', 'assets', 'technician.webp']) {
  await cp('dist/' + path, dir + '/' + path, { recursive: true });
}
const { images } = JSON.parse(await readFile('public/gallery-data.json', 'utf8'));
for (const [i, image] of images.entries()) {
  await sharp('public' + image.src)
    .rotate()
    .resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(dir + '/gallery/default-' + i + '.webp');
}
await writeFile(
  dir + '/_headers',
  `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Strict-Transport-Security: max-age=31536000
  Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self'
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`
);
