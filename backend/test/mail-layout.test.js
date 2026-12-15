const test = require('node:test');
const assert = require('node:assert/strict');

const { mailLayout, mailRows, mailStrong, logoAttachments, withEmbeddedLogo } = require('../lib/mail-layout');

const withBaseUrl = (value, fn) => {
    const before = process.env.BASE_URL;
    if (value === undefined) delete process.env.BASE_URL; else process.env.BASE_URL = value;
    try { return fn(); } finally { if (before === undefined) delete process.env.BASE_URL; else process.env.BASE_URL = before; }
};
const signIn = () => mailLayout({ heading: 'New Sign-In', lead: 'Hi', blocks: [mailRows([['Time', '1 Dec 2026, 16:03']])] });
const outsideOutlookForWindows = (html) => html.replace(/<!--\[if mso\]>.*?<!\[endif\]-->/gs, '');

test('the email declares left-to-right on html, body and both outer tables, so a right-to-left mail client keeps it left to right', () => {
    const html = signIn();
    assert.match(html, /<html dir="ltr"/);
    assert.match(html, /<body dir="ltr"/);
    assert.equal((html.match(/<table role="presentation"[^>]*dir="ltr"/g) || []).length, 2);
});

test('no table has a fixed pixel width, so a phone shows the email at full text size instead of shrinking it', () => {
    const html = outsideOutlookForWindows(signIn());
    assert.doesNotMatch(html, /<t(?:able|d)[^>]*\swidth="\d+"/);
    assert.doesNotMatch(html, /[^-]width:\d+px/);
    assert.match(html, /max-width:560px/);
});

test('Outlook for Windows, which ignores max-width, gets its own fixed width', () => {
    assert.match(signIn(), /<!--\[if mso\]><table[^>]*width="560"/);
});

test('links a mail client adds to dates and addresses take the text colour', () => {
    const html = signIn();
    assert.match(html, /\.email-bg a \{ color: inherit !important; text-decoration: none !important; \}/);
    assert.match(html, /<table[^>]*class="email-bg"/);
});

test('the app button keeps its own colour against the inherit rule, and is left out when the app has no address', () => {
    const html = withBaseUrl('https://control.example.com', signIn);
    assert.match(html, /<a href="https:\/\/control\.example\.com" style="[^"]*color:#1a1a1a !important;text-decoration:none !important;">Open NetBird Control<\/a>/);
    assert.doesNotMatch(withBaseUrl(undefined, signIn), /<a /);
});

test('every surface and line is a neutral grey in light and dark, so dark-mode Outlook keeps the panels distinct', () => {
    const html = withBaseUrl(undefined, signIn);
    const colours = [...html.matchAll(/(?:background-color|border-color|border-top:1px solid|bgcolor=")[:\s]*#([0-9a-f]{6})/g)].map(m => m[1]);
    const surfaces = colours.filter(c => c !== 'ff6b61');
    assert.ok(surfaces.length > 8);
    for (const c of surfaces) assert.ok(c.slice(0, 2) === c.slice(2, 4) && c.slice(2, 4) === c.slice(4, 6), `#${c} is tinted`);
    assert.match(html, /@media \(prefers-color-scheme: dark\)/);
    assert.match(html, /\[data-ogsb\] \.email-panel \{ background-color: #202020 !important; \}/);
});

test('a short value sits beside its label, a long one goes below it, and an empty one is left out', () => {
    const html = mailRows([['Device', 'SSP-Home'], ['Reason', 'x'.repeat(29)], ['Location', ''], ['Peers', 0], null]);
    assert.match(html, /<td[^>]*align="right"[^>]*>SSP-Home<\/td>/);
    assert.match(html, /<div[^>]*>Reason<\/div><div[^>]*>x{29}<\/div>/);
    assert.doesNotMatch(html, /Location/);
    assert.match(html, />0<\/td>/);
    assert.equal(mailRows([['Requested', '']]), '');
});

test('names and values are escaped', () => {
    assert.match(mailStrong('<img>'), /&lt;img&gt;/);
    assert.match(mailRows([['Note', '<script>']]), /&lt;script&gt;/);
});

test('the logo travels inside the email, and the saved copy holds it in place', () => {
    const html = signIn();
    const [logo] = logoAttachments(html);
    assert.match(html, new RegExp(`src="cid:${logo.cid}"`));
    assert.equal(logo.contentDisposition, 'inline');
    assert.equal(logo.content.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual(logoAttachments('<p>Plain</p>'), []);
    assert.doesNotMatch(withEmbeddedLogo(html), /cid:/);
    assert.match(withEmbeddedLogo(html), /src="data:image\/png;base64,/);
});
