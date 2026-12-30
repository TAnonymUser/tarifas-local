import { Outside, CAMERAS } from '../cab/outside.js';
import { el } from './bits.js';
import { Incidents } from '../game/incidents.js';

const decimal = n => n.toFixed(2).replace('.', ',');
const WEATHER = ['auto', 'clear', 'rain', 'fog', 'storm', 'snow'];
const TIMES = [null, 7, 13, 18.5, 23];
const DENSITY = [0, .35, 1, 1.55];
const CONDITIONS = [
  ['time', 'Ώρα εκκίνησης', ['Αυτόματη', 'Πρωί', 'Μεσημέρι', 'Δύση', 'Νύχτα']],
  ['sky', 'Καιρός', ['Αυτόματος', 'Αίθριος', 'Βροχή', 'Ομίχλη', 'Καταιγίδα', 'Χιόνι']],
  ['cars', 'Κυκλοφορία', ['Άδειοι δρόμοι', 'Χαλαρή', 'Κανονική', 'Πυκνή']],
  ['people', 'Πεζοί', ['Κανένας', 'Λίγοι', 'Κανονικά']],
];
const row = ([key, title, labels]) => `<div class="drive-row"><h3>${title}</h3>
  <div class="chips" data-set="${key}" role="group" aria-label="${title}">
  ${labels.map(name => `<button>${name}</button>`).join('')}</div></div>`;

export class Driving {
  view = new Outside();
  settings = { time: 0, sky: 0, cars: 2, people: 2, lens: 0, beam: 0, flashes: 0 };
  offset = 0;
  get hour() { return (this.game.clock.hour + this.offset + 24) % 24; }
  constructor(game, free) {
    this.game = game;
    this.free = free;
    this.settings.flashes = +matchMedia('(prefers-reduced-motion: reduce)').matches;
    game.weather.quietSky = !!this.settings.flashes;
    this.high = el('div', 'full-beam', '<svg aria-hidden="true" viewBox="0 0 34 22" width="30"><path d="M17 2Q33 2 33 11T17 20Q13 11 17 2ZM1 3H11M1 8H11M1 14H11M1 19H11" stroke="currentColor" fill="none" stroke-width="2"/></svg> Μεγάλα φώτα · I');
    this.high.hidden = true;
    game.hud.root.append(this.high);
    this.cars = game.traffic.usual;
    this.people = game.people.count;
    this.view.change(free ? 1 : 0);
    const panel = this.panel = el('div', 'drive-meter', `
      <div class="drive-readout"><b>0</b><span>km/h</span><strong>1</strong></div>
      <div class="drive-band"><i></i></div>
      <div class="drive-small"><span></span><em></em></div>
      <div class="drive-nitro"><div class="drive-band"><i></i></div>SPACE · N₂O</div>
      <div class="drive-damage" hidden></div>`);
    this.damage = panel.querySelector('.drive-damage');
    this.worst = 0;
    game.car.damage.addEventListener('change', () => this.showDamage());
    this.speed = panel.querySelector('b');
    this.gear = panel.querySelector('strong');
    this.rev = panel.querySelector('i');
    this.label = panel.querySelector('.drive-small span');
    this.aid = panel.querySelector('em');
    this.nitro = panel.querySelector('.drive-nitro');
    this.tank = this.nitro.querySelector('i');
    this.info = el('div', 'drive-info', '<b>Ελεύθερη οδήγηση</b><span>0–100 km/h</span><strong>—</strong>');
    this.time = this.info.querySelector('strong');
    panel.hidden = this.info.hidden = true;
    game.hud.root.append(panel, this.info);
    if (free) {
      game.traffic.events = new Incidents(game.traffic);
      const { map } = game;
      const b = map.jump = el('button', 'drive-jump', 'Μεταφορά εδώ');
      b.hidden = true;
      b.onclick = async () => {
        const to = map.pinned;
        if (!to || b.disabled) return;
        if (game.patrol?.active) {
          to.el = 'Πρώτα ολοκλήρωσε τον έλεγχο της Τροχαίας';
          return;
        }
        b.disabled = true;
        b.textContent = 'Φόρτωση…';
        try {
          if (await map.moveCab(to)) {
            this.running = this.armed = false;
            this.view.change(this.view.mode);
            game.car.charge = 1;
            map.toggle(false);
          } else to.el = 'Διάλεξε σημείο πιο κοντά σε δρόμο';
        } catch { to.el = 'Δεν φορτώθηκε η περιοχή'; }
        finally {
          b.disabled = false;
          b.textContent = 'Μεταφορά εδώ';
          if (map.open) map.draw();
        }
      };
      game.hud.root.append(b);
    }
  }

