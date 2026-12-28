import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { pages } from '../config/catalog.js';

// Only public Vite output and optimized default photos go into the asset binding.
const mode = process.argv[2];
if (!['production', 'staging'].includes(mode)) throw Error('Choose the asset environment.');
const dir = mode === 'production' ? '.worker-dist' : '.worker-dist-staging';
await rm(dir, { recursive: true, force: true });
await mkdir(dir + '/gallery', { recursive: true });
for (const path of [
  'index.html',
  'admin.html',
  'assets',
  'favicon.svg',
  'technician.webp',
  'sitemap.xml',
  ...pages.map(p => p.slug),
]) {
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
  Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self'
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`
);

if (mode === 'production') {
  await cp('dist/robots.txt', dir + '/robots.txt');
} else {
  await writeFile(dir + '/robots.txt', 'User-agent: *\nDisallow: /\n');
  for (const file of ['index.html', 'admin.html', ...pages.map(p => p.slug + '/index.html')]) {
    const path = dir + '/' + file;
    const html = await readFile(path, 'utf8');
    if (!html.includes('<div id="root">')) throw Error('Missing app root');
    await writeFile(
      path,
      html.replace(
        '<div id="root">',
        '<div style="padding:8px;text-align:center;background:#ffeda8;color:#132c49;font-weight:bold">Staging · Test bookings only · No real visits</div><div id="root">'
      )
    );
  }
}
