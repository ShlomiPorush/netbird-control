const test = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');

process.env.SMTP_HOST = 'smtp.example.com';
process.env.SMTP_FROM = 'NetBird Control <control@example.com>';
const inMemory = nodemailer.createTransport({ streamTransport: true, buffer: true });
let smtpDown = false;
const delivered = [];
nodemailer.createTransport = () => ({
    sendMail: async (message) => {
        if (smtpDown) throw new Error('connection refused');
        delivered.push((await inMemory.sendMail(message)).message.toString());
    },
});
const { sendMail, setMailObserver } = require('../lib/mail');
const { mailLayout } = require('../lib/mail-layout');

const logged = [];
setMailObserver((entry) => logged.push(entry));
const message = () => ({ to: 'dana@example.com', subject: 'Hello', html: mailLayout({ heading: 'Hello', lead: 'Hi' }) });

test('the logo is sent inside the email, and the outbound log keeps a copy that shows it without the attachment', async () => {
    assert.deepEqual(await sendMail(message()), { ok: true });
    const [, cid] = delivered[0].match(/Content-ID: <([^>]+)>/i);
    assert.match(delivered[0], /Content-Type: image\/png/i);
    assert.match(delivered[0], /Content-Disposition: inline/i);
    assert.ok(delivered[0].replace(/=\r\n/g, '').includes(`cid:${cid}`));
    assert.match(logged[0].html, /src="data:image\/png;base64,/);
});

test('a failed send still logs the email with its logo', async () => {
    smtpDown = true;
    assert.deepEqual(await sendMail(message()), { ok: false, error: 'connection refused' });
    assert.equal(logged.at(-1).ok, false);
    assert.match(logged.at(-1).html, /src="data:image\/png;base64,/);
});
