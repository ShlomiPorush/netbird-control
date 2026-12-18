const { addressesOverlap, addrRange4 } = require('./blocklist');
const { domainLookup, isDomainAddress } = require('./address-dns');
const { addressOverlapMail } = require('./mail-messages');

const addressOf = (r) => String(r.address).trim().toLowerCase();
const sideKey = (r) => `${r.id}@${addressOf(r)}`;
const pairKey = (a, b) => [sideKey(a), sideKey(b)].sort().join('|');
const rangesMeet = (x, y) => x.start <= y.end && y.start <= x.end;

async function findOverlaps(resources, allowedNetworkIds, lookup) {
    const allowed = new Set(allowedNetworkIds.map(String));
    const listed = resources
        .filter(r => r && r.id && r.address && r.networkId && !allowed.has(String(r.networkId)))
        .map(r => ({ r, net: String(r.networkId), range: addrRange4(addressOf(r)), domain: isDomainAddress(r.address) }));
    await Promise.all(listed.filter(x => x.domain).map(async x => {
        const answer = await lookup(String(x.r.address));
        x.ips = new Set(answer.ips);
        x.ipRanges = answer.ips.map(addrRange4).filter(Boolean);
    }));
    const reaches = (d, x) => !!d.ipRanges && !!x.range && d.ipRanges.some(ir => rangesMeet(ir, x.range));
    const kindOf = (a, b) => {
        if (a.range && b.range) return rangesMeet(a.range, b.range) ? 'address' : null;
        if (!a.range && !b.range && addressesOverlap(addressOf(a.r), addressOf(b.r))) return 'address';
        if (a.ips && b.ips) return [...a.ips].some(ip => b.ips.has(ip)) ? 'dns' : null;
        return reaches(a, b) || reaches(b, a) ? 'dns' : null;
    };
    const pairs = [];
    for (let i = 0; i < listed.length; i++) {
        for (let j = i + 1; j < listed.length; j++) {
            const a = listed[i], b = listed[j];
            if (a.net === b.net) continue;
            const kind = kindOf(a, b);
            if (kind) pairs.push({ key: pairKey(a.r, b.r), kind, a: a.r, b: b.r });
        }
    }
    return pairs;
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
    if (!settings.overlapAlerts) return;
    const [resources, allowed] = await Promise.all([readInventory(), readAllowedNetworkIds()]);
    const pairs = await findOverlaps(resources, allowed, lookup);
    const raw = await store.get();
    const previous = readSeen(raw);
    const current = new Set(pairs.map(p => p.key));
    if (previous) {
        const live = new Set(resources.filter(r => r && r.id && r.address).map(sideKey));
        for (const key of previous) if (key.split('|').every(side => live.has(side))) current.add(key);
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
