import { spawn } from 'node:child_process';

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this command through npm.');
const children = ['dev:api', 'dev'].map((script) =>
  spawn(process.execPath, [npmCli, 'run', script], {
    stdio: 'inherit',
  }),
);

let stopping = false;
function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = exitCode;
}

for (const child of children) {
  child.on('exit', (code) => stop(code ?? 0));
  child.on('error', () => stop(1));
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
