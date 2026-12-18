const { addressesOverlap, addrRange4 } = require('./blocklist');
const { domainLookup, isDomainAddress } = require('./address-dns');
const { addressOverlapMail } = require('./mail-messages');

const pairKey = (a, b) => [String(a.id), String(b.id)].sort().join('|');

async function findOverlaps(resources, allowedNetworkIds, lookup) {
    const allowed = new Set(allowedNetworkIds.map(String));
    const listed = resources.filter(r => r && r.id && r.address && r.networkId && !allowed.has(String(r.networkId)));
    const domains = listed.filter(r => isDomainAddress(r.address));
    const answers = new Map(await Promise.all(domains.map(async r => [String(r.id), await lookup(String(r.address))])));
    const ipsOf = (r) => answers.get(String(r.id))?.ips || null;
    const reachesRange = (ips, r) => !!ips && !!addrRange4(String(r.address)) && ips.some(ip => addressesOverlap(ip, String(r.address)));
    const kindOf = (a, b) => {
        if (addressesOverlap(String(a.address), String(b.address))) return 'address';
        const ia = ipsOf(a), ib = ipsOf(b);
        if (ia && ib ? ia.some(ip => ib.includes(ip)) : reachesRange(ia, b) || reachesRange(ib, a)) return 'dns';
        return null;
    };
    const pairs = [];
    for (let i = 0; i < listed.length; i++) {
        for (let j = i + 1; j < listed.length; j++) {
            const a = listed[i], b = listed[j];
            if (String(a.networkId) === String(b.networkId)) continue;
            const kind = kindOf(a, b);
            if (kind) pairs.push({ key: pairKey(a, b), kind, a, b });
        }
    }
    const unchecked = new Set(domains.filter(r => answers.get(String(r.id)).failed).map(r => String(r.id)));
    return { pairs, unchecked };
}

function readSeen(raw) {
    if (!raw) return null;
    try {
        const v = JSON.parse(raw);
        return Array.isArray(v) ? new Set(v.map(String)) : null;
    } catch {
        return null;
    }
}

async function sendOverlapMail(pairs, { emails, account, send }) {
    const subject = `${pairs.length === 1 ? 'New address overlap' : `${pairs.length} new address overlaps`} between networks${account ? ` [${account}]` : ''}`;
    const html = addressOverlapMail({ pairs, account });
    const results = await Promise.all(emails.map(to => send({ to, subject, html, tag: 'address-overlap' }).catch(() => ({ ok: false }))));
    return results.some(r => r && r.ok);
}

async function checkAddressOverlaps({ settings, readInventory, readAllowedNetworkIds, store, send, smtpEnabled, account = '', lookup = domainLookup() }) {
    if (!settings.overlapAlerts) {
        if (await store.get()) await store.set('');
        return;
    }
    const [resources, allowed] = await Promise.all([readInventory(), readAllowedNetworkIds()]);
    const { pairs, unchecked } = await findOverlaps(resources, allowed, lookup);
    const raw = await store.get();
    const previous = readSeen(raw);
    const current = new Set(pairs.map(p => p.key));
    if (previous) {
        const live = new Set(resources.map(r => String(r.id)));
        for (const key of previous) {
            const ids = key.split('|');
            if (ids.every(id => live.has(id)) && ids.some(id => unchecked.has(id))) current.add(key);
        }
        const fresh = pairs.filter(p => !previous.has(p.key));
        if (fresh.length && settings.overlapEmails.length && smtpEnabled) {
            const delivered = await sendOverlapMail(fresh, { emails: settings.overlapEmails, account, send });
            if (!delivered) for (const p of fresh) current.delete(p.key);
        }
    }
    const stored = JSON.stringify([...current].sort());
    if (stored !== raw) await store.set(stored);
}

module.exports = { findOverlaps, checkAddressOverlaps };
