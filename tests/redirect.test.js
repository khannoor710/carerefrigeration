import { test } from 'node:test';
import assert from 'node:assert/strict';
import redirect from '../worker/redirect.js';

test('root domain redirects to HTTPS www and keeps the path and query', () => {
  for (const path of ['/', '/admin', '/?source=test', '//example.com/demo']) {
    const result = redirect.fetch(new Request('http://carerefrigeration.com' + path));
    assert.equal(result.status, 301);
    assert.equal(result.headers.get('location'), 'https://www.carerefrigeration.com' + path);
  }
});

test('plain HTTP www upgrades to HTTPS without redirecting HTTPS www again', async () => {
  const { default: config } = await import('../wrangler.redirect.json', { with: { type: 'json' } });
  const patterns = config.routes.map(route => route.pattern);
  assert.deepEqual(patterns, ['carerefrigeration.com/*', 'http://www.carerefrigeration.com/*']);
  const result = redirect.fetch(new Request('http://www.carerefrigeration.com/admin?source=test'));
  assert.equal(result.status, 301);
  assert.equal(result.headers.get('location'), 'https://www.carerefrigeration.com/admin?source=test');
});
