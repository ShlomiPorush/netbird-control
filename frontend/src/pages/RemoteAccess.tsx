import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Globe, Loader2, Lock, MonitorPlay, Plus, Terminal, Trash2, X as XIcon, XCircle } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { requestAccessLink } from '@/lib/requestAccess';
import { DEFAULT_PORT, apiText, remoteApi, cleanAddressInput, type RemoteHealth, type RemoteInfo, type RemoteProtocol, type RemoteSession, type ServerBookmark } from '@/lib/remoteAccess';
import { cn } from '@/lib/cn';
import Button from '@nb/components/Button';
import { Input } from '@nb/components/Input';
import { Textarea } from '@nb/components/Textarea';
import { PROTOCOL_ICON, WEB_ENDED_TEXT, WEB_SESSIONS_KEY, WEB_TITLE, closesIn, isWebEnded, launchScreenSize, minutesLeft, sessionScreenSize, useRemoteSessions } from '@/components/remote/RemoteSessions';
import { FLOW_BUTTON, FLOW_INPUT, FLOW_INPUT_BOX, FLOW_NOTICE, FLOW_QUIET, FLOW_TEXTAREA, FlowCard, FlowField, FlowHeader, FlowLoading, FlowTile, NB_SCOPE, NbControls } from '@/components/remote/flow';
import { ServiceStatus } from '@/components/remote/ServiceStatus';
import { AddResourceModal } from '@/components/networks/AddResourceModal';
import {
  FailureBox, PACE_KEY, StepList, StepSummary, freshSteps, handoffSteps, pickDwell, usePacedSteps, withStep,
  type Failure, type Step, type StepKey, type StepState,
} from '@/components/remote/steps';

const SECTION_LABEL = 'mb-2 text-[0.8rem] font-semibold text-nb-gray-900 dark:text-nb-gray-50';
const PROTOCOL_LABEL: Record<RemoteProtocol, string> = { rdp: 'RDP', ssh: 'SSH', web: 'Browser' };
const HERO_TEXT: Record<RemoteProtocol, string> = {
  rdp: 'Open an RDP or SSH session to any server your NetBird access allows.',
  ssh: 'Open an RDP or SSH session to any server your NetBird access allows.',
  web: "Open a browser for public websites. Sites see the office's internet address.",
};
const WEB_READY_CODES = new Set(['BROWSER_DISABLED', 'GATEWAY_NOT_READY', 'BROWSER_UNAVAILABLE']);
const WEB_FALLBACK: Record<string, string> = {
  BROWSER_DISABLED: 'Browser sessions are turned off. Ask an administrator.',
  GATEWAY_NOT_READY: "The browser service isn't ready. Try again in a few minutes, or tell an administrator.",
  BROWSER_CAPACITY: 'All browsers are in use right now. Try again in a few minutes.',
  BROWSER_USER_LIMIT: 'You already have the most browsers you may open. Resume one, or close one to open a new one.',
};
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
// While remote access is getting ready, ask again this often, for at most this long.
const READY_RETRY_MS = 5000;
const READY_WAIT_MS = 150_000;
const NOT_READY = "Remote Access still isn't ready. Try again in a few minutes, or tell an administrator.";
// Launch link refusals whose text already says what to do (the link is used up): the ones that
// say how to start again, and the ones where an administrator must act first.
const LINK_SAYS_AGAIN = new Set(['EXPIRED', 'KEY_REVOKED', 'WRONG_USER', 'AUDIT_FAILED', 'UNAVAILABLE', 'NO_SSO', 'DISABLED', 'FORBIDDEN']);
const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
const START_AGAIN = 'Start the connection again from the system that sent you here.';
const validPort = (p: number) => Number.isInteger(p) && p >= 1 && p <= 65535;
// A request still unanswered this long after the deadline ends the wait (its answer is ignored).
const REQUEST_GRACE_MS = 10_000;
const TIMED_OUT = Symbol('timed out');
function bounded<T>(p: Promise<T>, deadline: number): Promise<T | typeof TIMED_OUT> {
  const left = Math.max(0, deadline - Date.now()) + REQUEST_GRACE_MS;
  let timer: number | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((done) => { timer = window.setTimeout(() => done(TIMED_OUT), left); });
  return Promise.race([p, timeout]).finally(() => window.clearTimeout(timer));
}

// "Resource (name -> ip:port)" from what the server actually opened.
function sessionTitle(s: RemoteSession, port: number): string {
  if (!s.address) return '';
  const where = s.name && s.gateway === 'ip' && s.address !== s.name ? `${s.name} → ${s.address}` : (s.name || s.address);
  return s.resource?.name ? `${s.resource.name} (${where}:${port})` : `${where}:${port}`;
}

// The target a check was for: "Add As Resource" belongs to it, and goes away when the form changes.
const targetKey = (address: string, port: number) => `${address.trim().toLowerCase()}|${port}`;

// The page runs the checks (access, path, SSH credentials) and asks the server for a session.
// The session itself opens as a tab in the session view (components/remote/RemoteSessions.tsx),
// which keeps it running while the user moves around the portal.
// 'checked': the checks passed after a resource was added; the user connects from there.
type Phase = 'form' | 'checking' | 'checked' | 'ssh-creds' | 'opening';

