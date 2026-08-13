import fs from 'node:fs';

const cdpPort = 9224;
const appUrl = 'http://127.0.0.1:5175/';
const pages = await fetch(`http://127.0.0.1:${cdpPort}/json`).then((response) => response.json());
const page = pages.find((candidate) => candidate.type === 'page');
if (!page) throw new Error('No Chrome page target found.');

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let sequence = 0;
const pending = new Map();
const browserErrors = [];
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const handler = pending.get(message.id);
    if (!handler) return;
    pending.delete(message.id);
    if (message.error) handler.reject(new Error(message.error.message));
    else handler.resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') {
    browserErrors.push(message.params.exceptionDetails.text);
  }
  if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
    browserErrors.push(message.params.entry.text);
  }
});

function call(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function wait(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

await call('Runtime.enable');
await call('Page.enable');
await call('Log.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await call('Page.navigate', { url: appUrl });
await wait(900);

const seeded = await evaluate(`(() => {
  localStorage.clear();
  const state = {
    version: 1, sessionId: 'eco-realtime-cdp', language: 'zh', consent: true,
    phase: 'game', round: 1, maxRounds: 8, rngState: 12345,
    metrics: { stability: 76, budget: 120, emissions: 62, resilience: 54, satisfaction: 72 },
    infrastructure: { solarCapacity: 22, windCapacity: 26, storageCapacity: 18, storageCharge: 15, gridRedundancy: .56, drainage: .46, efficiency: .12, preparedness: .48, fieldVerification: .72, localKnowledge: .76, cleanHeat: .42, renewableShare: .38 },
    currentEventId: 'flood', currentEventStartedAt: Date.now(), history: [], failures: 0,
    preTestAnswers: [1, 1, 0], preTestScore: 3, postTestAnswers: [], postTestScore: 0
  };
  localStorage.setItem('ecoresist-taiyuan-save-v1', JSON.stringify(state));
  location.reload();
  return true;
})()`);
if (!seeded) throw new Error('Could not seed game state.');
await wait(1500);

const initial = await evaluate(`(() => ({
  title: document.title,
  hasContent: document.body.innerText.trim().length > 100,
  hasOverlay: Boolean(document.querySelector('.vite-error-overlay')),
  canvas: Boolean(document.querySelector('#city-map canvas')),
  districtRows: document.querySelectorAll('.district-live-row').length,
  clock: document.querySelector('[data-role="clock-value"]')?.textContent,
  incident: document.querySelector('.live-incident-card b')?.textContent,
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
}))()`);

await evaluate(`document.querySelector('[data-action="zoom-in"]')?.click()`);
await wait(350);
const zoomLabel = await evaluate(`document.querySelector('[data-role="zoom-label"]')?.textContent`);

const canvasBox = await evaluate(`(() => { const r = document.querySelector('#city-map canvas').getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()`);
const clickX = canvasBox.x + canvasBox.width * 0.74;
const clickY = canvasBox.y + canvasBox.height * 0.54;
await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: clickX, y: clickY, button: 'left', clickCount: 1 });
await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: clickX, y: clickY, button: 'left', clickCount: 1 });
await wait(600);

const focusedBefore = await evaluate(`(() => ({
  district: document.querySelector('.district-command-heading h1')?.textContent,
  actions: document.querySelectorAll('.action-card').length,
  power: document.querySelector('[data-field="power"]')?.textContent,
  risk: document.querySelector('[data-field="risk"]')?.textContent,
  clock: document.querySelector('[data-role="clock-value"]')?.textContent
  ,zoom: document.querySelector('[data-role="zoom-label"]')?.textContent
}))()`);
await wait(1300);
const focusedAfter = await evaluate(`(() => ({
  power: document.querySelector('[data-field="power"]')?.textContent,
  risk: document.querySelector('[data-field="risk"]')?.textContent,
  clock: document.querySelector('[data-role="clock-value"]')?.textContent
}))()`);

await evaluate(`document.querySelector('.action-card:not(:disabled)')?.click()`);
await evaluate(`document.querySelector('[data-action="confirm-action"]')?.click()`);
await wait(900);
const resolved = await evaluate(`(() => ({
  settlement: Boolean(document.querySelector('.settlement-modal')),
  sidePanel: Boolean(document.querySelector('.live-settlement-backdrop')),
  canvasVisible: document.querySelector('#city-map canvas')?.getBoundingClientRect().width > 0,
  next: document.querySelector('[data-action="settlement-next"]')?.textContent.trim()
}))()`);

const capture = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, fromSurface: true });
fs.writeFileSync('docs/qa/realtime-sandbox.png', Buffer.from(capture.data, 'base64'));

const report = { initial, zoomLabel, focusedBefore, focusedAfter, resolved, browserErrors };
console.log(JSON.stringify(report, null, 2));

if (!initial.hasContent || initial.hasOverlay || !initial.canvas || initial.districtRows !== 6 || initial.overflow) process.exitCode = 1;
if (zoomLabel !== '120%' || focusedBefore.zoom !== '120%' || focusedBefore.district !== '迎泽' || focusedBefore.actions !== 3) process.exitCode = 1;
if (focusedBefore.power === focusedAfter.power && focusedBefore.risk === focusedAfter.risk) process.exitCode = 1;
if (focusedBefore.clock === focusedAfter.clock) process.exitCode = 1;
if (!resolved.settlement || !resolved.sidePanel || !resolved.canvasVisible || browserErrors.length) process.exitCode = 1;

socket.close();
