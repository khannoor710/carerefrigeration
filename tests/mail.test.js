import test from 'node:test';
import assert from 'node:assert/strict';

test('Resend submits both notifications independently without sending real email', async t => {
  process.env.RESEND_API_KEY = 're_test_only';
  process.env.EMAIL_FROM = 'Care <sender@example.test>';
  process.env.BUSINESS_EMAIL = 'office@example.test';
  const deliveries = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const message = JSON.parse(options.body);
    deliveries.push(message);
    if (message.to.includes('visitor@example.test'))
      return Response.json(
        { name: 'validation_error', message: 'Simulated rejection' },
        { status: 422 }
      );
    return Response.json({ id: 'mock-business' });
  });
  const { sendBookingEmails } = await import('../services/emailService.js');
  const result = await sendBookingEmails({
    name: 'Demo',
    email: 'visitor@example.test',
    phone: '+919000000000',
    appliance: 'Air Conditioner Repair',
    issue: 'Test',
    bookingRef: 'CR-DEMO',
    confirmationMessage: 'Request saved.',
  });
  assert.equal(deliveries.length, 2);
  assert.ok(
    deliveries.every(m => m.subject.includes('CR-DEMO') && m.from === process.env.EMAIL_FROM)
  );
  assert.equal(result.business.success, true);
  assert.equal(result.customer.success, false);
});
