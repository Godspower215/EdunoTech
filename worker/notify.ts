/**
 * Email alerts for new form submissions, sent through Cloudflare's own email
 * service (the `send_email` binding in wrangler.jsonc). Free, no extra account.
 *
 * How it works: the domain already uses Cloudflare Email Routing
 * (info@edunotech.com.ng -> edunotech.edu@gmail.com). A Worker on that domain
 * may send mail to any *verified destination address* of the account at no
 * cost, so the alert goes from website@edunotech.com.ng to the verified Gmail.
 *
 * The message is built as plain RFC 5322 MIME and handed to EmailMessage, the
 * API that works with Email Routing alone (no Email Sending onboarding).
 *
 * Variables (optional):
 *   ALERT_FROM   sender address on the domain (default website@edunotech.com.ng)
 */
import { EmailMessage } from 'cloudflare:email';

export interface SendEmailBinding {
  send(message: EmailMessage): Promise<unknown>;
}

export interface Alert {
  to: string;
  from: string;
  fromName: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}

/** RFC 2047 encode a header value when it holds anything beyond plain ASCII. */
const encodeHeader = (v: string) =>
  /^[\x20-\x7E]*$/.test(v) ? v : `=?UTF-8?B?${b64(v)}?=`;

function b64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Base64 body, wrapped at 76 characters as MIME requires. */
const b64Body = (s: string) => b64(s).replace(/.{1,76}/g, '$&\r\n');

/** Header values must never carry line breaks (header injection). */
const safe = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();

export function buildMime(a: Alert, now = new Date()): string {
  const domain = a.from.split('@')[1] || 'localhost';
  const boundary = `edunotech-${crypto.randomUUID()}`;
  const headers = [
    `From: ${encodeHeader(safe(a.fromName))} <${safe(a.from)}>`,
    `To: <${safe(a.to)}>`,
    ...(a.replyTo ? [`Reply-To: <${safe(a.replyTo)}>`] : []),
    `Subject: ${encodeHeader(safe(a.subject))}`,
    `Date: ${now.toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const part = (type: string, body: string) =>
    [`--${boundary}`, `Content-Type: ${type}; charset=UTF-8`, 'Content-Transfer-Encoding: base64', '', b64Body(body)].join('\r\n');
  return [...headers, '', part('text/plain', a.text), part('text/html', a.html), `--${boundary}--`, ''].join('\r\n');
}

export async function sendAlert(binding: SendEmailBinding, a: Alert): Promise<void> {
  await binding.send(new EmailMessage(a.from, a.to, buildMime(a)));
}
