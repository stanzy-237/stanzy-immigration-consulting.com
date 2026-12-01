import { z } from 'zod';

/**
 * Browsers' push services. The server POSTs pushes to the endpoint, so only
 * these hosts are accepted: an arbitrary URL would make it call anywhere.
 */
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

export const pushEndpoint = z
  .string()
  .max(2048)
  .url()
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === 'https:' && PUSH_HOSTS.test(url.hostname);
  }, 'Not a push service endpoint');

/** Base64url (padding optional) decoding to exactly `bytes` bytes. */
const base64urlOf = (bytes: number) => {
  const chars = Math.ceil((bytes * 4) / 3);
  return z.string().regex(new RegExp(`^[A-Za-z0-9_-]{${chars}}={0,2}$`), 'Not a push key');
};

/**
 * A device's push subscription, as `PushSubscription.toJSON()` gives it. The
 * keys are checked for their real shape (a 65-byte P-256 point, a 16-byte
 * secret): a made-up key can never be delivered to, so it would only sit in
 * the table and be retried on every Alerte tirage.
 */
export const pushSubscriptionInput = z.object({
  endpoint: pushEndpoint,
  keys: z.object({ p256dh: base64urlOf(65), auth: base64urlOf(16) }),
});
