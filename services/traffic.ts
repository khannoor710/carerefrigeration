import { channels } from '../config/catalog';
function channel() {
  const params = new URLSearchParams(location.search);
  const src = params.get('utm_source')?.toLowerCase();
  const ref = document.referrer ? new URL(document.referrer).hostname : '';
  if (params.has('gclid') || (src === 'google' && params.get('utm_medium') === 'cpc'))
    return 'Google Ads';
  if (['maps', 'gbp', 'google_maps'].includes(src || '') || ref.startsWith('maps.google.'))
    return 'Google Maps';
  if (src === 'google' || /(^|\.)google\.(com|co\.in)$/.test(ref)) return 'Google search';
  for (const name of ['WhatsApp', 'Instagram', 'Facebook']) {
    const key = name.toLowerCase();
    if (src === key || ref === key + '.com' || ref.endsWith('.' + key + '.com')) return name;
  }
  return ref && ref !== location.hostname ? 'Referral' : channels[0];
}
export function source() {
  try {
    const current = channel();
    const previous = sessionStorage.getItem('care-source') || '';
    if (
      current === channels[0] &&
      channels.includes(previous) &&
      (!document.referrer || new URL(document.referrer).origin === location.origin)
    )
      return previous;
    sessionStorage.setItem('care-source', current);
    return current;
  } catch {
    return channels[0];
  }
}
export function trackTraffic() {
  const traffic = source();
  const record = (event: string) => {
    void fetch('/api/activity', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event,
        channel: traffic,
        page:
          location.pathname
            .toLowerCase()
            .replace(/\/index\.html$/, '')
            .replaceAll('/', '') || 'home',
      }),
    }).catch(() => {});
  };
  record('view');
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return;
    const link = e.target.closest('a')?.href || '';
    if (link.startsWith('tel:')) record('call');
    if (link.startsWith('https://wa.me/')) record('whatsapp');
    if (link.startsWith('https://www.google.com/maps/') || link.startsWith('https://share.google/'))
      record('maps');
  });
}
