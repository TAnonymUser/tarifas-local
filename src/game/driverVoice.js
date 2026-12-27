// Short, local exchanges use the passenger's existing voice and actual route.
// No driver transcript is added to the ride history, film or network chat.
import { bare } from './answers.js';
import { REACT, ASK } from './tales.js';

export function intent(words) {
  const t = bare(words);
  if (/ποσ(ο|η|α|εσ) (ακομα|μακρια|μενει|απεχ|χιλιομετρα|μετρα|ωρα|θελουμε)|αποστασ|ποσησ? ωρα|φτανουμε|κοντα ειμαστε|ειμαστε κοντα|μακρια ειναι|εχουμε ακομα/.test(t)) return 'far';
  if (/πα(με|ω) σωστα|σωστα πα(με|ω)|λαθοσ δρομο|καλα (παμε|πηγαιν)|παμε καλα|σωστο δρομο/.test(t)) return 'right';
  if (/απο (που|ποιον)|στρι(β|ψ)|κατευθυν|δειξ.*δρομο|οδηγιεσ|ευθεια|δεξια|αριστερα|πωσ (παμε|παω|φταν)|χαθηκ|που να παω/.test(t)) return 'turn';
  if (/διευθυνσ|προορισμ|που (παμε|πηγαιν|πασ|θελ|θα|να σε|να σασ|ειπα|ειπε)|για που|ξανα|επαναλ|επαναλα|δεν (σασ |σε )?ακουσα/.test(t)) return 'again';
  if (/καλημερα|καλησπερα|^σπερα|καλωσ (ηρθ|ορ)|^γεια|^για σασ|χαιρετ|τι (κανε|κανει)|πωσ εισ/.test(t)) return 'hello';
  if (/καιρο|βροχ|βρεχ|χι[οω]ν|καταιγι|ζεστη|κρυο|ομιχλ/.test(t)) return 'weather';
  if (/βιαζ|γρηγορα|τρεξ|ταχυτητα/.test(t)) return 'speed';
  if (/ευχαριστω|καλη συνεχεια|να ειστε καλα|αντιο/.test(t)) return 'bye';
  if (/κινηση|μποτιλιαρ|καθυστερ|αργησ/.test(t)) return 'traffic';
  if (/αστειο|ανεκδοτο|γελιο|χαχα/.test(t)) return 'laugh';
  if (/τρακαρ|τροχαιο|κινδυνο|φοβ/.test(t)) return 'fear';
  if (/χθεσ|προχθεσ|μια φορα|ιστορια|μου συνεβ/.test(t)) return 'story';
  if (/^(ναι|φυσικα|σωστα|δικιο|βεβαια|συμφωνω|ενταξει)( |$)/.test(t)) return 'agree';
  return 'plain';
}

const rain = ['Με δυο σταγόνες βροχή παραλύει η πόλη.', 'Two drops of rain and the city grinds to a halt.'];
const rush = ['Δεν βιάζομαι ΤΟΣΟ πολύ, ξέρετε.', "I'm not in THAT much of a hurry, you know."];
const greeting = ['Καλησπέρα.', 'Hello.'];
const bye = ['Ευχαριστώ, καλή συνέχεια.', 'Thanks, have a good one.'];

export function respond(talk, text) {
  const f = talk.f, R = f.ride;
  if (!R || f.state !== 'ride' || !text) return;
  if (f.answers.hears(text)) return;
  const kind = intent(text);
  if (['again','turn','far','right'].includes(kind)) {
    f.hush = 0;
    return f.ask(kind);
  }
  const wet = f.g.weather.rain > .1;
  let line;
  if (kind === 'hello') line = greeting;
  if (kind === 'bye') line = bye;
  if (kind === 'speed') line = rush;
  if (wet && (kind === 'weather' || kind === 'traffic')) line = rain;
  if (kind === 'traffic' && !wet) line = ['Με τα πόδια θα είχα φτάσει… Πλάκα κάνω. Μάλλον.', "I'd have got there on foot… Just kidding. Probably."];
  if (!line || !f.g.sound.recorded(line[R.tourist ? 1 : 0], R.p.voice)) {
    const pool = kind === 'story' ? ASK.then : kind === 'weather' || kind === 'hello' ? REACT.agree : REACT[kind] || REACT.plain;
    line = talk.line(pool);
  }
  f.say(...line);
  R.chat = Math.max(R.chat || 0, 10);
}

