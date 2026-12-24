const { htmlEsc, mailStrong, mailLayout, mailAlertTag, mailMuted, mailPanel, mailRows, mailList, detailRow, statsRow } = require('./mail-layout');

const greeting = (name) => `Hi ${htmlEsc(name || 'there')}, `;
const namedTargets = (preposition, targets) => (targets ? ` ${preposition} ${mailStrong(targets)}` : '');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function accessGrantedMail({ name, targets, until, note }) {
    return mailLayout({
        heading: 'Access Granted',
        lead: `${greeting(name)}you've been granted temporary access${namedTargets('to', targets)}. It is active now and will be revoked automatically when it expires.`,
        blocks: [mailRows([['Access To', targets], ['Expires', until], ['Note', note]])],
    });
}

function accessEndedMail({ name, targets, expired }) {
    return mailLayout({
        heading: 'Temporary Access Ended',
        lead: `${greeting(name)}your temporary access${namedTargets('to', targets)} has ${expired ? 'expired' : 'been revoked'}. If you still need it, submit a new request.`,
        blocks: [mailRows([['Access To', targets]])],
    });
}

function deviceApprovedMail({ name, device, approvedFor, until, tempDevice }) {
    return mailLayout({
        heading: 'Device Approved',
        lead: `${greeting(name)}your device ${mailStrong(device)} has been approved. It can now connect to the network.`,
        blocks: [
            mailRows([['Device', device], ['Approved For', approvedFor], ['Until', until]]),
            tempDevice && '<b>Temporary device:</b> when the approved period ends, this device is <b>deleted automatically</b>. It must be re-enrolled to connect again.',
        ],
    });
}

function deviceAutoApprovedMail({ name, device }) {
    return mailLayout({
        heading: 'Device Approved',
        lead: `${greeting(name)}your device ${mailStrong(device)} was blocked when it connected, and it has now been approved. To get access, open the NetBird app on this device, disconnect, and connect again.`,
        blocks: [mailRows([['Device', device]])],
        action: {},
    });
}

function deviceBlockedMail({ name, device, reason }) {
    const appUrl = process.env.BASE_URL;
    return mailLayout({
        heading: 'Device Blocked',
        lead: `${greeting(name)}your device ${mailStrong(device)} just tried to connect to the network and was blocked. It does not pass the compliance checks, so it has no network access right now.`,
        blocks: [
            mailRows([['Device', device], ['Blocked Because', reason]]),
            mailList('What You Can Do', [
                ['Request a bypass', 'Ask an admin to approve this device. Once approved, it connects immediately.'],
                ['Temporary device?', 'If this is a loaner or short-lived machine, tick "Temporary device" in the request. It gets approved for a limited time and is removed automatically when the period ends.'],
            ]),
            'Both options are on the Request Access page. Your request goes straight to an admin for review.',
        ],
        action: { label: 'Open Request Access', url: appUrl && `${appUrl}/request-access` },
    });
}

function signInMail({ name, device, os, location, ip, when }) {
    return mailLayout({
        heading: 'New Sign-In to NetBird',
        lead: `${greeting(name)}your account just signed in on ${mailStrong(device)}.`,
        blocks: [
            mailRows([['Device', device], ['Operating System', os], ['Location', location], ['IP Address', ip], ['Time', when]]),
            "If this was you, there is nothing to do. If you don't recognize this sign-in, contact your IT team right away.",
        ],
    });
}

function bypassEndedMail({ name, device, why }) {
    const deleted = why === 'deleted';
    return mailLayout({
        heading: deleted ? 'Temporary Device Deleted' : 'Device Bypass Ended',
        lead: greeting(name) + (deleted
            ? `the approved period for your temporary device ${mailStrong(device)} has ended and the device has been deleted. Re-enroll it if you need it again.`
            : `the compliance bypass on your device ${mailStrong(device)} has ${why === 'expired' ? 'expired' : 'been removed'}. It is blocked again until it passes the compliance checks.`),
        blocks: [mailRows([['Device', device]])],
    });
}

