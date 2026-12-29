// One local game, including both cities. Stop all three processes together.
import { spawn, execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { doorOf } from '../src/cities/signs.js';
import { prepareLocal } from './setup-local.mjs';

const web = 'http://localhost:5180/';
const cities = ['athens', 'thessaloniki'];
const children = new Set();
const open = () => {
  if (process.argv.includes('--no-open')) return;
  const opener = process.platform === 'win32' ? join(process.env.SystemRoot, 'explorer.exe')
    : process.platform === 'darwin' ? '/usr/bin/open' : null;
  if (opener) execFile(opener, [web], (error) => { if (error) console.log('Άνοιξε το', web); });
};
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => { for (const child of children) child.kill('SIGKILL'); }, 5000).unref();
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => stop(0));

function run(args, extra = {}) {
  const child = spawn(process.execPath, args, {
    stdio: 'inherit',
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', CITY_HOST: 'localhost', CITY_QUARTERS: '1', ...extra },
  });
  children.add(child);
  child.once('error', (error) => { console.error(error.message); stop(1); });
  child.once('exit', (code) => {
    children.delete(child);
    if (!stopping) {
      console.error('Σταμάτησε η διεργασία', extra.CITY_ID || 'του παιχνιδιού', code);
      stop(1);
    }
  });
}

async function probe(url, city = false) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2500), redirect: 'manual' });
    if (!response.ok) return false;
    return city ? (await response.json()).open === true : (await response.text()).includes('Ταρίφας');
  } catch { return false; }
}
const ready = async () => (await Promise.all([
  probe(web), ...cities.map((id) => probe('http://localhost:' + doorOf(id).port + '/city', true)),
])).every(Boolean);

async function start() {
  if (await ready()) {
    console.log('Το παιχνίδι τρέχει ήδη στο', web);
    open();
    return;
  }
  if (process.argv.includes('--setup')) prepareLocal();
  if (!existsSync('.next/BUILD_ID') || !existsSync('node_modules/next/dist/bin/next')) {
    throw new Error('Λείπει η τοπική έκδοση. Με Node 24 εκτέλεσε npm ci και npm run build:local στον φάκελο του παιχνιδιού.');
  }
  const win = process.platform === 'win32';
  if (![win ? 'whisper-cli.exe' : 'whisper-cli', 'greek-model.bin'].every(name => existsSync('.runtime/voice/' + name))) {
    console.log('Για προαιρετική ομιλία οδηγού εκτέλεσε', win ? 'npm.cmd run setup:voice' : 'npm run setup:voice');
  }
  console.log('Ταρίφας — Φορτώνουν η Αθήνα και η Θεσσαλονίκη…');
  for (const id of cities) run(['--import', 'tsx', 'server/index.ts'], { CITY_ID: id, CITY_PORT: String(doorOf(id).port) });
  run(['node_modules/next/dist/bin/next', 'start', '-H', 'localhost', '-p', '5180']);
  const end = Date.now() + 90000;
  while (!stopping && Date.now() < end) {
    await sleep(550);
    if (await ready() && !stopping) {
      console.log('\nΤαρίφας  · ', web, '\nΑφήστε αυτό το παράθυρο ανοιχτό όσο παίζετε. Για τερματισμό πατήστε Control + C.\n');
      open();
      return;
    }
  }
  if (!stopping) throw new Error('Δεν άνοιξαν όλες οι τοπικές υπηρεσίες. Ελέγξτε τις θύρες 5180, 5181 και 5191.');
}
start().catch((error) => { console.error(error.message); stop(1); });