const messages = {
  NotFoundError: 'Δεν βρέθηκε μικρόφωνο.',
  NotAllowedError: 'Δώσε άδεια μικροφώνου στο localhost από τις ρυθμίσεις του browser.',
  NotReadableError: 'Το μικρόφωνο χρησιμοποιείται από άλλη εφαρμογή.',
  silent: 'Δεν σε άκουσα. Δοκίμασε ξανά κρατώντας το Space.',
  busy: 'Η αναγνώριση είναι απασχολημένη. Δοκίμασε ξανά.',
};

// Use a separate capture from the two-way radio. Destroy it as soon as the
// utterance is complete. A late permission grant or result cannot reach a new fare.
export class Driver {
  constructor(talk, mic) {
    this.talk = talk;
    this.mic = mic;
  }
  get available() {
    return this.talk.f.state === 'ride' && !!this.talk.f.ride && !this.talk.f.answers.now?.window;
  }
  current(job) {
    if (job !== this.job) return false;
    if (job.ride === this.talk.f.ride && this.available) return true;
    this.cancel();
    return false;
  }
  show() {
    if (this.job) this.current(this.job);
    const {g:{hud,touch},state} = this.talk;
    hud.mic(this.available && state !== 'air' ? this.job?.stage || 'driver' : null, touch ? 'Tap' : 'Space', this.job?.level || 0);
  }
  closeMic() {
    this.mic.on = null;
    this.mic.drop();
    this.mic.just = [];
  }
  cancel() {
    const job = this.job;
    if (!job) return;
    this.job = null;
    clearTimeout(job.timer);
    job.abort.abort();
    this.closeMic();
    this.talk.g.sound.listen(false);
    this.talk.state = 'idle';
  }
  finish(job, text, error) {
    if (!this.current(job)) return;
    this.cancel();
    this.show();
    if (error || !text) return this.talk.g.hud.toast(messages[error || 'silent'] || 'Η τοπική αναγνώριση δεν απάντησε. Δοκίμασε ξανά.', 5);
    respond(this.talk,text);
  }
  async press(finger) {
    const {talk,mic} = this, {hud,sound} = talk.g;
    if (this.job) return this.job.latched && this.release(false);
    if (!this.available) return hud.toast('Περίμενε να μπει πελάτης στο ταξί.', 3);
    if (talk.state === 'air' || mic.asked) return;
    const job = this.job = { ride:talk.f.ride, abort:new AbortController(), stage:'opening', chunks:[], samples:0, peak:0, finger };
    talk.state = 'listening';
    this.show();
    try {
      await mic.allow(sound.ctx, job.abort.signal);
      if (!this.current(job)) {
        if (!this.job) this.closeMic();
        return;
      }
      job.stage='listening';
      job.timer=setTimeout(()=>this.release(false),15000);
      talk.f.hold(true);
      sound.listen(true);
      mic.on=({pcm,level})=>{
        job.peak=Math.max(job.peak,level);
        job.level=Math.min(1,level/.11);
        if (job.samples + pcm.length <= 16*16000) job.chunks.push(pcm), job.samples+=pcm.length;
      };
      mic.open(true);
      this.show();
    } catch (e) { this.finish(job,'',e.name); }
  }
  async release(tap) {
    const {job,mic}=this;
    if (!job || job.ending) return;
    if (tap && job.finger) {
      job.latched=true;
      return;
    }
    if (job.stage==='opening') {
      this.cancel();
      this.show();
      return this.talk.g.hud.toast('Αφού δώσεις άδεια, κράτα ξανά το Space και μίλησε.', 5);
    }
    job.ending=true;
    clearTimeout(job.timer);
    try { await mic.flush(); }
    catch { return this.finish(job,'','NotFoundError'); }
    if (!this.current(job)) return;
    this.closeMic();
    this.talk.g.sound.listen(false);
    this.talk.state=job.stage='thinking';
    this.show();
    if (job.samples < 3200 || job.peak < .002) return this.finish(job,'','silent');
    const data=new Int16Array(job.samples);
    let offset=0;
    for (const pcm of job.chunks) data.set(pcm,offset), offset+=pcm.length;
    try {
      job.timer = setTimeout(() => job.abort.abort(), 16000);
      const r=await fetch('/driver',{ method:'POST', headers:{'Content-Type':'application/octet-stream'}, body:data, signal:job.abort.signal });
      if (!r.ok) return this.finish(job,'',r.status===429 ? 'busy' : 'service');
      const {text}=await r.json();
      this.finish(job,text);
    } catch { this.finish(job,'','service'); }
  }
}
