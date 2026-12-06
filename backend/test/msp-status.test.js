const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const crypto = require('crypto');

const nb = require('../lib/netbird');

let reply = null;
let reads = 0;
const server = http.createServer((req, res) => {
    if (req.url.split('?')[0] !== '/api/integrations/msp') { res.statusCode = 200; res.end('[]'); return; }
    reads++;
    if (reply === 'drop') { req.socket.destroy(); return; }
    res.statusCode = reply.status;
    res.setHeader('content-type', 'application/json');
    if (reply.status === 429) res.setHeader('retry-after', '0');
    res.end(typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body));
});

let clock = 0;
test.before(async () => {
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    nb._nbApi.url = `http://127.0.0.1:${server.address().port}`;
    nb._nbApi.token = crypto.randomBytes(16).toString('hex');
    nb._setNetbirdTimingForTests({ sleep: async (ms) => { clock += ms; }, now: () => clock });
});
test.after(async () => {
    nb._nbApi.url = ''; nb._nbApi.token = '';
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
});

const statusFor = async (answer) => {
    nb.bustMspCache();
    reply = answer;
    reads = 0;
    const first = await nb.getMspStatus().then((v) => v, (e) => e);
    const second = await nb.getMspStatus().then((v) => v, (e) => e);
    return { first, second, reads };
};

test('an activated MSP account is available, and the answer is cached', async () => {
    const out = await statusFor({ status: 200, body: { activated_at: '2026-01-01T00:00:00Z', name: 'MSP', domain: 'msp.example.com', status: 'active' } });
    assert.deepEqual(out.first, { available: true, name: 'MSP', domain: 'msp.example.com', status: 'active' });
    assert.deepEqual(out.second, out.first);
    assert.equal(out.reads, 1);
});

test('only a 2xx object without activated_at, a 403 or a 404 is cached as unavailable', async () => {
    for (const answer of [{ status: 200, body: { name: 'not an MSP' } }, { status: 403, body: { message: 'forbidden' } }, { status: 404, body: 'not found' }]) {
        const out = await statusFor(answer);
        assert.deepEqual(out.first, { available: false }, `HTTP ${answer.status}`);
        assert.deepEqual(out.second, { available: false }, `HTTP ${answer.status}`);
        assert.equal(out.reads, 1, `HTTP ${answer.status}`);
    }
});

test('a failed or unreadable answer throws and is not cached', async () => {
    const cases = [
        ['no answer', 'drop'],
        ['HTTP 429', { status: 429, body: { message: 'too many requests', code: 429 } }],
        ['HTTP 500', { status: 500, body: { message: 'internal error' } }],
        ['HTTP 502', { status: 502, body: '<html>bad gateway</html>' }],
        ['HTTP 401', { status: 401, body: { message: 'token invalid' } }],
        ['a null body', { status: 200, body: 'null' }],
        ['a list body', { status: 200, body: '[]' }],
        ['an HTML body', { status: 200, body: '<html>proxy login</html>' }],
    ];
    for (const [label, answer] of cases) {
        const out = await statusFor(answer);
        assert.ok(out.first instanceof Error, label);
        assert.ok(out.second instanceof Error, label);
        assert.ok(out.reads >= 2, `${label} is read again`);
    }
});
