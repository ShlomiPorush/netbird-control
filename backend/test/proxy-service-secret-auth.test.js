const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const nb = require('../lib/netbird');
let service, puts;
const clone = (v) => JSON.parse(JSON.stringify(v));
nb.netbirdGet = async (path) => (path === '/api/reverse-proxies/services/s1' ? clone(service) : null);
nb.netbirdReq = async (method, path, body) => {
    if (method === 'GET') {
        const found = await nb.netbirdGet(path);
        return found === null ? { status: 404, body: { message: 'not found' } } : { status: 200, body: found };
    }
    puts.push({ method, path, body });
    return { status: 200, body: {} };
};
nb.bustNbCaches = () => { };
nb.bustReverseProxyCache = () => { };
const core = require('../lib/core');
core.pool.query = async () => ({ rows: [] });
const { updateProxyService, sanitizeProxyService } = require('../db');

const KINDS = [
    { patchKey: 'password', nbKey: 'password_auth', valueKey: 'password', required: /a password is required/ },
    { patchKey: 'pin', nbKey: 'pin_auth', valueKey: 'pin', required: /a PIN is required/ },
];

const serviceWith = (nbKey, valueKey, enabled) => ({
    id: 's1', domain: 's1.example.com', enabled: true, mode: 'http', proxy_cluster: 'c1',
    targets: [{ target_type: 'host', target_id: 'h1', host: '10.0.0.1', port: 80, protocol: 'http', enabled: true }],
    auth: { [nbKey]: { enabled, [valueKey]: '' } },
});
const sentAuth = (nbKey) => puts.find(p => p.method === 'PUT').body.auth[nbKey];

for (const k of KINDS) {
    test(`${k.patchKey}: NetBird never returns the stored secret, so an enabled one reads as enabled`, () => {
        assert.deepEqual(sanitizeProxyService(serviceWith(k.nbKey, k.valueKey, true)).auth[k.patchKey], { enabled: true });
    });

    test(`${k.patchKey}: saving an enabled one without a new value keeps it in NetBird`, async () => {
        service = serviceWith(k.nbKey, k.valueKey, true); puts = [];
        await updateProxyService('s1', { name: 'renamed', auth: { [k.patchKey]: { enabled: true } } });
        assert.deepEqual(sentAuth(k.nbKey), { enabled: true, [k.valueKey]: '' });
    });

    test(`${k.patchKey}: removing it disables it in NetBird`, async () => {
        service = serviceWith(k.nbKey, k.valueKey, true); puts = [];
        await updateProxyService('s1', { auth: { [k.patchKey]: { enabled: false } } });
        assert.deepEqual(sentAuth(k.nbKey), { enabled: false, [k.valueKey]: '' });
    });

    test(`${k.patchKey}: a new value replaces the stored one`, async () => {
        service = serviceWith(k.nbKey, k.valueKey, true); puts = [];
        const fresh = String(crypto.randomInt(100000, 1000000));
        await updateProxyService('s1', { auth: { [k.patchKey]: { enabled: true, value: fresh } } });
        assert.deepEqual(sentAuth(k.nbKey), { enabled: true, [k.valueKey]: fresh });
    });

    test(`${k.patchKey}: turning it on needs a value when none is stored`, async () => {
        service = serviceWith(k.nbKey, k.valueKey, false); puts = [];
        await assert.rejects(updateProxyService('s1', { auth: { [k.patchKey]: { enabled: true } } }), k.required);
        assert.deepEqual(puts, []);
    });
}
