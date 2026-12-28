// The local launcher binds the server to loopback. Only the game on that origin
// may send a short mono PCM utterance to the local decoder.
import { execFile } from 'node:child_process';
import { join } from 'node:path';

const RATE = 16000, LIMIT = RATE * 2 * 16;
let running = false;

function wave(pcm: Buffer) {
  const b = Buffer.alloc(44);
  b.write('RIFF');
  b.writeUInt32LE(36 + pcm.length,4);
  b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);
  b.writeUInt16LE(1,22);
  b.writeUInt32LE(RATE,24);
  b.writeUInt32LE(RATE * 2,28);
  b.writeUInt16LE(2,32);
  b.writeUInt16LE(16,34);
  b.write('data',36);
  b.writeUInt32LE(pcm.length,40);
  return Buffer.concat([b,pcm]);
}

function decode(pcm: Buffer, signal: AbortSignal) {
  const dir = join(process.cwd(), '.runtime', 'voice');
  // Use the full acoustic context even for short Greek questions. The CPU
  // build keeps the GPU free for the street. No output file flags are set.
  // Pass the model as a relative name so non-ASCII Windows profiles work too.
  const cli = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  const args = ['-m', 'greek-model.bin', '-l', 'el', '-t', '4',
    '--prompt', 'Κούρσα με ταξί. Οδηγός και επιβάτης, στα ελληνικά.',
    '-bs', '3', '-nf', '-np', '-nt', '-of', 'pipe', '-f', '-'];
  return new Promise<string>((resolve,reject) => {
    const child = execFile(join(dir,cli),args,{cwd:dir,windowsHide:true,signal,timeout:14000,maxBuffer:16384},(err,out) => {
      if (err) reject(err);
      else resolve(out.replace(/\s+/g,' ').trim().slice(0,480));
    });
    child.stdin?.on('error',reject);
    child.stdin?.end(wave(pcm));
  });
}

export async function POST(request: Request) {
  const h=request.headers, host=h.get('host') || '';
  if (process.env.CITY_HOST !== 'localhost' || !/^(?:localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host)
    || h.get('origin') !== 'http://' + host || h.get('content-type') !== 'application/octet-stream') return new Response(null,{status:403});
  const n=Number(h.get('content-length'));
  if (!Number.isInteger(n) || n<6400 || n>LIMIT || n%2) return new Response(null,{status:413});
  if (running) return new Response(null,{status:429});
  running=true;
  try {
    const data=Buffer.from(await request.arrayBuffer());
    if (data.length !== n) return new Response(null,{status:400});
    const text=await decode(data,request.signal);
    return Response.json({text},{headers:{'Cache-Control':'no-store'}});
  } catch {
    return new Response(null,{status:503});
  } finally { running=false; }
}
