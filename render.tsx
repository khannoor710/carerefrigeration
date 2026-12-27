import { renderToString } from 'react-dom/server';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import App from './App';
import { BUSINESS } from './config/business';
import { pages } from './config/catalog';

const origin = 'https://www.carerefrigeration.com';
const shell = readFileSync('dist/index.html', 'utf8');
writeFileSync(
  'dist/admin.html',
  shell.replace('<head>', '<head><meta name="robots" content="noindex,nofollow">')
);
const urls: string[] = [];
for (const item of [null, ...pages]) {
  const path = item ? '/' + item.slug : '/';
  const url = origin + path;
  urls.push(url);
  const area = item && 'area' in item ? item.area + ', Mumbai' : 'Mumbai';
  const title =
    (item ? item.heading + ' in ' + area : 'Home appliance repair in Mumbai') +
    ' | Care Refrigeration';
  const description =
    item?.intro ||
    'Book an appliance repair visit in Mumbai. Call or WhatsApp our Andheri West team for AC, fridge, washing machine, microwave, geyser and water purifier repairs.';
  const business = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': origin + '/#business',
    name: BUSINESS.name,
    sameAs: [BUSINESS.mapHref],
    telephone: BUSINESS.phoneHref.slice(4),
    email: BUSINESS.email,
    url: origin + '/',
    image: origin + '/technician.webp',
    areaServed: 'Mumbai',
    address: {
      '@type': 'PostalAddress',
      streetAddress: BUSINESS.address.split(', Mumbai')[0],
      addressLocality: 'Mumbai',
      addressRegion: 'Maharashtra',
      postalCode: '400058',
      addressCountry: 'IN',
    },
    openingHours: ['Mo-Sa 10:00-19:00', 'Su 10:00-14:00'],
  };
  const data = item
    ? {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: title.split(' |')[0],
        url,
        description,
        areaServed: area,
        provider: business,
      }
    : business;
  const verification = process.env.GOOGLE_SITE_VERIFICATION;
  const head = [
    '<title>' + title + '</title>',
    '<meta name="description" content="' + description + '">',
    '<link rel="canonical" href="' + url + '">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + description + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:image" content="' + origin + '/technician.webp">',
    verification && /^[a-zA-Z0-9_-]+$/.test(verification)
      ? '<meta name="google-site-verification" content="' + verification + '">'
      : '',
    '<script type="application/ld+json">' +
      JSON.stringify(data).replaceAll('<', '\\u003c') +
      '</script>',
  ].join('\n');
  const html = shell
    .replace(/<meta\s+name="description"[\s\S]*?<\/title>/, () => head)
    .replace(
      '<div id="root"></div>',
      () => '<div id="root">' + renderToString(<App path={path} />) + '</div>'
    );
  const dir = 'dist' + path;
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + '/index.html', html);
}
writeFileSync(
  'dist/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map(url => '<url><loc>' + url + '</loc></url>').join('') +
    '</urlset>'
);
writeFileSync(
  'dist/robots.txt',
  'User-agent: *\nDisallow: /admin\nDisallow: /api/admin\nSitemap: ' + origin + '/sitemap.xml\n'
);
