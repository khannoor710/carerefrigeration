import { mailDisabled } from './loadEnv.js';
import { sendBookingEmails } from './services/emailService.js';
if (mailDisabled || !process.env.BUSINESS_EMAIL || !process.argv.includes('--send')) {
  console.error(
    'Test skipped. Configure BUSINESS_EMAIL and delivery, then explicitly pass --send to send two messages to your business inbox.'
  );
  process.exitCode = 1;
} else {
  const result = await sendBookingEmails({
    name: 'Delivery test',
    email: process.env.BUSINESS_EMAIL,
    phone: '',
    appliance: 'Refrigerator Repair',
    issue: 'Test only',
    bookingRef: 'TEST-' + Date.now(),
    confirmationMessage: 'Delivery test only. No visit is needed.',
  });
  for (const [recipient, status] of Object.entries(result)) {
    console.info(recipient, status?.success ? 'accepted' : 'failed');
    if (!status?.success) process.exitCode = 1;
  }
}
