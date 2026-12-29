// First launch from a source ZIP. Run only the missing steps and leave the
// player's database, optional voice model and subsequent launches alone.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

function npm(args) {
  const win = process.platform === 'win32';
  // npm.cmd is a batch file. Only the fixed npm commands below reach cmd.exe.
  const result = win
    ? spawnSync('cmd.exe', ['/d', '/c', 'npm.cmd', ...args], { stdio: 'inherit' })
    : spawnSync('npm', args, { stdio: 'inherit' });
  if (result.error?.code === 'ENOENT') throw new Error('Δεν βρέθηκε το npm. Εγκατάστησε το Node.js 24 μαζί με το npm.');
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Η εντολή npm ' + args.join(' ') + ' απέτυχε. Δες το μήνυμα παραπάνω και άνοιξε ξανά το παιχνίδι.');
}

export function prepareLocal() {
  const install = !['node_modules/next/dist/bin/next', 'node_modules/tsx/package.json', 'node_modules/@electric-sql/pglite/package.json'].every(existsSync);
  if (install) {
    console.log('Ταρίφας · Πρώτη εγκατάσταση. Χρειάζεται σύνδεση στο διαδίκτυο για τη λήψη των πακέτων.');
    npm(['ci', '--include=dev', '--no-fund', '--no-audit']);
  }
  if (install || !['.next/BUILD_ID', '.data/db/PG_VERSION', 'public/pieces/first.json', 'public/thessaloniki/pieces/first.json'].every(existsSync)) {
    console.log('Ταρίφας · Ετοιμάζουμε την Αθήνα και τη Θεσσαλονίκη. Κράτησε ανοιχτό το παράθυρο.');
    npm(['run', 'build:local']);
  }
}
