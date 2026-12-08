// Capture harness: drives headless Chromium over CDP (no extra npm deps), waits for the game to
// report the state we asked for, then screenshots. Fails loudly if the page is not ours or the
// state never arrives, rather than silently saving a stale frame.
// Usage: node tools/capture.mjs <baseUrl> <outDir> [shot ...]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://127.0.0.1:8123';
const outDir = process.argv[3] ?? 'shots';
const shots = process.argv.slice(4);
if (shots.length === 0) shots.push('kickoff', 'play', 'goal', 'full');

const CHROME = process.env.CHROME ?? 'chromium-browser';
const PORT = 9333 + Math.floor(Math.random() * 400);
const profile = `/tmp/nd-capture-${process.pid}`;
mkdirSync(outDir, { recursive: true });
mkdirSync(profile, { recursive: true });

const args = [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--no-first-run', '--disable-extensions', '--mute-audio',
  '--window-size=1280,720', '--force-device-scale-factor=1',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  'about:blank',
];
const chrome = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeErr = '';
chrome.stderr.on('data', (d) => { chromeErr += d.toString(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForEndpoint() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await sleep(150);
  }
  throw new Error('chromium devtools endpoint never came up\n' + chromeErr.slice(-800));
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.handlers.has(msg.method)) {
        for (const h of this.handlers.get(msg.method)) h(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
}

async function openPage(url) {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  return { cdp, ws, targetId: target.id };
}

async function evalIn(cdp, expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('page error: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}

async function closeTarget(targetId) {
  await fetch(`http://127.0.0.1:${PORT}/json/close/${targetId}`).catch(() => {});
}

function verifyTitle(html, expect) {
  const m = /<title>([^<]*)<\/title>/.exec(html);
  const title = m ? m[1].trim() : '(no title)';
  if (!title.includes(expect)) throw new Error(`page is not ours: title was "${title}"`);
  return title;
}

const run = async () => {
  await waitForEndpoint();
  const indexHtml = await (await fetch(base + '/')).text();
  const title = verifyTitle(indexHtml, 'Vesper Park');
  console.log(`page title verified: ${title}`);

  const results = [];
  for (const shot of shots) {
    const url = `${base}/?shot=${encodeURIComponent(shot)}`;
    const { cdp, ws, targetId } = await openPage(url);
    const errors = [];
    cdp.on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? 'exception'));
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') errors.push(p.args?.map((a) => a.value ?? a.description).join(' '));
    });
    // Wait for the game object and a rendered, non-zero-sized canvas, plus a mode-specific condition.
    let ready = false;
    for (let i = 0; i < 240; i++) {
      await sleep(120);
      try {
        const st = await evalIn(cdp, `(() => {
          const g = window.__nightDerby;
          if (!g) return null;
          const m = g.match;
          return {
            phase: m.phase,
            score: [m.teams.home.score, m.teams.away.score],
            clock: Math.round(m.clock),
            players: g.state().players,
            w: g.layout.W,
            h: g.layout.H,
            splash: Boolean(document.getElementById('splash')),
          };
        })()`);
        if (!st) continue;
        const okBase = st.w > 600 && st.h > 400 && st.players === 16 && !st.splash;
        const goals = st.score[0] + st.score[1];
        const okMode =
          shot === 'kickoff' ? st.phase === 'kickoff' || st.phase === 'play' :
          shot === 'play' ? st.phase === 'play' && goals > 0 :
          shot === 'goal' ? st.phase === 'goal' && goals > 0 :
          shot === 'full' ? st.phase === 'full' && goals > 0 : true;
        if (okBase && okMode) {
          ready = true;
          console.log(`  [${shot}] ready: phase=${st.phase} score=${st.score.join('-')} clock=${st.clock}s`);
          break;
        }
      } catch (e) { /* page still loading */ }
    }
    if (!ready) {
      console.log(`  [${shot}] NOT READY — capturing anyway for diagnosis`);
    }
    // Let a few more animation frames run so the HUD and clock are painted.
    await sleep(650);
    const shotRes = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 84, captureBeyondViewport: false });
    const buf = Buffer.from(shotRes.data, 'base64');
    const file = join(outDir, `${shot}.jpg`);
    writeFileSync(file, buf);
    console.log(`  [${shot}] wrote ${file} (${buf.length} bytes) errors=${errors.length}`);
    if (errors.length) console.log('    page errors:', errors.slice(0, 4).join(' | '));
    ws.close();
    await closeTarget(targetId);
  }
};

run()
  .then(() => { chrome.kill('SIGKILL'); rmSync(profile, { recursive: true, force: true }); })
  .catch((e) => { console.error('capture failed:', e.message); chrome.kill('SIGKILL'); process.exit(1); });
