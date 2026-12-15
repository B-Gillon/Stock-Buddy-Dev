// /src/lib/auth/inviteEmail.js
import nodemailer from 'nodemailer';
import { buildEmailHtml } from '@/lib/email/buildEmailHtml';
import { loadTemplates, renderTemplate } from '@/lib/alerts';
import { getEmailLogo } from '@/lib/tenantLogo';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function appUrl(path) {
  return `${String(process.env.SHOPIFY_APP_URL || '').replace(/\/+$/, '')}${path}`;
}

/**
 * kind: 'invite' (new user) or 'reset' (forgot password).
 * @returns {Promise<void>} throws if the email can't be sent
 */
export async function sendPasswordLinkEmail({ to, link, kind, retailerName, supplierName, signInUrl = null, tenantId = null, username = '' }) {
  const isInvite = kind === 'invite';
  const who = `for ${esc(retailerName || 'Stock Buddy')}`;
  let subject = isInvite ? 'You have been invited to Stock Buddy' : 'Reset your Stock Buddy password';
  let lead = isInvite
    ? `You have been invited to Stock Buddy ${who}. Create your password to get started.`
    : 'We received a request to reset your Stock Buddy password. If this was you, choose a new password below. If not, you can ignore this email.';
  let leadText = lead.replace(/<[^>]+>/g, '');
  let logo = null;
  if (isInvite && tenantId) {
    // The wording is the store's own (Settings -> Emails -> Account invitation); the store's logo goes at the top if it has one
    const t = (await loadTemplates(tenantId)).user_invite;
    const vars = { store_name: retailerName || 'your retailer', supplier_name: supplierName || '', username: username || '' };
    subject = renderTemplate(t.subject, vars).replace(/\s+/g, ' ').trim();
    leadText = renderTemplate(t.body, vars);
    lead = leadText.split(/\n\s*\n/).map((para) => esc(para).replace(/\n/g, '<br>')).join('</p><p style="margin:0 0 16px 0;">');
    logo = await getEmailLogo(tenantId);
  }
  const expires = isInvite ? '7 days' : '1 hour';

  const bodyHtml = `
    ${logo ? '<p style="margin:0 0 16px 0;"><img src="cid:storelogo" alt="" style="display:block;max-width:300px;max-height:120px;border:0;" /></p>' : ''}
    <p style="margin:0 0 16px 0;">${lead}</p>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;"><tr>
      <td style="border-radius:6px;background-color:#2563eb;">
        <a href="${link}" target="_blank" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px;">
          ${isInvite ? 'Create your password' : 'Choose a new password'}
        </a>
      </td></tr></table>
    <p style="margin:0 0 8px 0;font-size:12px;color:#6b7280;">This link works once and expires in ${expires}.</p>
    <p style="margin:0 0 8px 0;font-size:12px;color:#6b7280;">Or copy this link: <a href="${link}" style="color:#2563eb;">${link}</a></p>
    ${isInvite && signInUrl ? `<p style="margin:0;font-size:12px;color:#6b7280;">After you create your password, sign in any time at <a href="${signInUrl}" style="color:#2563eb;">${signInUrl}</a></p>` : ''}`;

  const text = `${leadText}\n\n${link}\n\nThis link works once and expires in ${expires}.${isInvite && signInUrl ? `\n\nSign in any time at ${signInUrl}` : ''}`;

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT), secure: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: `"Stock Buddy" <${process.env.SMTP_USER}>`,
    to, subject, text, html: buildEmailHtml({ bodyHtml }),
    attachments: logo ? [{ filename: 'logo.png', content: logo.buffer, contentType: logo.contentType, cid: 'storelogo' }] : undefined,
  });
}
