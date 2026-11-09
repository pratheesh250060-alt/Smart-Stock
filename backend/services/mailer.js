import nodemailer from 'nodemailer';

let transporterPromise = null;

function isConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function getTransporter() {
  if (!isConfigured()) return null;
  if (!transporterPromise) {
    transporterPromise = Promise.resolve(nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    }));
  }
  return transporterPromise;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendStaffInvite({ to, fullName, shopName, staffId, tempPassword, loginUrl }) {
  const transporter = await getTransporter();
  if (!transporter) {
    return { sent: false, reason: 'SMTP is not configured' };
  }

  const from = process.env.MAIL_FROM || process.env.SMTP_USER;
  const safeName = escapeHtml(fullName || 'there');
  const safeShop = escapeHtml(shopName || 'your store');
  const safeStaffId = escapeHtml(staffId || '');
  const safePassword = escapeHtml(tempPassword || '');
  const safeLogin = escapeHtml(loginUrl || process.env.APP_URL || 'http://localhost:5000');

  const subject = `You have been invited to ${shopName || 'SmartStock AI'}`;
  const text = [
    `Hi ${fullName || 'there'},`,
    '',
    `You have been added as a staff member at ${shopName || 'the store'} on SmartStock AI.`,
    safeStaffId ? `Staff ID: ${staffId}` : '',
    safePassword ? `Temporary password: ${tempPassword}` : '',
    '',
    `Sign in here: ${loginUrl || process.env.APP_URL || 'http://localhost:5000'}`,
    '',
    'Please change your password after signing in.'
  ].filter(Boolean).join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#0f172a;max-width:560px;margin:0 auto">
      <h2 style="color:#047857">SmartStock AI</h2>
      <p>Hi ${safeName},</p>
      <p>You have been added as a staff member at <strong>${safeShop}</strong>.</p>
      ${safeStaffId ? `<p><strong>Staff ID:</strong> ${safeStaffId}</p>` : ''}
      ${safePassword ? `<p><strong>Temporary password:</strong> <code>${safePassword}</code></p>` : ''}
      <p><a href="${safeLogin}" style="display:inline-block;background:#059669;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Sign in</a></p>
      <p style="color:#64748b;font-size:12px">Please change your password after signing in.</p>
    </div>`;

  try {
    await transporter.sendMail({ from, to, subject, text, html });
    return { sent: true };
  } catch (err) {
    console.error('Staff invite email failed:', err.message);
    return { sent: false, reason: 'Email delivery failed' };
  }
}
