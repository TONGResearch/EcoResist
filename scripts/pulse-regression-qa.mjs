import fs from 'node:fs';

const pages = await fetch('http://127.0.0.1:9225/json').then((response) => response.json());
const page = pages.find((candidate) => candidate.type === 'page');
if (!page) throw new Error('No Chrome page target found.');

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let sequence = 0;
const pending = new Map();
const errors = [];
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const handler = pending.get(message.id);
    if (handler) {
      pending.delete(message.id);
      message.error ? handler.reject(new Error(message.error.message)) : handler.resolve(message.result);
    }
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push(message.params.entry.text);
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

await call('Runtime.enable');
await call('Log.enable');
await call('Page.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await call('Page.navigate', { url: 'http://127.0.0.1:5173/' });
await wait(700);
await evaluate(`(() => {
  const state = {
    version: 1, sessionId: 'eco-pulse-regression', language: 'zh', consent: true,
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
await wait(1200);

async function capture(label) {
  const screenshot = await call('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
  fs.writeFileSync(`docs/qa/${label}.png`, Buffer.from(screenshot.data, 'base64'));
  return evaluate(`(() => {
    const canvas = document.querySelector('#city-map canvas');
    const context = canvas?.getContext('2d');
    return {
      canvas: Boolean(canvas),
      width: canvas?.width,
      height: canvas?.height,
      clock: document.querySelector('[data-role="clock-value"]')?.textContent,
      overlay: Boolean(document.querySelector('.vite-error-overlay')),
      bodyText: document.body.innerText.length
    };
  })()`);
}

const start = await capture('pulse-fix-start');
await wait(70_000);
const after70Seconds = await capture('pulse-fix-after-70s');
const report = { start, after70Seconds, errors };
console.log(JSON.stringify(report, null, 2));

if (!start.canvas || !after70Seconds.canvas || after70Seconds.overlay || after70Seconds.bodyText < 100 || errors.length) process.exitCode = 1;
socket.close();
