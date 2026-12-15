const fs = require('fs');
const path = require('path');

const LOGO_PNG = fs.readFileSync(path.join(__dirname, 'mail-logo.png'));
const LOGO_CID = 'netbird-control-logo';
const LOGO_SRC = `cid:${LOGO_CID}`;
const LOGO_DATA_URI = `data:image/png;base64,${LOGO_PNG.toString('base64')}`;

function logoAttachments(html) {
    if (!String(html || '').includes(LOGO_SRC)) return [];
    return [{ filename: 'logo.png', content: LOGO_PNG, contentType: 'image/png', cid: LOGO_CID, contentDisposition: 'inline' }];
}
function withEmbeddedLogo(html) {
    return html && html.replaceAll(LOGO_SRC, LOGO_DATA_URI);
}

const FONT = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
const TEXT = `${FONT}color:#1a1a1a;word-break:break-word;`;
const MUTED = `${FONT}color:#616161;word-break:break-word;`;
const LINE = 'border-top:1px solid #e0e0e0;';
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
const MAIL_CSS = `
.email-bg a { color: inherit !important; text-decoration: none !important; }
@media (prefers-color-scheme: dark) {
  .email-page, .email-bg { background-color: #141414 !important; }
  .email-panel { background-color: #202020 !important; }
  .email-line { border-color: #333333 !important; }
  .email-text { color: #f2f2f2 !important; }
  .email-muted { color: #a3a3a3 !important; }
  .email-alert { color: #ff6b61 !important; border-color: #ff6b61 !important; }
}
[data-ogsb] .email-bg { background-color: #ffffff !important; }
[data-ogsb] .email-panel { background-color: #202020 !important; }
[data-ogsb] .email-line { border-color: #333333 !important; }
`;

function htmlEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function mailStrong(s) { return `<b class="email-text" style="color:#1a1a1a;">${htmlEsc(s)}</b>`; }

function mailButton({ label, url }) {
    if (!url) return '';
    return `<table ${TABLE}><tr><td align="center" bgcolor="#f68330" style="background-color:#f68330;border-radius:10px;mso-padding-alt:13px 16px;">`
        + `<a href="${htmlEsc(url)}" style="display:block;padding:13px 16px;${FONT}font-size:16px;line-height:1.4;font-weight:700;color:#1a1a1a !important;text-decoration:none !important;">${htmlEsc(label)}</a>`
        + `</td></tr></table>`;
}

function mailLayout({ heading, lead, blocks = [], action = { label: 'Open NetBird Control', url: process.env.BASE_URL } }) {
    const rows = [...blocks, mailButton(action)].filter(Boolean)
        .map(block => `<tr><td style="padding-top:16px;">${block}</td></tr>`).join('');
    return `<!doctype html><html dir="ltr" lang="en"><head><meta charset="utf-8">`
        + `<meta name="viewport" content="width=device-width,initial-scale=1">`
        + `<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">`
        + `<style>${MAIL_CSS}</style>`
        + `</head>`
        + `<body dir="ltr" class="email-page" style="margin:0;padding:0;background-color:#ffffff;">`
        + `<table ${TABLE} class="email-bg" dir="ltr" style="background-color:#ffffff;">`
        + `<tr><td align="center" style="padding:20px 16px 24px;">`
        + `<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->`
        + `<table ${TABLE} dir="ltr" style="max-width:560px;text-align:left;">`
        + `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`
        + `<td style="padding-right:10px;"><img src="${LOGO_SRC}" width="28" height="28" alt="" style="display:block;border:0;"></td>`
        + `<td class="email-text" style="${TEXT}font-size:15px;font-weight:700;">NetBird Control</td>`
        + `</tr></table></td></tr>`
        + `<tr><td class="email-text" style="${TEXT}padding-top:22px;font-size:26px;line-height:1.2;font-weight:700;">${htmlEsc(heading)}</td></tr>`
        + `<tr><td class="email-muted" style="${MUTED}padding-top:8px;font-size:16px;line-height:1.5;">${lead}</td></tr>`
        + rows
        + `</table>`
        + `<!--[if mso]></td></tr></table><![endif]-->`
        + `</td></tr></table></body></html>`;
}

