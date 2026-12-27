import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Driver, intent, respond } from './driverVoice.js';

function cab() {
  const notices = [], said = [], questions = [];
  const g = {
    sound: { recorded: () => true, listen(on) { this.listening = on; } },
    hud: { mic() {}, toast: (t) => notices.push(t) }, weather: { rain: 0 },
  };
  const f = {
    g, ride: { p: { voice: 'test' } }, state: 'ride', answers: { hears: () => false },
    hold() {}, ask: (kind) => questions.push(kind), say: (el) => said.push(el),
  };
  const mic = {
    async allow() {}, open() { this.active = true; }, async flush() {}, drop() { this.active = false; },
  };
  const talk = { g, f, state: 'idle', line: (lines) => lines[0] };
  return { g, f, talk, mic, driver: new Driver(talk, mic), notices, said, questions };
}

test('Greek route questions use the actual fare, even without accents', () => {
  const { talk, questions } = cab();
  for (const q of ['Για πίτε μου, που πάμε;', 'Πού να στρίψω;', 'Πάμε καλά;', 'ΠΟΣΟ ΑΚΟΜΑ;']) respond(talk, q);
  assert.deepEqual(questions, ['again', 'turn', 'right', 'far']);
  assert.equal(intent('Καλησπέρα σας!'), 'hello');
  assert.equal(intent('Σπέρα.'), 'hello');
});

test('passenger questions take precedence, then the passenger can react to small talk', () => {
  const { f, talk, said } = cab();
  f.answers.hears = (t) => t === 'Ναι';
  respond(talk, 'Ναι');
  assert.deepEqual(said, []);
  f.g.weather.rain = 1;
  respond(talk, 'Τι βροχή είναι αυτή;');
  assert.match(said[0], /βροχή/);
  f.state = 'paying';
  respond(talk, 'Γεια σας');
  assert.equal(said.length, 1);
});

test('the mic closes before recognition and a different passenger never gets an old answer', async (t) => {
  const { driver, mic, f, g, questions } = cab();
  const reply = Promise.withResolvers();
  const called = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', (url, opts) => {
    called.resolve({ url, opts, active: mic.active });
    return reply.promise;
  });
  await driver.press();
  mic.on({ pcm: new Int16Array(4800), level: .05 });
  const pending = driver.release(true);
  const { url, opts, active } = await called.promise;
  assert.equal(url, '/driver');
  assert.equal(opts.body.byteLength, 9600);
  assert.equal(active, false);
  assert.equal(g.sound.listening, false);
  f.ride = {};
  reply.resolve(Response.json({ text: 'Πού πάμε;' }));
  await pending;
  assert.equal(driver.job, null);
  assert.deepEqual(questions, []);
});

test('releasing Space before a permission grant leaves no open microphone', async () => {
  const { driver, mic, talk } = cab();
  const grant = Promise.withResolvers();
  mic.allow = async () => { await grant.promise; mic.active = true; };
  const opening = driver.press();
  await driver.release(true);
  grant.resolve();
  await opening;
  assert.equal(mic.active, false);
  assert.equal(talk.state, 'idle');
});

test('short silent audio, a disconnected mic and a denied permission are recoverable', async (t) => {
  const { driver, mic, notices, talk } = cab();
  const request = t.mock.method(globalThis, 'fetch', () => {});
  await driver.press();
  await driver.release(true);
  assert.match(notices[0], /Δεν σε άκουσα/);
  mic.flush = async () => { throw new Error('device removed'); };
  await driver.press();
  await driver.release(true);
  assert.match(notices[1], /Δεν βρέθηκε/);
  mic.allow = async () => { throw new DOMException('blocked', 'NotAllowedError'); };
  await driver.press();
  assert.match(notices[2], /άδεια/);
  assert.equal(request.mock.callCount(), 0);
  assert.equal(mic.active, false);
  assert.equal(talk.state, 'idle');
});

test('touch latches until the second tap, Space needs to stay down', async () => {
  const { driver, mic } = cab();
  await driver.press(true);
  await driver.release(true);
  assert.equal(mic.active, true);
  await driver.press(true);
  assert.equal(mic.active, false);
  await driver.press();
  await driver.release(true);
  assert.equal(mic.active, false);
});
