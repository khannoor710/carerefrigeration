// Preserve the old apex redirect, including deep links and query parameters.
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = 'https:';
    url.host = 'www.carerefrigeration.com';
    url.port = '';
    return Response.redirect(url.href, 301);
  },
};