function mailNote(html) {
    return `<div class="email-text" style="${TEXT}font-size:16px;line-height:1.5;">${html}</div>`;
}

function mailAlertTag(label) {
    return `<span class="email-alert" style="${FONT}display:inline-block;border:1px solid #c42b1c;border-radius:6px;padding:2px 8px;font-size:13px;line-height:1.4;font-weight:600;color:#c42b1c;white-space:nowrap;">${htmlEsc(label)}</span>`;
}
function mailMuted(label) {
    return `<span class="email-muted" style="${MUTED}font-size:13px;line-height:1.5;">${htmlEsc(label)}</span>`;
}

function mailPanel({ title, subtitle, aside }, rows) {
    const heading = `<div class="email-text" style="${TEXT}font-size:16px;line-height:1.5;font-weight:700;">${htmlEsc(title)}</div>${subtitle ? mailMuted(subtitle) : ''}`;
    const header = aside
        ? `<table ${TABLE}><tr><td>${heading}</td><td align="right" style="padding-left:12px;white-space:nowrap;">${aside}</td></tr></table>`
        : heading;
    return `<table ${TABLE} class="email-panel" bgcolor="#eeeeee" style="background-color:#eeeeee;border-radius:12px;">`
        + `<tr><td colspan="2" style="padding:12px 16px;">${header}</td></tr>${rows.join('')}</table>`;
}

const SIDE_BY_SIDE_MAX = 28;
function detailRow([label, value]) {
    const size = 'font-size:15px;line-height:1.5;';
    if (String(value).length > SIDE_BY_SIDE_MAX) {
        return `<tr><td colspan="2" class="email-line" style="${LINE}padding:11px 16px;">`
            + `<div class="email-muted" style="${MUTED}${size}">${htmlEsc(label)}</div>`
            + `<div class="email-text" style="${TEXT}${size}">${htmlEsc(value)}</div></td></tr>`;
    }
    return `<tr><td valign="top" class="email-line email-muted" style="${MUTED}${size}${LINE}padding:11px 0 11px 16px;">${htmlEsc(label)}</td>`
        + `<td valign="top" align="right" class="email-line email-text" style="${TEXT}${size}${LINE}padding:11px 16px 11px 12px;text-align:right;font-weight:600;">${htmlEsc(value)}</td></tr>`;
}
function mailRows(rows, title = 'Details') {
    const filled = rows.filter(row => row && row[1] != null && row[1] !== '');
    return filled.length ? mailPanel({ title }, filled.map(detailRow)) : '';
}

function mailList(title, items) {
    const list = items.length ? items : [['None']];
    return mailPanel({ title }, list.map(([main, detail]) =>
        `<tr><td colspan="2" class="email-line" style="${LINE}padding:11px 16px;">`
        + `<div class="email-text" style="${TEXT}font-size:15px;line-height:1.5;font-weight:600;">${htmlEsc(main)}</div>`
        + (detail ? `<div class="email-muted" style="${MUTED}font-size:14px;line-height:1.5;">${htmlEsc(detail)}</div>` : '')
        + `</td></tr>`));
}

function statsRow(stats, columns) {
    const rows = [];
    for (let i = 0; i < stats.length; i += columns) rows.push(stats.slice(i, i + columns));
    const cells = rows.map(row => `<tr>${row.map(([label, value]) =>
        `<td valign="top" width="${Math.floor(100 / columns)}%" style="padding:10px 4px 10px 16px;">`
        + `<div class="email-text" style="${TEXT}font-size:20px;line-height:1.2;font-weight:700;">${htmlEsc(value)}</div>${mailMuted(label)}</td>`).join('')}</tr>`).join('');
    return `<tr><td colspan="2" class="email-line" style="${LINE}padding:4px 0;"><table ${TABLE} style="table-layout:fixed;">${cells}</table></td></tr>`;
}

module.exports = {
    logoAttachments, withEmbeddedLogo, htmlEsc, mailStrong, mailLayout, mailNote, mailAlertTag, mailMuted,
    mailPanel, mailRows, mailList, detailRow, statsRow,
};
