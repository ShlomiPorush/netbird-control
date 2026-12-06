const test = require('node:test');
const assert = require('node:assert/strict');

const { mailLayout, mailRows } = require('../lib/mail');

const withBaseUrl = (fn) => {
    const before = process.env.BASE_URL;
    process.env.BASE_URL = 'https://control.example.com';
    try { return fn(); } finally { if (before === undefined) delete process.env.BASE_URL; else process.env.BASE_URL = before; }
};

test('the email declares left-to-right on html, body and both outer tables, so a right-to-left mail client keeps it left to right', () => {
    const html = mailLayout('New Sign-In', '<p>Hi</p>');
    assert.match(html, /<html dir="ltr"/);
    assert.match(html, /<body dir="ltr"/);
    assert.equal((html.match(/<table role="presentation"[^>]*dir="ltr"/g) || []).length, 2);
});

test('links a mail client adds to dates and addresses take the text colour', () => {
    const html = mailLayout('New Sign-In', mailRows([['Time', '1 Dec 2026, 16:03']]));
    assert.match(html, /<style>\.email-bg a \{ color: inherit !important; text-decoration: none !important; \}<\/style>/);
    assert.match(html, /<table role="presentation" class="email-bg"/);
});

test('the app link keeps its brand colour against the inherit rule', () => {
    const html = withBaseUrl(() => mailLayout('New Sign-In', '<p>Hi</p>'));
    assert.match(html, /<a href="https:\/\/control\.example\.com" style="color:#f68330 !important;text-decoration:none">NetBird Control<\/a>/);
});

test('the card uses neutral greys that dark-mode Outlook keeps distinct', () => {
    const html = mailLayout('New Sign-In', '<p>Hi</p>');
    assert.match(html, /border:1px solid #e0e0e0/);
    assert.match(html, /border-bottom:1px solid #eeeeee/);
    assert.doesNotMatch(html, /#e6e8eb|#eef0f2/);
});
