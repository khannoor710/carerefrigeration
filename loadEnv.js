import dotenv from 'dotenv';
import { homedir } from 'node:os';
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';

if (!process.env.RAILWAY_ENVIRONMENT_ID && process.env.NODE_ENV !== 'production') {
  dotenv.config({ path: '.env.local', quiet: true });
}
const env = process.env;
export const railway = Boolean(env.RAILWAY_ENVIRONMENT_ID);
export const staging = env.APP_MODE === 'staging' || env.RAILWAY_SERVICE_NAME === 'care-staging';
export const privateStaging = staging && env.STAGING_PUBLIC !== '1';
export const production = railway || env.NODE_ENV === 'production';
export const directory = resolve(
  env.DATA_DIR ||
    env.RAILWAY_VOLUME_MOUNT_PATH ||
    join(homedir(), '.local/share/care-refrigeration')
);
export const behindProxy = env.TRUST_PROXY === '1' || (railway && env.TRUST_PROXY === undefined);
const localProvider =
  env.RESEND_API_KEY ||
  env.SMTP_HOST ||
  (env.EMAIL_SERVICE === 'gmail' && env.EMAIL_USER && env.EMAIL_PASSWORD);
export const mailDisabled = env.MAIL_DISABLED === '1' || (!production && !localProvider);

export function validateConfig() {
  if (staging) {
    if (
      privateStaging &&
      (!env.STAGING_PASSWORD ||
        env.STAGING_PASSWORD.length < 20 ||
        env.STAGING_PASSWORD === env.ADMIN_PASSWORD)
    )
      throw Error('Staging needs a separate private access password.');
    if (
      !/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(env.STAGING_INBOX || '') ||
      env.STAGING_INBOX !== env.BUSINESS_EMAIL
    )
      throw Error('Set one approved staging inbox for both notifications.');
  }
  if (!production) return;
  if (
    railway &&
    (!env.RAILWAY_VOLUME_MOUNT_PATH ||
      resolve(env.RAILWAY_VOLUME_MOUNT_PATH) !== directory ||
      !existsSync(directory))
  ) {
    throw Error('Attach a Railway volume and set DATA_DIR to its mount path.');
  }
  if (railway && !behindProxy) throw Error('Railway requires TRUST_PROXY=1 for HTTPS sessions.');
  if (
    !env.ADMIN_PASSWORD ||
    env.ADMIN_PASSWORD.trim().length < 16 ||
    /^(your_secure_password|<set a unique)/i.test(env.ADMIN_PASSWORD)
  )
    throw Error('Set a unique ADMIN_PASSWORD with at least 16 characters.');
  if (!mailDisabled) {
    const address = /^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/;
    const from = env.EMAIL_FROM?.trim() || '';
    const sender = from.match(/^[^<>\r\n]+<([^<>]+)>$/)?.[1] || from;
    if (
      !address.test(env.BUSINESS_EMAIL || '') ||
      !env.RESEND_API_KEY?.trim() ||
      !address.test(sender) ||
      (!staging && /@resend\.dev$/i.test(sender))
    )
      throw Error(
        'Set BUSINESS_EMAIL, RESEND_API_KEY and EMAIL_FROM on a verified domain. For an isolated preview only use MAIL_DISABLED=1.'
      );
  }
}
