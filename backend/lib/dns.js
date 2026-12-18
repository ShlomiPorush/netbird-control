const { netbirdReq, bustNbCaches, NETBIRD_READONLY } = require('./netbird');
const { nbListBody } = require('./pure');

function dnsError(message, status = 502, code) {
    const e = new Error(message);
    e.status = status;
    if (code) e.code = code;
    return e;
}

const unclear = (r) => !NETBIRD_READONLY && (!r || !r.status || r.status >= 500 || r.status === 429);
const said = (r) => (r && ((r.body && (r.body.message || r.body.error)) || r.error || r.raw)) || '';

async function write(method, path, body, what) {
    const r = await netbirdReq(method, path, body);
    if (r && r.status >= 200 && r.status < 300) return r.body;
    if (unclear(r)) throw dnsError(`NetBird did not confirm that it ${what}. Refresh to check before you try again.`, 502, 'unclear');
    throw dnsError(String(said(r)) || `NetBird refused the change (${r && r.status}).`, 502);
}

async function readList(path, what) {
    const list = nbListBody(await netbirdReq('GET', path));
    if (!list) throw dnsError(`Couldn't read the ${what} from NetBird. Try again.`);
    return list;
}

async function readOne(path) {
    const r = await netbirdReq('GET', path);
    return r && r.status >= 200 && r.status < 300 && r.body && typeof r.body === 'object' ? r.body : null;
}

const enc = encodeURIComponent;
const nsPath = (id) => `/api/dns/nameservers${id === undefined ? '' : '/' + enc(id)}`;
const zonePath = (id) => `/api/dns/zones${id === undefined ? '' : '/' + enc(id)}`;
const recordPath = (zoneId, id) => `${zonePath(zoneId)}/records${id === undefined ? '' : '/' + enc(id)}`;

const listNameservers = () => readList(nsPath(), 'nameservers');
const listZones = () => readList(zonePath(), 'DNS zones');

async function getDnsSettings() {
    const settings = await readOne('/api/dns/settings');
    if (!settings) throw dnsError("Couldn't read the DNS settings from NetBird. Try again.");
    return settings;
}

async function changingGroups(fn) {
    try {
        return await fn();
    } finally {
        bustNbCaches('usage');
    }
}

const createNameserver = (body) => changingGroups(() => write('POST', nsPath(), body, 'created the nameserver'));
const updateNameserver = (id, body) => changingGroups(() => write('PUT', nsPath(id), body, 'saved the nameserver'));
const deleteNameserver = (id) => changingGroups(() => write('DELETE', nsPath(id), undefined, 'deleted the nameserver'));

const createZone = (body) => changingGroups(() => write('POST', zonePath(), body, 'created the zone'));
const updateZone = (id, body) => changingGroups(() => write('PUT', zonePath(id), body, 'saved the zone'));
const deleteZone = (id) => changingGroups(() => write('DELETE', zonePath(id), undefined, 'deleted the zone'));

const createRecord = (zoneId, body) => write('POST', recordPath(zoneId), body, 'created the record');
const updateRecord = (zoneId, id, body) => write('PUT', recordPath(zoneId, id), body, 'saved the record');
const deleteRecord = (zoneId, id) => write('DELETE', recordPath(zoneId, id), undefined, 'deleted the record');

const updateDnsSettings = (body) => write('PUT', '/api/dns/settings', body, 'saved the DNS settings');

async function nameserverLabel(id) {
    const ns = await readOne(nsPath(id));
    return (ns && ns.name) || id;
}

async function zoneLabel(id) {
    const zone = await readOne(zonePath(id));
    return (zone && (zone.domain || zone.name)) || id;
}

async function recordLabel(zoneId, id) {
    const record = await readOne(recordPath(zoneId, id));
    return record && record.name ? `${record.name} ${record.type || ''}`.trim() : id;
}

module.exports = {
    listNameservers, createNameserver, updateNameserver, deleteNameserver,
    listZones, createZone, updateZone, deleteZone,
    createRecord, updateRecord, deleteRecord,
    getDnsSettings, updateDnsSettings,
    nameserverLabel, zoneLabel, recordLabel,
};
