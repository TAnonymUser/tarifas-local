import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const zip = 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.7.6/whisper-bin-x64.zip';
const zipSha = '0d2eca299c248f965bd0341bcb219db4b433c7f0c0ce2200d4df85765e8156a9';
const model = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin';
const modelSha = 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb';
const files = ['ggml-base.dll', 'ggml-cpu.dll', 'ggml.dll', 'whisper.dll', 'whisper-cli.exe'];

async function matches(path, expected) {
  const hash = createHash('sha256');
  try {
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    return hash.digest('hex') === expected;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function download(url, path, sha) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Αποτυχία λήψης (${response.status}) από ${url}`);
  await writeFile(path, response.body);
  if (!await matches(path, sha)) throw new Error(`Απέτυχε η επαλήθευση SHA-256 για ${url}`);
}

export async function installWindows(dir, tar) {
  await mkdir(dir, { recursive: true });
  const work = await mkdtemp(join(dir, '.setup-'));
  try {
    console.log('Λήψη του whisper.cpp 1.7.6 για Windows x64…');
    const archive = join(work, 'whisper.zip');
    await download(zip, archive, zipSha);
    execFileSync(tar, ['-xf', archive, '-C', work, ...files.map(f => 'Release/' + f)]);
    const target = join(dir, 'greek-model.bin');
    if (!await matches(target, modelSha)) {
      console.log('Λήψη του μοντέλου Whisper small q5_1 (181 MiB)…');
      const tmp = join(work, 'model.bin');
      await download(model, tmp, modelSha);
      await rename(tmp, target);
    }
    for (const f of files) await copyFile(join(work, 'Release', f), join(dir, f));
    await copyFile(new URL('../docs/whisper.cpp-LICENSE.txt', import.meta.url), join(dir, 'LICENSE'));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function main() {
  if (process.platform === 'darwin') {
    execFileSync('/bin/bash', [join(import.meta.dirname, 'install-voice.sh')], { stdio: 'inherit' });
    return;
  }
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('Η αυτόματη εγκατάσταση ομιλίας χρειάζεται macOS ή Windows με Node.js x64.');
  }
  const dir = join(import.meta.dirname, '..', '.runtime', 'voice');
  await installWindows(dir, join(process.env.SystemRoot, 'System32', 'tar.exe'));
  try {
    execFileSync(join(dir, 'whisper-cli.exe'), ['--help'], { cwd: dir, stdio: 'ignore', windowsHide: true });
  } catch {
    throw new Error('Δεν άνοιξε το Whisper. Έλεγξε το Microsoft Visual C++ Redistributable x64 και τις οδηγίες στο README.');
  }
  console.log('Η φωνή του οδηγού είναι έτοιμη. Μπες σε βάρδια και κράτα το Space με πελάτη στο ταξί.');
}

if (process.argv[1] === import.meta.filename) main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