export default function RemoteAccess() {
  const info = useQuery({ queryKey: ['remote-access-info'], queryFn: ({ signal }) => remoteApi.info(signal) });
  const canUse = !!info.data?.available && !!info.data?.allowed;
  // The service status line: asked when the page loads, when a check starts, and on its refresh
  // button. Never on a timer, on focus or on reconnect: every request is the user's own action.
  const health = useQuery({
    queryKey: ['remote-access-health'], queryFn: ({ signal }) => remoteApi.health(signal), enabled: canUse, networkMode: 'always',
    staleTime: Infinity, refetchOnMount: 'always', refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false,
  });
  const bookmarks = useQuery({
    queryKey: ['remote-access-bookmarks'], queryFn: ({ signal }) => remoteApi.bookmarks(signal), enabled: canUse, refetchOnMount: 'always',
    retry: (failed, e) => failed < READY_WAIT_MS / READY_RETRY_MS && e instanceof ApiError && e.status === 503, retryDelay: READY_RETRY_MS,
  }).data?.bookmarks || [];
  const healthHidden = health.error instanceof ApiError && health.error.status === 403;
  // A refresh that failed shows every part as unknown, not the earlier answer.
  const healthShown: RemoteHealth | null = health.isError
    ? {
      netbird: 'unknown', gateway: 'unknown',
      ...(health.data?.namesGateway ? { namesGateway: 'unknown' as const } : {}),
      ...(health.data?.browserGateway ? { browserGateway: 'unknown' as const } : {}),
    }
    : health.data || null;
  const sessions = useRemoteSessions();
  const [protocol, setProtocol] = useState<RemoteProtocol>('rdp');
  const [address, setAddress] = useState('');
  const [port, setPort] = useState(String(DEFAULT_PORT.rdp));
  const [portTouched, setPortTouched] = useState(false);
  const [phase, setPhase] = useState<Phase>('form');
  const [steps, setSteps] = useState<Step[]>(freshSteps);
  const [dwell, setDwell] = useState(pickDwell);
  const { shown, caughtUp } = usePacedSteps(steps, dwell);
  const [failure, setFailure] = useState<Failure | null>(null);
  // What the checks found, for the session tab (state set in this handler lands only later).
  const checked = useRef<{ label: string; access?: string; path?: string }>({ label: '' });

  // SSH credentials (asked after the checks pass, sent with the session request).
  const [sshUser, setSshUser] = useState('');
  const sshPrefill = useRef({ key: '', name: '' });
  const [sshPass, setSshPass] = useState('');
  const [sshKey, setSshKey] = useState('');
  const [sshPassphrase, setSshPassphrase] = useState('');

  useEffect(() => {
    const blockBrowserMenu = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('input, textarea, [contenteditable="true"]')) e.preventDefault();
    };
    document.addEventListener('contextmenu', blockBrowserMenu);
    return () => document.removeEventListener('contextmenu', blockBrowserMenu);
  }, []);

  useEffect(() => { if (!portTouched && protocol !== 'web') setPort(String(DEFAULT_PORT[protocol])); }, [protocol, portTouched]);
  const browserOn = !!info.data?.browser;
  useEffect(() => { if (info.data && !info.data.browser) setProtocol((p) => (p === 'web' ? 'rdp' : p)); }, [info.data]);
  const runProtocol = useRef<RemoteProtocol>('rdp');

  // A launch link from another system (/remote-access?launch=<ticket>): opened once, with the
  // credentials the server already holds. The server uses a link up on its first try, so the page
  // first waits for remote access to be ready - a fresh /info answer (never the cache) without
  // settling - and only then sends it. One run handles one stay on the link: Cancel, the link
  // leaving the address or leaving the page ends it, and coming back to a link that was not sent
  // yet starts a new run. The link leaves the address only once it was sent (or on Cancel), so a
  // reload or a sign-in in between comes back to it.
  const [params, setParams] = useSearchParams();
  const launchTicket = params.get('launch') || '';
  // A banner belongs to its link. keep: the result of a link that was sent, shown after the link
  // left the address on purpose.
  const [launch, setLaunch] = useState<{ state: 'opening' | 'waiting'; ticket: string } | { state: 'failed'; message: string; ticket: string; keep?: boolean } | null>(null);
  const qc = useQueryClient();
  const addSession = sessions.add;
  const run = useRef<{ ticket: string; stopped: boolean; timer?: number; ctrl: AbortController } | null>(null);
  // Links already sent to the server in this page (used up there).
  const sent = useRef(new Set<string>());
  const onLink = (ticket: string) => new URLSearchParams(window.location.search).get('launch') === ticket;
  const dropLink = (ticket: string) => {
    if (onLink(ticket)) setParams(() => { const n = new URLSearchParams(window.location.search); n.delete('launch'); return n; }, { replace: true });
  };
  const stopRun = () => {
    if (run.current) { run.current.stopped = true; window.clearTimeout(run.current.timer); run.current.ctrl.abort(); }
    run.current = null;
  };
  useEffect(() => () => stopRun(), []);
  const cancelLaunch = () => { stopRun(); dropLink(launchTicket); setLaunch(null); };
  useEffect(() => {
    // Another link or none (New Session from the session view, history): the run and the banner of
    // the link that left go, before anything else.
    if (run.current && run.current.ticket !== launchTicket) stopRun();
    setLaunch((l) => (l && l.ticket !== launchTicket && !(l.state === 'failed' && l.keep) ? null : l));
    if (!launchTicket) return;
    if (run.current?.ticket === launchTicket || sent.current.has(launchTicket)) return;
    const me: { ticket: string; stopped: boolean; timer?: number; ctrl: AbortController } = { ticket: launchTicket, stopped: false, ctrl: new AbortController() };
    run.current = me;
    const live = () => !me.stopped && onLink(me.ticket);
    const reload = (why: string) => setLaunch({ state: 'failed', ticket: me.ticket, message: `${why} Reload the page to try again.` });
    void (async () => {
      setLaunch({ state: 'opening', ticket: me.ticket });
      const deadline = Date.now() + READY_WAIT_MS;
      let announced = false;
      let ready: RemoteInfo | null = null;
      for (;;) {
        const r = await bounded(remoteApi.info(me.ctrl.signal).then((i) => ({ i }), (e: unknown) => ({ e })), deadline);
        if (!live()) return;
        if (r === TIMED_OUT) { me.ctrl.abort(); reload("Remote access couldn't be reached."); return; }
        if ('e' in r) {
          // 401: the sign-in ended; the browser signs in again and comes back to this address.
          if (r.e instanceof ApiError && r.e.status === 401) return;
        } else {
          // The page shows this answer too (it may have failed to load before).
          await qc.cancelQueries({ queryKey: ['remote-access-info'] });
          if (!live()) return;
          qc.setQueryData(['remote-access-info'], r.i);
          if (!r.i.available || !r.i.allowed) { setLaunch(null); return; }
          if (!r.i.settling) { ready = r.i; break; }
        }
        if (Date.now() + READY_RETRY_MS >= deadline) {
          reload('e' in r ? "Remote access couldn't be reached." : 'Remote access is still not ready.');
          return;
        }
        if (!announced) { announced = true; setLaunch({ state: 'waiting', ticket: me.ticket }); }
        await new Promise((go) => { me.timer = window.setTimeout(go, READY_RETRY_MS); });
        if (!live()) return;
      }
      setLaunch({ state: 'opening', ticket: me.ticket });
      sent.current.add(me.ticket);
      try {
        const s = await remoteApi.redeemLaunch({
          ticket: me.ticket, ...launchScreenSize(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        // Nobody waits for it any more (Cancel, another link, another page): end it.
        if (!live()) { remoteApi.end(s.sessionId).catch(() => { }); return; }
        dropLink(me.ticket);
        setLaunch(null);
        addSession({
          sessionId: s.sessionId, token: s.token, protocol: s.protocol,
          title: sessionTitle(s, s.port) || `${s.address}:${s.port}`,
          clipboard: ready.clipboard,
          steps: handoffSteps(),
          dwell: pickDwell(), target: { address: s.name || s.address || '', port: s.port }, serverCredentials: true, signIn: s.signIn, fixedScreen: s.fixedScreen,
        });
      } catch (err) {
        // 401: refused before the link was looked at; after the sign-in the page loads it again.
        if (err instanceof ApiError && err.status === 401) { sent.current.delete(me.ticket); return; }
        if (!live()) return;
        dropLink(me.ticket);
        // Settling that started just as the link was sent: the link is used up by now.
        const settling = err instanceof ApiError && err.code === 'TARGETS_SETTLING';
        setLaunch({
          state: 'failed', ticket: me.ticket, keep: true,
          message: settling ? `Remote Access was getting ready, so the link couldn't be used. ${START_AGAIN}`
            : err instanceof ApiError && err.code && LINK_SAYS_AGAIN.has(err.code) ? err.message
              : `${sentence(apiText(err, "The connection couldn't be opened."))} ${START_AGAIN}`,
        });
      }
    })();
    // Runs on the link only: the rest of what it reads is stable (refs, setters, the query client).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchTicket]);

  const setStep = useCallback((key: StepKey, state: StepState, detail?: string) => setSteps((p) => withStep(p, key, state, detail)), []);

  // Each connection attempt has a number: a newer attempt, Cancel or leaving the page ends the
  // waiting of an older one.
  const attempt = useRef(0);
  useEffect(() => () => { attempt.current += 1; }, []);
  const [waiting, setWaiting] = useState(false);
  // A check-only run (after a resource was added): it stops after the path step.
  const [checkOnlyRun, setCheckOnlyRun] = useState(false);

  // "Add As Resource": the failed check found nothing in NetBird for the target. It is bound to the
  // target that was checked (key) and shows only while the form still holds that target, and only
  // when the user may edit a network that Remote Access uses.
  const [addOffer, setAddOffer] = useState<{ key: string; address: string } | null>(null);
  const [adding, setAdding] = useState<{ address: string; key: string } | null>(null);
  const addNets = useQuery({
    queryKey: ['remote-add-networks'], queryFn: () => remoteApi.addNetworks(), enabled: !!addOffer,
    staleTime: 0, refetchOnWindowFocus: false, retry: false,
  });
  const nets = addNets.data?.networks || [];

  const reset = () => {
    attempt.current += 1;
    setWaiting(false);
    setPhase('form'); setSteps(freshSteps()); setFailure(null);
    setAddOffer(null); setCheckOnlyRun(false);
    setSshPass(''); setSshKey(''); setSshPassphrase('');
  };

  const fail = (key: StepKey, f: Failure) => {
    setStep(key, 'fail', f.message);
    setFailure(f);
  };

  const portNum = parseInt(port, 10);
  // The target form is locked while a check is under way; after a failure it is free again. It
  // also stays locked while the paced list is still catching up with a result.
  const locked = (phase === 'checking' && (!failure || !caughtUp)) || phase === 'ssh-creds' || phase === 'opening';

  // Paste, blur and submit clean the address; typing ":" moves on to the port field.
  const portRef = useRef<HTMLInputElement>(null);
  // Try Again runs the same connection again: the form as it is now (the target the user typed,
  // or changed after the failure).
  const formRef = useRef<HTMLFormElement>(null);
  // The cleaned target of the current attempt (state updates land only after this handler).
  const targetRef = useRef<{ address: string; port: number }>({ address: '', port: 0 });
  const applyAddress = (raw: string) => {
    const c = cleanAddressInput(raw);
    setAddress(c.address);
    if (c.port) { setPort(c.port); setPortTouched(true); }
    return c;
  };

  // The target the form holds now (what a check would be for).
  const currentKey = () => targetKey(cleanAddressInput(address).address, portNum);
  const offerShown = !!addOffer && addOffer.key === currentKey() && nets.length > 0;
  // With the button on screen, the refused step says the user can add it (the server's text asks
  // an administrator to).
  const isIpTarget = /^[0-9.]+$/.test(targetRef.current.address);
  const listed = offerShown
    ? shown.map((st) => (st.key === 'access' && st.state === 'fail'
      ? { ...st, detail: `NetBird has no resource for this ${isIpTarget ? 'address' : 'host name'}. You can add it now.` }
      : st))
    : shown;

  const flowSubtitle = runProtocol.current === 'web' ? WEB_TITLE : `${targetRef.current.address}:${targetRef.current.port}`;

  const start = (e: FormEvent) => {
    e.preventDefault();
    void runCheck(false);
  };
  const openBookmark = (b: ServerBookmark) => {
    flushSync(() => { setProtocol(b.protocol); setAddress(b.address); setPort(String(b.port)); setPortTouched(b.port !== DEFAULT_PORT[b.protocol]); });
    formRef.current?.requestSubmit();
  };
  // After a resource was added for the target: the same checks again, stopping after the path step.
  // It never opens a session; Connect does that, with every check again.
  const recheck = (key: string) => {
    if (key === currentKey() && key === targetKey(targetRef.current.address, targetRef.current.port)) void runCheck(true);
  };

  const runCheck = async (checkOnly: boolean) => {
    let target = '';
    let targetPort = 0;
    if (protocol === 'web') {
      checkOnly = false;
    } else if (checkOnly) {
      ({ address: target, port: targetPort } = targetRef.current);
    } else {
      const typed = applyAddress(address);
      target = typed.address;
      targetPort = typed.port ? Number(typed.port) : portNum;
      // The same rule as the Connect button, also for Try Again (which submits the form as it is).
      if (!target || !validPort(targetPort)) { portRef.current?.focus(); return; }
    }
    // SSH secrets are typed again for every attempt: even the same name may lead to another server
    // now (DNS), and they must never go to a server they were not typed for. The user name stays.
    setSshPass(''); setSshKey(''); setSshPassphrase('');
    targetRef.current = { address: target, port: targetPort };
    runProtocol.current = protocol;
    const checkBody = protocol === 'web' ? { protocol } : { protocol, address: target, port: targetPort };
    setFailure(null);
    setAddOffer(null);
    setCheckOnlyRun(checkOnly);
    void health.refetch();
    setSteps(freshSteps(protocol));
    setDwell(pickDwell());
    try { sessionStorage.setItem(PACE_KEY, '1'); } catch { /* private mode: every connection is paced as the first */ }
    setPhase('checking');
    setStep('ready', 'running');
    const mine = ++attempt.current;
    const deadline = Date.now() + READY_WAIT_MS;
    try {
      // Remote access itself first: while it is getting ready (a recent change, a restart), the
      // check is asked again every few seconds instead of failing.
      const first = await bounded(remoteApi.check(checkBody), Date.now() + 20_000);
      if (attempt.current !== mine) return;
      if (first === TIMED_OUT) { fail('ready', { message: 'The connection check took too long. Try again.' }); return; }
      let r = first;
      let announced = false;
      for (;;) {
        if (attempt.current !== mine) return;
        const env = r.steps.find((s) => s.key === 'ready');
        if (!env) break;
        // The next check only if it still starts before the deadline.
        if (!env.retry || Date.now() + READY_RETRY_MS >= deadline) {
          setWaiting(false);
          fail('ready', { message: env.retry ? NOT_READY : env.message || "Remote Access isn't ready. Try again in a moment." });
          return;
        }
        if (!announced) {
          announced = true;
          setWaiting(true);
          setStep('ready', 'running', 'Getting ready. This usually takes about a minute.');
        }
        await new Promise((done) => window.setTimeout(done, READY_RETRY_MS));
        if (attempt.current !== mine) return;
        if (Date.now() >= deadline) { setWaiting(false); fail('ready', { message: NOT_READY }); return; }
        const next = await bounded(remoteApi.check(checkBody), deadline);
        if (attempt.current !== mine) return;
        if (next === TIMED_OUT) { setWaiting(false); fail('ready', { message: NOT_READY }); return; }
        r = next;
      }
      setWaiting(false);
      setStep('ready', 'pass');
      const access = r.steps.find((s) => s.key === 'access');
      const path = r.steps.find((s) => s.key === 'path');
      // A name the portal looked up shows where it leads: "name -> ip".
      const t = r.target;
      const where = t?.name && t.gateway === 'ip' && t.address && t.address !== t.name ? `${t.name} → ${t.address}` : (t?.name || target);
      checked.current = { label: protocol === 'web' ? WEB_TITLE : t?.resource ? `${t.resource.name} (${where}:${targetPort})` : `${where}:${targetPort}` };
      if (!access || access.status === 'fail') {
        // The denied resource goes along, so the request page opens with it chosen.
        const requestLink = access?.requestable
          ? requestAccessLink(t?.resource ? {
            type: 'resource', id: t.resource.id, name: t.resource.name,
            networkId: t.network?.id, resourceType: t.resource.type || undefined,
          } : null)
          : undefined;
        // Nothing in NetBird covers the target: offer to add it, for this target only.
        if (access?.addable && access.suggest?.address) setAddOffer({ key: targetKey(target, targetPort), address: access.suggest.address });
        fail('access', { message: access?.message || "Your access couldn't be checked. Try again.", requestLink });
        return;
      }
      setStep('access', 'pass', access.detail);
      checked.current.access = access.detail;
      if (!path || path.status === 'fail') { fail('path', { message: path?.message || "Remote Access couldn't check the way to this resource. Try again.", troubleshoot: path?.troubleshoot }); return; }
      setStep('path', 'pass', path.detail);
      checked.current.path = path.detail;
      if (checkOnly) { setPhase('checked'); return; }
      if (protocol === 'ssh') {
        const key = targetKey(target, targetPort);
        const name = r.signIn?.username || '';
        const last = sshPrefill.current;
        setSshUser((typed) => (typed === last.name || (name && last.key !== key) ? name : typed));
        sshPrefill.current = { key, name };
        setPhase('ssh-creds');
        return;
      }
      await openSession();
    } catch (err) {
      if (attempt.current !== mine) return;
      setWaiting(false);
      fail('ready', { message: apiText(err, "Your access couldn't be checked. Try again.") });
    }
  };

  // The session request opens the route too: the server joins its gateway's targets if it isn't
  // there yet, and the server waits until the route has reached the gateway (about 2 seconds).
  const openSession = async (creds?: Record<string, string>) => {
    setPhase('opening');
    setStep('route', 'running');
    const c = checked.current;
    const handoff = handoffSteps({ access: c.access, path: c.path }, protocol);
    const web = protocol === 'web';
    try {
      const s = await remoteApi.createSession(web
        ? { protocol, ...sessionScreenSize('web'), timezone: timezone(), theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light' }
        : {
          protocol, address: targetRef.current.address, port: targetRef.current.port,
          // The session view uses the whole window (the bar floats over it).
          ...sessionScreenSize(protocol),
          timezone: timezone(),
          ...(creds || {}),
        });
      sessions.add({
        sessionId: s.sessionId, token: s.token, attachment: s.attachment, protocol,
        title: web ? WEB_TITLE : sessionTitle(s, targetRef.current.port) || c.label || `${targetRef.current.address}:${targetRef.current.port}`,
        clipboard: !!info.data?.clipboard, steps: handoff, dwell,
        target: { ...targetRef.current }, signIn: creds ? { username: creds.username } : s.signIn, fixedScreen: s.fixedScreen,
      });
      reset();
    } catch (err) {
      const code = err instanceof ApiError ? err.code || '' : '';
      if (web && code) {
        const key: StepKey = WEB_READY_CODES.has(code) ? 'ready' : 'route';
        if (key !== 'route') setStep('route', 'pending');
        fail(key, { message: apiText(err, WEB_FALLBACK[code] || "The browser couldn't be started. Try again.") });
        setPhase('checking');
        return;
      }
      // Settling (or NetBird gone) after the checks passed is the environment, not the route: Try
      // Again checks everything again and waits for it.
      if (err instanceof ApiError && (err.code === 'TARGETS_SETTLING' || err.code === 'SNAPSHOT_FAILED')) {
        setStep('route', 'pending');
        fail('ready', { message: apiText(err, "Remote Access isn't ready. Try again in a minute.") });
      } else {
        fail('route', { message: apiText(err, web ? "The browser couldn't be started. Try again." : "The session couldn't be opened. Try again.") });
      }
      setPhase('checking');
    }
  };

  const launchAlert = launch && (launch.state === 'failed'
    ? { tone: 'error' as const, title: 'Connection Failed', text: launch.message, action: <NbControls><Button variant="secondary" size="xs" className="shrink-0" onClick={() => setLaunch(null)}>Dismiss</Button></NbControls> }
    : launch.state === 'waiting'
      ? { tone: 'busy' as const, title: 'Getting Ready', text: 'Your connection will open in about a minute.', action: <NbControls><Button variant="secondary" size="xs" className="shrink-0" onClick={cancelLaunch}>Cancel</Button></NbControls> }
      : { tone: 'busy' as const, title: 'Connecting', text: 'This takes a few seconds.', action: null });
  const launchBanner = launchAlert && (
    <div role={launchAlert.tone === 'error' ? 'alert' : 'status'} className={cn('mb-4 flex items-center gap-3 rounded-xl border px-4 py-3',
      launchAlert.tone === 'error' ? 'border-red-500/40 bg-red-500/5' : 'border-netbird/40 bg-netbird/5')}>
      {launchAlert.tone === 'error'
        ? <XCircle size={20} className="shrink-0 text-red-500" />
        : <Loader2 size={20} className="shrink-0 animate-spin text-netbird" />}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-nb-gray-900 dark:text-nb-gray-50">{launchAlert.title}</p>
        <p className="mt-0.5 text-[0.8rem] leading-snug text-nb-gray-600 dark:text-nb-gray-400">{launchAlert.text}</p>
      </div>
      {launchAlert.action}
    </div>
  );

  if (info.isLoading) return <div className="flex w-full max-w-[460px] flex-col">{launchBanner}<FlowLoading /></div>;
  const ra = info.data;
  if (!ra || !ra.available || !ra.allowed) {
    const why = !ra ? 'Remote access information could not be loaded.'
      : ra.ssoRequired ? 'Browser remote access needs SSO sign-in, which is not configured.'
        : !ra.available ? 'Browser remote access is turned off.'
          : "You don't have permission to use browser remote access. Ask an administrator.";
    return (
      <div className="flex w-full max-w-[460px] flex-col">
        {launchBanner}
        <FlowCard>
          <Hero protocol="rdp" description={why} />
        </FlowCard>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-[460px] flex-col">
      {launchBanner}

      {sessions.count > 0 && (
        <div className={cn(FLOW_NOTICE, 'flex flex-wrap items-center gap-x-3.5 gap-y-3 p-3.5 sm:pr-4')}>
          <FlowTile icon={<MonitorPlay size={19} />} />
          <p className="min-w-0 flex-1 basis-32 text-[0.95rem] font-bold text-nb-gray-900 dark:text-nb-gray-50">
            {sessions.count} {sessions.count === 1 ? 'Session' : 'Sessions'} Open
          </p>
          <NbControls>
            <Button size="xs" variant="primary" className="ml-auto shrink-0" onClick={sessions.show}>
              Return To Sessions <ArrowRight size={14} />
            </Button>
          </NbControls>
        </div>
      )}

      {ra.browser && <OpenBrowsers clipboard={ra.clipboard} />}

      <FlowCard>
        {/* The big heading steps aside while a connection is checked, so the steps fit on screen. */}
        {phase === 'form' && (!launch || launch.state === 'failed')
          ? <Hero protocol={protocol} description={HERO_TEXT[protocol]} />
          : <h1 className="sr-only">Remote Access</h1>}

        {phase === 'form' && bookmarks.length > 0 && (
          <section aria-label="Bookmarks" className="mb-2">
            <h2 className={SECTION_LABEL}>Bookmarks</h2>
            <div className="flex flex-wrap gap-2">
              {bookmarks.map((b) => {
                const Icon = PROTOCOL_ICON[b.protocol];
                return (
                  <button key={b.address} type="button" onClick={() => openBookmark(b)} title={`${PROTOCOL_LABEL[b.protocol]} - ${b.address}:${b.port}`}
                    className="flex h-9 max-w-full cursor-pointer items-center gap-2 rounded-lg border border-nb-gray-200 bg-white px-3 text-sm font-semibold text-nb-gray-900 transition-colors hover:border-netbird hover:bg-netbird-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-netbird-700 dark:border-nb-gray-800 dark:bg-nb-gray-920 dark:text-nb-gray-50 dark:hover:border-netbird dark:hover:bg-nb-gray-900 dark:focus-visible:outline-netbird-400">
                    <Icon size={15} className="shrink-0 text-netbird-600 dark:text-netbird" /><span className="truncate">{b.name}</span>
                  </button>
                );
              })}
            </div>
            <h2 className={cn(SECTION_LABEL, 'mt-5 mb-0')}>Other Server</h2>
          </section>
        )}

        <form ref={formRef} onSubmit={start} className="flex flex-col">
          <fieldset disabled={locked} className={cn(
            'mb-4 grid gap-1 rounded-xl bg-netbird-50 p-1 ring-1 ring-netbird-100 ring-inset dark:bg-nb-gray-920 dark:ring-nb-gray-900',
            browserOn ? 'grid-cols-3' : 'grid-cols-2',
          )}>
            <legend className="sr-only">Protocol</legend>
            {(browserOn ? ['rdp', 'ssh', 'web'] as const : ['rdp', 'ssh'] as const).map((p) => {
              const Icon = PROTOCOL_ICON[p];
              const on = protocol === p;
              return (
                <label key={p} className={cn(
                  'flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors',
                  on
                    ? 'bg-white text-nb-gray-900 shadow-[0_1px_3px_rgba(229,83,17,0.22)] ring-1 ring-netbird-600 dark:bg-nb-gray-800 dark:text-white dark:ring-netbird-400'
                    : 'text-nb-gray-600 hover:bg-white/60 hover:text-nb-gray-900 dark:text-nb-gray-400 dark:hover:bg-nb-gray-900',
                  on && 'forced-colors:forced-color-adjust-none forced-colors:bg-[Highlight]! forced-colors:text-[HighlightText]!',
                  'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-netbird-700 dark:has-focus-visible:outline-netbird-400 forced-colors:has-focus-visible:outline-[CanvasText]!',
                  'has-disabled:cursor-not-allowed has-disabled:opacity-60',
                )}>
                  <input type="radio" name="protocol" value={p} className="sr-only"
                    checked={on} onChange={() => { setProtocol(p); setAddOffer(null); }} />
                  <Icon size={16} className={on ? 'text-netbird-600 dark:text-netbird forced-colors:text-current!' : undefined} />
                  {PROTOCOL_LABEL[p]}
                </label>
              );
            })}
          </fieldset>

          {protocol !== 'web' && <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <FlowField label="Server Address">
              <Input
                value={address}
                onChange={(e) => { setAddress(e.target.value); setAddOffer(null); }}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text');
                  if (!text) return;
                  e.preventDefault();
                  const el = e.currentTarget;
                  const merged = el.value.slice(0, el.selectionStart ?? el.value.length) + text + el.value.slice(el.selectionEnd ?? el.value.length);
                  applyAddress(merged);
                  setAddOffer(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === ':' && !address.startsWith('[')) { e.preventDefault(); setPortTouched(true); portRef.current?.focus(); portRef.current?.select(); }
                }}
                onBlur={() => applyAddress(address)}
                placeholder="10.0.0.5 or server.example.com"
                autoCapitalize="off" autoCorrect="off" spellCheck={false}
                autoComplete="off"
                className={FLOW_INPUT} maxWidthClass={FLOW_INPUT_BOX}
                required disabled={locked}
              />
            </FlowField>
            <FlowField label="Port">
              <Input ref={portRef} value={port} onChange={(e) => { setPort(e.target.value.replace(/[^0-9]/g, '')); setPortTouched(true); setAddOffer(null); }}
                inputMode="numeric" autoComplete="off" className={cn(FLOW_INPUT, 'aria-invalid:border-red-500! aria-invalid:ring-red-500/30')} maxWidthClass={FLOW_INPUT_BOX} required disabled={locked}
                aria-invalid={(port !== '' && !validPort(portNum)) || undefined} title="A port from 1 to 65535" />
            </FlowField>
          </div>}

          {phase === 'form' && <>
            <NbControls>
              <Button type="submit" variant="primary" size="sm" className={cn('h-12! w-full rounded-lg! text-base font-semibold', protocol === 'web' ? 'mt-1' : 'mt-5')}
                disabled={locked || (protocol !== 'web' && (!address.trim() || !validPort(portNum)))}>
                <ProtocolGlyph protocol={protocol} size={18} /> {protocol === 'web' ? 'Open Browser' : 'Connect'}
              </Button>
            </NbControls>
            <p className="mt-3 text-center text-[0.78rem] text-nb-gray-500 dark:text-nb-gray-400">
              {protocol === 'web' && ra.browser
                ? `After you disconnect, your browser keeps running for ${ra.browser.keepAliveMin} minutes.`
                : `Sessions close after ${ra.idleTimeoutMin} idle minutes and after ${ra.maxDurationHours} hours.`}
            </p>
          </>}
        </form>

        {phase !== 'form' && (
          <div className="mt-5 border-t border-nb-gray-100 dark:border-nb-gray-900 pt-5">
            {phase === 'ssh-creds' && caughtUp ? <StepSummary steps={shown} /> : <>
              {/* The big heading is away while the steps run: say what is happening. */}
              {failure && caughtUp
                ? <FlowHeader icon={<XIcon size={20} />} tone="danger" title={checkOnlyRun ? 'Not Ready Yet' : "Couldn't Connect"} subtitle={flowSubtitle} />
                : phase === 'checked' && caughtUp
                  ? <FlowHeader icon={<CheckCircle2 size={20} />} title="Ready To Connect" subtitle={flowSubtitle} />
                  : <FlowHeader icon={<ProtocolGlyph protocol={runProtocol.current} size={19} />} title={checkOnlyRun ? 'Checking Again' : 'Connecting'} subtitle={flowSubtitle} />}
              <StepList steps={listed} action={failure && caughtUp && offerShown ? {
                key: 'access', label: 'Add As Resource', icon: <Plus size={14} />,
                onClick: () => setAdding({ address: addOffer!.address, key: addOffer!.key }),
              } : undefined} />
            </>}
            {failure && caughtUp && <FailureBox failure={failure} onRetry={() => formRef.current?.requestSubmit()} />}
            {phase === 'checked' && caughtUp && !failure && (
              <div className={cn(NB_SCOPE, 'mt-5 flex flex-col gap-1')}>
                <Button variant="primary" size="sm" className={FLOW_BUTTON} onClick={() => formRef.current?.requestSubmit()}>
                  <ProtocolGlyph protocol={protocol} size={17} /> Connect
                </Button>
                <Button variant="default-outline" size="sm" className={FLOW_QUIET} onClick={reset}>Cancel</Button>
              </div>
            )}
            {waiting && !failure && <NbControls><Button variant="default-outline" size="sm" className={cn(FLOW_QUIET, 'mt-4')} onClick={reset}>Cancel</Button></NbControls>}
          </div>
        )}

        {phase === 'ssh-creds' && caughtUp && (
          <form
            className="mt-5 flex flex-col gap-3 border-t border-nb-gray-100 dark:border-nb-gray-900 pt-5"
            onSubmit={(e) => { e.preventDefault(); void openSession({ username: sshUser.trim(), password: sshPass, privateKey: sshKey, passphrase: sshPassphrase }); }}
          >
            <div>
              <FlowHeader icon={<Lock size={19} />} title="Sign In To The Server" />
              <p className="-mt-1 text-[0.82rem] text-nb-gray-500 dark:text-nb-gray-400">Your password or key goes to the server only and is never stored.</p>
            </div>
            <FlowField label="User Name"><Input value={sshUser} onChange={(e) => setSshUser(e.target.value)} autoComplete="username" className={FLOW_INPUT} maxWidthClass={FLOW_INPUT_BOX} autoFocus={!sshUser} required /></FlowField>
            <FlowField label="Password" hint="Leave empty to use a private key, or to type the password in the terminal.">
              <Input type="password" showPasswordToggle value={sshPass} onChange={(e) => setSshPass(e.target.value)} autoFocus={!!sshUser} autoComplete="current-password" className={FLOW_INPUT} maxWidthClass={FLOW_INPUT_BOX} />
            </FlowField>
            <FlowField label="Private Key (Optional)"><Textarea value={sshKey} onChange={(e) => setSshKey(e.target.value)} placeholder="-----BEGIN OPENSSH PRIVATE KEY-----" rows={3} className={FLOW_TEXTAREA} /></FlowField>
            {sshKey.trim() && <FlowField label="Key Passphrase (Optional)"><Input type="password" showPasswordToggle value={sshPassphrase} onChange={(e) => setSshPassphrase(e.target.value)} autoComplete="off" className={FLOW_INPUT} maxWidthClass={FLOW_INPUT_BOX} /></FlowField>}
            <div className={cn(NB_SCOPE, 'mt-1 flex flex-col gap-1')}>
              <Button type="submit" variant="primary" size="sm" className={FLOW_BUTTON}><Terminal size={17} /> Connect</Button>
              <Button variant="default-outline" size="sm" className={FLOW_QUIET} onClick={reset}>Cancel</Button>
            </div>
          </form>
        )}

        {!healthHidden && <ServiceStatus health={healthShown} loading={health.isFetching} onRefresh={() => { void health.refetch(); }} />}
      </FlowCard>

      {adding && (
        <AddResourceModal
          networks={nets}
          address={adding.address}
          onCreated={() => { const key = adding.key; setAddOffer(null); recheck(key); }}
          // Saved or not is unclear: no new offer for this target until a new check.
          onUncertain={() => setAddOffer(null)}
          onClose={() => setAdding(null)}
        />
      )}
    </div>
  );
}

const openedAgo = (iso: string, now: number) => {
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (!Number.isFinite(min) || min < 0) return '';
  if (min < 1) return 'Just Now';
  if (min < 60) return `${min} Minute${min === 1 ? '' : 's'} Ago`;
  const h = Math.floor(min / 60);
  return `${h} Hour${h === 1 ? '' : 's'} Ago`;
};

function OpenBrowsers({ clipboard }: { clipboard: boolean }) {
  const sessions = useRemoteSessions();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: WEB_SESSIONS_KEY, queryFn: () => remoteApi.webSessions(), retry: false,
  });
  const idKey = sessions.ids.join(' ');
  const seenIds = useRef(idKey);
  useEffect(() => {
    if (seenIds.current === idKey) return;
    seenIds.current = idKey;
    void qc.invalidateQueries({ queryKey: WEB_SESSIONS_KEY });
  }, [idKey, qc]);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState('');
  const [closingId, setClosingId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const shown = (list.data?.sessions || []).filter((s) => {
    if (sessions.ids.includes(s.sessionId)) return false;
    if (s.state === 'active' || s.state === 'ending') return true;
    if (s.state !== 'detached') return false;
    const left = minutesLeft(s.expiresAt, now);
    return left === null || left > 0;
  });
  const hasRows = shown.length > 0;
  useEffect(() => {
    if (!hasRows) return;
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, [hasRows]);
  if (!hasRows) return null;

  const setError = (id: string, message: string) => setErrors((m) => ({ ...m, [id]: message }));
  const refresh = () => qc.invalidateQueries({ queryKey: WEB_SESSIONS_KEY });
  const resume = async (id: string) => {
    setBusy(id); setError(id, '');
    try {
      const s = await remoteApi.resumeWeb(id, { ...sessionScreenSize('web'), timezone: timezone() });
      sessions.add({
        sessionId: s.sessionId, token: s.token, attachment: s.attachment, protocol: 'web', title: WEB_TITLE, clipboard,
        steps: handoffSteps({}, 'web'), dwell: pickDwell(), target: { address: '', port: 0 },
      });
    } catch (err) {
      setError(id, isWebEnded(err) ? WEB_ENDED_TEXT : apiText(err, "Your browser couldn't be resumed. Try again."));
      void refresh();
    } finally {
      setBusy('');
    }
  };
  const close = async (id: string) => {
    setBusy(id); setClosingId(id); setError(id, '');
    try {
      await remoteApi.end(id);
    } catch (err) {
      if (!isWebEnded(err)) setError(id, apiText(err, "The browser couldn't be closed. Try again."));
    } finally {
      await refresh();
      setBusy('');
      setClosingId('');
    }
  };

  return (
    <div className={FLOW_NOTICE}>
      {shown.map((s, i) => {
        const left = minutesLeft(s.expiresAt, now);
        const ago = openedAgo(s.createdAt, now);
        const ending = s.state === 'ending';
        return (
          <div key={s.sessionId} className={cn('p-3.5 sm:pr-4', i > 0 && 'border-t border-nb-gray-100 dark:border-nb-gray-900')}>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
              <FlowTile icon={<Globe size={19} />} />
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-[0.95rem] font-bold text-nb-gray-900 dark:text-nb-gray-50">
                  {shown.length > 1 && ago ? `Browser Opened ${ago}` : 'Your Browser Is Still Open'}
                </p>
                <p className="text-[0.8rem] leading-snug text-nb-gray-500 dark:text-nb-gray-400">
                  {ending ? 'Closing…' : s.state === 'active' ? 'Open in another window.' : `Disconnected. ${left === null ? 'It keeps running for a while.' : `${closesIn(left)}.`}`}
                </p>
              </div>
              {ending ? <Loader2 size={16} className="ml-auto shrink-0 animate-spin text-netbird" aria-hidden /> : <div className={cn(NB_SCOPE, 'ml-auto flex shrink-0 items-center gap-1.5')}>
                <Button size="xs" variant="primary" disabled={!!busy} onClick={() => { void resume(s.sessionId); }}>
                  {busy === s.sessionId ? <Loader2 size={14} className="animate-spin" /> : null}
                  {s.state === 'active' ? 'Open Here' : 'Resume'}
                </Button>
                <Button size="xs" variant="default-outline" disabled={!!busy} onClick={() => { void close(s.sessionId); }}
                  title="Close Browser" aria-label={closingId === s.sessionId ? 'Closing The Browser' : 'Close Browser'}
                  className="w-8 px-0! hover:text-red-600! dark:hover:text-red-400!">
                  {closingId === s.sessionId ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                </Button>
              </div>}
            </div>
            {errors[s.sessionId] && <p role="alert" className="mt-2 text-[0.8rem] text-red-600 dark:text-red-400">{errors[s.sessionId]}</p>}
          </div>
        );
      })}
    </div>
  );
}

function ProtocolGlyph({ protocol, size }: { protocol: RemoteProtocol; size: number }) {
  const Icon = PROTOCOL_ICON[protocol];
  return <Icon size={size} />;
}

function Hero({ protocol, description }: { protocol: RemoteProtocol; description: ReactNode }) {
  const Icon = PROTOCOL_ICON[protocol];
  return (
    <div className="mb-6 flex flex-col items-center text-center last:mb-0">
      <FlowTile icon={<Icon size={28} />} large />
      <h1 className="mt-4 text-[1.75rem] font-bold tracking-tight text-nb-gray-900 dark:text-nb-gray-50">Remote Access</h1>
      <p className="mt-2 max-w-sm text-[0.92rem] leading-relaxed text-nb-gray-500 dark:text-nb-gray-400">{description}</p>
    </div>
  );
}
