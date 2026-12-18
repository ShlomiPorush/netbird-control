const dns = require('dns');
const { domainToASCII } = require('url');
const { addressesOverlap, addrRange4 } = require('./blocklist');

const NAME_MISSING = new Set(['ENOTFOUND', 'ENODATA']);
const LOOKUP_TIMEOUT_MS = 1500;

function resolve4(name) {
    return new dns.promises.Resolver({ timeout: LOOKUP_TIMEOUT_MS, tries: 1 }).resolve4(name);
}

const isWildcardAddress = (address) => String(address || '').trim().startsWith('*.');

function isDomainAddress(address) {
    const s = String(address || '').trim();
    return !!s && !isWildcardAddress(s) && !addrRange4(s) && !s.includes(':') && /[^\d./]/.test(s);
}

function domainLookup() {
    const answers = new Map();
    return (name) => {
        const typed = String(name).trim().toLowerCase();
        const key = domainToASCII(typed) || typed;
        if (!answers.has(key)) {
            answers.set(key, module.exports.resolve4(key).then(
                (ips) => ({ ips: (Array.isArray(ips) ? ips : []).map(String) }),
                (e) => (NAME_MISSING.has(e && e.code) ? { ips: [] } : { failed: (e && e.code) || 'ERROR', ips: [] }),
            ));
        }
        return answers.get(key);
    };
}

function dnsUnavailable(name) {
    const e = new Error(`Couldn't look up "${name}" in DNS, so it wasn't checked against the other networks and nothing was saved. Try again.`);
    e.code = 'ADDRESS_DNS_UNAVAILABLE'; e.status = 502;
    return e;
}

async function otherNetworkConflict(address, others, lookup) {
    const cand = String(address || '').trim();
    const withAddress = others.filter(r => r && r.address);
    const direct = withAddress.find(r => addressesOverlap(cand, String(r.address)));
    if (direct) return direct;
    const candIsDomain = isDomainAddress(cand);
    if (!candIsDomain && !addrRange4(cand)) return null;
    let candIps = [];
    if (candIsDomain) {
        const own = await lookup(cand);
        if (own.failed) throw dnsUnavailable(cand);
        if (!own.ips.length) return null;
        candIps = own.ips;
        const covering = withAddress.find(r => addrRange4(String(r.address)) && candIps.some(ip => addressesOverlap(ip, String(r.address))));
        if (covering) return covering;
    }
    const domains = withAddress.filter(r => isDomainAddress(r.address));
    const answers = await Promise.all(domains.map(r => lookup(String(r.address))));
    const reaches = (ips) => (candIsDomain
        ? ips.some(ip => candIps.includes(ip))
        : ips.some(ip => addressesOverlap(ip, cand)));
    return domains.find((r, i) => reaches(answers[i].ips)) || null;
}

module.exports = { resolve4, domainLookup, otherNetworkConflict, isWildcardAddress, isDomainAddress };