function requestDeniedMail({ name, targets, reason }) {
    return mailLayout({
        heading: 'Access Request Denied',
        lead: `${greeting(name)}your access request${namedTargets('for', targets)} was denied.`,
        blocks: [mailRows([['Requested', targets], ['Reason', reason]])],
    });
}

function requestExpiredMail({ name, targets }) {
    return mailLayout({
        heading: 'Access Request Expired',
        lead: `${greeting(name)}your access request${namedTargets('for', targets)} expired without a decision. If you still need the access, please submit it again.`,
        blocks: [mailRows([['Requested', targets]])],
    });
}

function cloudIncidentMail({ heading, started, rows, url }) {
    return mailLayout({
        heading,
        lead: started ? 'NetBird Cloud reports an open incident.' : 'NetBird Cloud no longer lists this incident as open.',
        blocks: [mailRows(rows)],
        action: { label: 'Open the Incident', url },
    });
}

const OVERLAPS_LISTED = 50;
function addressOverlapMail({ pairs, account }) {
    const side = (r) => `${r.networkName || r.networkId}: ${r.name || r.id} (${r.address})`;
    const how = { address: 'Same or overlapping address as', dns: 'Resolves to the same address as' };
    const more = pairs.length - OVERLAPS_LISTED;
    const appUrl = process.env.BASE_URL;
    return mailLayout({
        heading: 'Address Overlap Between Networks',
        lead: `${plural(pairs.length, 'new overlap')} found${account ? ` in ${mailStrong(account)}` : ''}. Someone who can edit one of these networks may reach the other network's address through it.`,
        blocks: [
            mailList('New Overlaps', pairs.slice(0, OVERLAPS_LISTED).map(p => [side(p.a), `${how[p.kind]} ${side(p.b)}`])),
            more > 0 && `${plural(more, 'more overlap')} not listed here.`,
            account && `Switch to ${mailStrong(account)} in NetBird Control to see these networks.`,
        ],
        ...(account ? {} : { action: { label: 'Open Networks', url: appUrl && `${appUrl}/networks` } }),
    });
}

function tenantPanel(t) {
    return mailPanel({
        title: t.name,
        subtitle: t.plan,
        aside: t.issues ? mailAlertTag(plural(t.issues, 'issue')) : mailMuted('No issues'),
    }, [
        statsRow([
            ['Users', t.users], ['Billed', t.billed], ['Peers', t.peers],
            ['Online', t.online], ['Offline 30d+', t.offline30d], ['Outdated', t.outdated],
        ], 3),
        ...(t.missing.length ? [detailRow(['Missing', t.missing.join(', ')])] : []),
    ]);
}
function mspDigestMail({ generatedAt, totals, tenants }) {
    return mailLayout({
        heading: 'MSP Weekly Digest',
        lead: `${plural(tenants.length, 'tenant')}, generated ${htmlEsc(generatedAt)}.`,
        blocks: [
            mailPanel({ title: 'Fleet Totals' }, [statsRow([
                ['Active Users', totals.activeUsers], ['Billed Users', totals.billedUsers],
                ['Peers', totals.peers], ['Known Issues', totals.issues],
            ], 2)]),
            ...tenants.map(tenantPanel),
        ],
    });
}

function accessReviewMail({ grants, bypasses, overview, week, hygiene }) {
    return mailLayout({
        heading: 'Weekly Access Review',
        lead: "Weekly summary of currently open access. Review anything that shouldn't still be open.",
        blocks: [
            mailList(`Active Temporary Grants (${grants.length})`, grants),
            mailList(`Active Device Bypasses (${bypasses.length})`, bypasses),
            mailRows(overview, 'Overview'),
            mailRows(week, 'This Week'),
            mailRows(hygiene, 'Hygiene'),
            'Details are under Operations &rsaquo; Cleanup in the app.',
        ],
    });
}

module.exports = {
    accessGrantedMail, accessEndedMail, deviceApprovedMail, deviceAutoApprovedMail, deviceBlockedMail, signInMail, bypassEndedMail,
    requestDeniedMail, requestExpiredMail, cloudIncidentMail, addressOverlapMail, mspDigestMail, accessReviewMail,
};
