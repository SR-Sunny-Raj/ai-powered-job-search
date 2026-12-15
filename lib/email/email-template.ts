import 'server-only';

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeHref(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Fall back to safe anchor if URL is invalid.
  }

  return '#';
}

export function renderActionButton(label: string, href: string): string {
  const safeHref = escapeHtml(sanitizeHref(href));
  const safeLabel = escapeHtml(label);

  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 24px 0;">
      <tr>
        <td align="center" bgcolor="#333333" style="border-radius: 10px;">
          <a
            href="${safeHref}"
            target="_blank"
            rel="noopener noreferrer"
            style="display: inline-block; padding: 12px 22px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 10px;"
          >
            ${safeLabel}
          </a>
        </td>
      </tr>
    </table>
  `;
}

export function renderFallbackLink(href: string): string {
  const safeHref = escapeHtml(sanitizeHref(href));

  return `
    <div style="margin-top: 20px; padding: 14px 16px; background-color: #f7f3ef; border: 1px solid #ded4ca; border-radius: 10px;">
      <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 600; color: #645850;">
        Or copy and paste this link into your browser:
      </p>
      <p style="margin: 0; font-size: 12px; line-height: 18px; word-break: break-all;">
        <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="color: #c2410c; text-decoration: underline;">
          ${safeHref}
        </a>
      </p>
    </div>
  `;
}

export function renderEmailLayout({
  previewText,
  eyebrow,
  title,
  subtitle,
  bodyHtml,
  footerHtml,
}: {
  previewText: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  bodyHtml: string;
  footerHtml: string;
}): string {
  const safePreview = escapeHtml(previewText);
  const safeEyebrow = escapeHtml(eyebrow);
  const safeTitle = escapeHtml(title);
  const safeSubtitle = subtitle ? escapeHtml(subtitle) : '';

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #f7f3ef; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #333333; -webkit-font-smoothing: antialiased;">
    <div style="display: none; max-height: 0; overflow: hidden; opacity: 0; mso-hide: all;">
      ${safePreview}
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f7f3ef; padding: 32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
            <tr>
              <td style="background-color: #211b18; padding: 24px 28px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="vertical-align: middle; padding-right: 10px;">
                      <span style="display: inline-block; width: 8px; height: 8px; border-radius: 9999px; background-color: #d4a72c;"></span>
                    </td>
                    <td style="vertical-align: middle;">
                      <span style="font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #d4a72c;">
                        AI Powered Job Search &middot; ${safeEyebrow}
                      </span>
                    </td>
                  </tr>
                </table>

                <h1 style="margin: 12px 0 0 0; font-size: 22px; line-height: 28px; font-weight: 600; color: #ffffff;">
                  ${safeTitle}
                </h1>
                ${
                  safeSubtitle
                    ? `<p style="margin: 8px 0 0 0; font-size: 14px; line-height: 21px; color: rgba(255, 255, 255, 0.72);">${safeSubtitle}</p>`
                    : ''
                }
              </td>
            </tr>

            <tr>
              <td style="padding: 28px;">
                ${bodyHtml}
              </td>
            </tr>

            <tr>
              <td style="border-top: 1px solid #edf1f5; background-color: #faf8f6; padding: 18px 28px;">
                <div style="font-size: 12px; line-height: 18px; color: #645850;">
                  ${footerHtml}
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