  change(mode = (this.view.mode + 1) % CAMERAS.length) {
    this.view.change(mode);
    this.game.hud.toast(CAMERAS[mode] + '  ·  V', 1.5);
  }
  beam() { this.apply('beam', 1 - this.settings.beam); }
  apply(key, i) {
    const { weather, clock, traffic, people } = this.game;
    if (key === 'camera') return this.change(i);
    this.settings[key] = i;
    if (key === 'time') {
      if (!this.free) this.offset = i ? TIMES[i] - clock.hour : 0;
      else if (i) clock.hour = TIMES[i];
      else clock.moved = 0;
    }
    if (key === 'sky') {
      weather.set(WEATHER[i]);
      weather.snap();
    }
    if (key === 'beam') this.game.car.highBeam = !!i;
    if (key === 'lens') this.view.fixed = !!i;
    if (key === 'flashes') weather.quietSky = !!i;
    if (key === 'cars') {
      traffic.usual = Math.round(this.cars * DENSITY[i]);
      traffic.anew();
    }
    if (key === 'people') {
      people.count = Math.round(this.people * DENSITY[i]);
      people.anew();
    }
  }
  recover() {
    const { car, hud, free } = this.game;
    if (this.game.patrol?.active) return hud.toast('Σταμάτησε για τον έλεγχο της Τροχαίας', 2);
    const ok = free('car');
    if (ok) {
      car.charge = 1;
      this.view.change(this.view.mode);
      this.running = this.armed = false;
    }
    hud.toast(ok ? 'Πίσω στον δρόμο' : 'Δεν βρέθηκε ελεύθερη λωρίδα', 2);
  }
  show(sheets, from) {
    const e = sheets.show('garage', from, `<div class="page"><div class="bench conditions-page">
      <h2>${this.free ? 'Ελεύθερη οδήγηση' : 'Ώρα & καιρός'}</h2>
      ${CONDITIONS.slice(0, 2).map(row).join('')}
      ${row(['flashes', 'Αστραπές στην καταιγίδα', ['Με λάμψεις', 'Χωρίς λάμψεις']])}
      ${row(['camera', 'Προβολή  ·  V', CAMERAS])}
      <div class="drive-pair">
        ${row(['lens', 'Οπτικό πεδίο', ['Δυναμικό', 'Σταθερό']])}
        ${row(['beam', 'Μεγάλα φώτα  ·  I', ['Σβηστά', 'Αναμμένα']])}
      </div>
      ${this.free ? CONDITIONS.slice(2).map(row).join('') : '<p class="conditions">Η ώρα και ο καιρός αλλάζουν στη δική σου οθόνη. Η κυκλοφορία ακολουθεί την ώρα του διακομιστή.</p>'}
      ${this.free ? '<div class="drive-row"><h3>Δοκιμή συμβάντος</h3><div class="chips events"><button>Ασθενοφόρο</button><button>Τροχαίο</button><button>Μποτιλιάρισμα</button></div><p class="conditions response" role="status">Συμβαίνουν και τυχαία όσο υπάρχει κυκλοφορία.</p></div>' : ''}
      <p class="conditions">Σύρε το ποντίκι για να κοιτάξεις γύρω. Με Q, E και B κοιτάς αριστερά, δεξιά και πίσω.</p>
      ${this.free ? '<button class="recover">Επαναφορά σε δρόμο  ·  R</button>' : ''}
      <button class="done">Πίσω στο ταξί <span aria-hidden="true">→</span></button>
    </div></div>`);
    for (const group of e.querySelectorAll('[data-set]')) {
      const key = group.dataset.set, buttons = group.querySelectorAll('button');
      const refresh = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', (key === 'camera' ? this.view.mode : this.settings[key]) === i));
      buttons.forEach((b, i) => b.onclick = () => { this.apply(key, i); refresh(); });
      refresh();
    }
    if (this.free) e.querySelector('.recover').onclick = () => { this.recover(); sheets.back(); };
    e.querySelectorAll('.events button').forEach((b, i) => b.onclick = () => {
      const { traffic, car, hud } = this.game;
      if (traffic.events.request(car, ['ambulance','crash','jam'][i])) {
        sheets.back();
        hud.toast(b.textContent + ' σε κοντινό δρόμο', 3);
      } else e.querySelector('.response').textContent = traffic.usual ? 'Δεν υπάρχει χώρος για νέο συμβάν εδώ. Δοκίμασε λίγο παρακάτω.' : 'Επίλεξε πρώτα κυκλοφορία πάνω από το μηδέν.';
    });
    e.querySelector('.done').onclick = () => sheets.back();
  }

  // A workshop repair happens inside a menu, possibly between animation frames.
  showDamage() {
    const { car, map, hud } = this.game;
    const worst = Math.round(car.damage.worst * 100);
    if (this.worst === worst) return;
    if (!hud.card && !map.open && worst > this.worst && (!this.worst || this.worst < 50 && worst >= 50)) {
      hud.toast('Ζημιά στο ταξί · Μενού → Γκαράζ → Συνεργείο', 3);
    }
    this.worst = worst;
    this.damage.hidden = !worst;
    this.damage.textContent = worst ? 'Μέγιστη ζημιά · ' + worst + '%' : '';
  }

  update(dt) {
    const { car, hud, map } = this.game, { kit } = car, busy = !!hud.card || map.open;
    const speed = car.v * 3.6;
    this.high.hidden = busy || !car.highBeam;
    if (this.free) {
      this.info.hidden = busy;
      if (busy || car.hits.length || speed < -1 || (this.running && (this.elapsed > 40 || speed < .35))) {
        if (this.running) this.time.textContent = '—';
        this.armed = this.running = false;
      } else if (Math.abs(speed) < .35) this.armed = true;
      else if (this.armed && speed > 0) this.running = true, this.armed = false, this.elapsed = 0;
      if (this.running) {
        this.elapsed += dt;
        this.time.textContent = decimal(this.elapsed) + ' δ.';
        if (speed >= 100) this.running = false;
      }
    }
    this.panel.hidden = busy || (!this.view.mode && !this.free && !kit.box);
    if (this.panel.hidden) return;
    this.speed.textContent = Math.round(Math.abs(speed));
    this.gear.textContent = speed < -1 ? 'R' : (kit.box ? 'M' : 'D') + car.gear;
    this.rev.style.transform = 'scaleX(' + Math.min(car.rpm / 5.5, 1) + ')';
    this.label.textContent = 'V  ·  ' + CAMERAS[this.view.mode];
    this.aid.textContent = car.abs ? 'ABS' : car.esp ? 'ESP' : car.tcs ? 'TCS' : kit.box ? '[ – ]' : '';
    this.nitro.hidden = !kit.race;
    this.tank.style.transform = 'scaleX(' + car.charge + ')';
    this.nitro.classList.toggle('boost', car.boost);
  }
}
