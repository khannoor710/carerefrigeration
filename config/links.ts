import { BUSINESS } from './business';
export function whatsapp(service = '', area = '', issue = '') {
  const text =
    'Hello Care Refrigeration, I need help with ' +
    (service || 'an appliance') +
    (area.trim() ? ' in ' + area.trim() : ' in Mumbai') +
    '.' +
    (issue ? ' Issue: ' + issue + '.' : '') +
    ' Please share the charges and next available visit.';
  return BUSINESS.whatsappHref + '?text=' + encodeURIComponent(text);
}
