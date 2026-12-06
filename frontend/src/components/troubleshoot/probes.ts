import type { HttpsResult, StunResult } from '@/lib/troubleshootView';

export async function httpsProbe(host: string, timeoutMs = 8000): Promise<HttpsResult> {
  const t0 = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    await fetch(`https://${host}/`, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
    return { ok: true, ms: Math.round(performance.now() - t0) };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

export function stunProbe(host: string, port = 3478, timeoutMs = 8000): Promise<StunResult> {
  return new Promise((resolve) => {
    let done = false;
    let gathered = false;
    let pc: RTCPeerConnection | null = null;
    const t0 = performance.now();
    const finish = (r: StunResult) => {
      if (done) return;
      done = true;
      try { pc?.close(); } catch {}
      resolve(r);
    };
    try {
      pc = new RTCPeerConnection({ iceServers: [{ urls: `stun:${host}:${port}` }] });
    } catch {
      finish({ ok: false, gathered: false });
      return;
    }
    pc.createDataChannel('probe');
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      gathered = true;
      const c = e.candidate.candidate || '';
      if (c.includes(' typ srflx')) {
        finish({ ok: true, publicIp: c.split(' ')[4], ms: Math.round(performance.now() - t0), gathered: true });
      }
    };
    setTimeout(() => finish({ ok: false, gathered }), timeoutMs);
    pc.createOffer().then((o) => pc!.setLocalDescription(o)).catch(() => finish({ ok: false, gathered }));
  });
}
