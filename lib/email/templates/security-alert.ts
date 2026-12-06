import { APP_NAME } from "@/constants";
import { escapeHtml } from "@/lib/email/escape-html";

export function buildSecurityAlertEmail(input: {
  recipientName: string;
  title: string;
  body: string;
  logoUrl: string;
  siteUrl: string;
}) {
  const name = escapeHtml(input.recipientName);
  const title = escapeHtml(input.title);
  const body = escapeHtml(input.body).replaceAll("\n", "<br />");
  const logoUrl = escapeHtml(input.logoUrl);
  const siteUrl = escapeHtml(input.siteUrl);
  const subject = `${APP_NAME} security alert`;

  const text = [
    `Hello ${input.recipientName},`,
    "",
    input.title,
    "",
    input.body,
    "",
    `Dashboard: ${input.siteUrl}/admin`,
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html lang="en">
  <head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
  <body style="margin:0;padding:0;background:#f4f6fe;font-family:Arial,Helvetica,sans-serif;color:#1b1c1c;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fe;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px 18px;border-bottom:1px solid #e2e8f0;">
              <img src="${logoUrl}" alt="${escapeHtml(APP_NAME)}" width="180" style="display:block;max-width:180px;height:auto;border:0;" />
            </td>
          </tr>
          <tr><td style="height:4px;background:#faa628;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#faa628;">Security alert</p>
              <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;">${title}</h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#60697b;">Hello ${name},</p>
              <p style="margin:0;font-size:14px;line-height:1.7;color:#1b1c1c;">${body}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#2d3035;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#bdc8d0;">
                ${escapeHtml(APP_NAME)}<br />
                <a href="${siteUrl}" style="color:#27a8e1;text-decoration:none;">${siteUrl}</a>
              </p>
            </td>
          </tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`.trim();

  return { subject, html, text };
}
