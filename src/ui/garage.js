import { TUNES, PARTS } from '../cab/drive.js';
import { Damage } from '../cab/damage.js';
import { motor } from '../game/motor.js';
import { PRESETS, nameOf, parts, setup, estimate, readParts, saveParts, handling, OPTIONS, PAINT, tyreGrip } from '../cab/tuning.js';

const labels = {
  engine: ['Κινητήρας', 'Επιτάχυνση και ισχύς'],
  aero: ['Αεροδυναμική', 'Λιγότερη αντίσταση στον αέρα'],
  grip: ['Ανάρτηση', 'Κράτημα στις στροφές'],
  brakes: ['Φρένα', 'Μικρότερη απόσταση ακινητοποίησης'],
};
const decimal = (n) => n.toFixed(1).replace('.', ',');
const panels = ['Μπροστά', 'Πίσω', 'Αριστερά', 'Δεξιά'];
const service = `<div class="bench-panel service" hidden>
  <div class="service-mode"><b>Ζημιές από συγκρούσεις</b>
    <div class="chips" role="group" aria-label="Ζημιές από συγκρούσεις"><button>Ναι</button><button>Όχι</button></div>
  </div>
  <div class="diagnosis">
    <svg viewBox="0 0 100 200" aria-hidden="true">
      <g fill="#4a4941" stroke="#dedaca" stroke-width="2">
        <path d="M12 27Q12 6 30 5L50 3 70 5Q88 6 88 27V175Q88 191 76 194Q50 200 24 194Q12 191 12 175Z"/>
        <path d="M13 68 3 74v5l10-2m74-9 10 6v5l-10-2"/>
        <path fill="#161613" d="M18 61Q50 49 82 61L72 88Q50 83 28 88ZM28 141Q50 146 72 141L80 162Q50 170 20 162Z"/>
      </g>
      <g class="panels">
        <path d="M16 28Q16 10 30 9L50 7 70 9Q84 10 84 28V56Q50 44 16 56Z"/>
        <path d="M16 167Q50 175 84 167V177Q84 190 70 191Q50 195 30 191Q16 190 16 177Z"/>
        <path d="M16 71L25 91V139L16 159Z"/>
        <path d="M84 71L75 91V139L84 159Z"/>
      </g>
      <path fill="var(--cab)" d="M33 104h34v12H33z"/><path fill="none" stroke="#fff9" stroke-width="3" d="M19 22l13-3m49 3-13-3"/>
    </svg>
    <div>${panels.map(name => `<div class="zone">${name}<b></b><div><i></i></div></div>`).join('')}</div>
  </div>
  <p class="assessment" role="status"></p>
  <button class="repair">Επισκευή ταξί <span>Δωρεάν</span></button>
  <p class="conditions">Η επισκευή κρατά τις μετατροπές σου. Οι ζημιές μηδενίζονται και όταν τις απενεργοποιείς ή φορτώνεις ξανά τη σελίδα.</p>
</div>`;

function report(damage) {
  if (!damage.enabled) return 'Οι συγκρούσεις δεν προκαλούν ζημιές στο ταξί.';
  if (!damage.worst) return 'Το ταξί είναι σε άριστη κατάσταση.';
  const { power, pull, grip, brake } = damage;
  const effects = [];
  for (const [label, value] of [['Ισχύς', power], ['Πρόσφυση', grip], ['Φρένα', brake]]) {
    const loss = Math.round(100 * (1 - value));
    if (loss) effects.push(label + ' −' + loss + '%');
  }
  if (Math.abs(pull) > .002) effects.push('Το τιμόνι τραβά ' + (pull < 0 ? 'αριστερά' : 'δεξιά'));
  return effects.join(' · ') || 'Μικρό βαθούλωμα στο αμάξωμα.';
}
const drawing = `<svg class="taxi-side" viewBox="0 0 302 95" aria-hidden="true">
  <g stroke="currentColor" fill="none" stroke-width="2">
    <path d="M8 85h291" opacity=".35"/><path class="streak" d="M5 42h34M20 53h15M10 65h21"/>
    <path class="streak fast" d="M12 30h62M0 54h9M23 18h75"/>
  </g>
  <g fill="currentColor">
    <path d="M139 8h26l4 9h-33z"/>
    <path d="M43 40l35-5 35-15q4-2 16-2h49q9 0 19 6l30 17 42 5q14 1 17 12l3 11-5 4-21 1a21 21 0 0 0-42 0H107a21 21 0 0 0-42 0l-22-3-4-10z"/>
    <path fill="var(--ink)" d="M89 36l30-13h24v15zM149 23h26q10 0 19 6l20 12-64-3zM106 47h13v3h-13zM164 49h13v3h-13zM216 39l-11-3-3 6 14 2zM152 42v25h-1V42zM44 60l19 2v3l-19-2z"/>
    <path fill="#fff5c8" d="M267 49q14 0 17 9l-13-1zM112 68h105v2H112z"/>
    <path fill="#dc3f21" d="M42 43h15l-5 8H41z"/>
  </g>
  ${[86, 242].map(x => `<g transform="translate(${x} 68)"><circle r="16" stroke="#dedaca" stroke-width="2" fill="#272624"/><circle r="10" fill="#b5b3aa"/><circle r="6" fill="none" stroke="var(--ink)" stroke-width="5" stroke-dasharray="3.14"/></g>`).join('')}
</svg>`;

export class Garage {
  constructor(free) {
    this.free = free;
    this.store = free ? 'tarifas-freeride-v2' : 'tarifas-handling-v2';
    let data;
    try { data = JSON.parse(localStorage.getItem(this.store)); } catch {}
    this.control = handling(data?.control);
    this.damage = new Damage(data?.damage !== false);
    this.race = free && data?.race === true;
    this.values = free && data?.values ? parts(data.values) : readParts();
  }
  kit() { return setup(this.values, this.control, this.race); }
  name() { return this.race ? 'Race' : nameOf(this.values); }

  attach(car) {
    this.car = car;
    car.kit = this.kit();
    car.damage = this.damage;
  }
  label() {
    return this.name() + ' · ' + estimate(this.kit(), this.car?.tune || TUNES.plain, this.damage).kmh + ' km/h';
  }
  show(sheets, from, driving = false) {
    const e = sheets.show('garage', from, `<div class="page"><div class="bench">
      <header><div><small>LOCAL 2.0 · ALPHA 1</small><h2>Γκαράζ</h2><strong></strong></div>${drawing}</header>
      <div class="results" aria-live="polite">
        <div><span>Τελική</span><b></b> km/h</div>
        <div><span>0–100 km/h</span><b></b> δευτ.</div>
        <div><span>Φρενάρισμα από 50</span><b></b> μ.</div>
      </div>
      <p class="conditions">Εκτιμήσεις σε στεγνή ευθεία με αυτόματο κιβώτιο, χωρίς νίτρο.</p>
      <div class="chips presets" role="group" aria-label="Έτοιμες ρυθμίσεις">${[...Object.keys(PRESETS), ...(this.free ? ['Race'] : [])].map(name => `<button>${name}</button>`).join('')}</div>
      <div class="bench-tabs"><button aria-pressed="true">Επιδόσεις</button><button aria-pressed="false">Οδήγηση & χρώμα</button><button aria-pressed="false">Συνεργείο</button></div>
      <div class="bench-panel">
      ${Object.entries(labels).map(([k, [title, detail]]) => `<label class="part">
        <span>${title}<small>${detail}</small></span><input aria-label="${title}" type="range" min="0" max="5" step="1" name="${k}"><output></output>
      </label>`).join('')}
      </div>
      <div class="bench-panel" hidden>
        ${Object.entries(OPTIONS).map(([k, [title, options]]) => `<label class="config"><span>${title}</span><select name="${k}">${options.map(n => `<option>${n}</option>`).join('')}</select></label>`).join('')}
        <p class="conditions">Με [ και ] αλλάζεις σχέση στο χειροκίνητο. Για πλαγιολίσθηση δοκίμασε RWD, Drift και μόνο ABS. Με V βλέπεις το χρώμα από έξω.</p>
      </div>
      ${service}
      <p class="setup-tip"></p>
      <p class="saved" role="status"></p>
      <button class="done">${driving ? 'Πίσω στο ταξί' : 'Πίσω στην αρχική'} <span aria-hidden="true">→</span></button>
    </div></div>`);
    const buttons = e.querySelectorAll('.presets button'), sliders = e.querySelectorAll('input'), stats = e.querySelectorAll('.results b');
    const tabs = e.querySelectorAll('.bench-tabs button'), pages = e.querySelectorAll('.bench-panel'), choices = e.querySelectorAll('select');
    const { damage } = this, repair = e.querySelector('.repair'), modes = e.querySelectorAll('.service-mode button');
    const zones = e.querySelectorAll('.zone'), areas = e.querySelectorAll('.panels path');
    const showTab = (i) => {
      tabs.forEach((tab, k) => {
        tab.setAttribute('aria-pressed', i === k);
        pages[k].hidden = i !== k;
      });
      e.querySelector('.setup-tip').hidden = i === 2;
    };
    tabs.forEach((b, i) => b.onclick = () => showTab(i));
    if (damage.worst) showTab(2);
    const paint = (save) => {
      const tune = this.car?.tune || TUNES.plain, kit = this.kit(), { kmh, seconds } = estimate(kit, tune, damage);
      const bite = kit.brake * damage.brake * damage.grip * (this.car?.brakes ? PARTS.brakes : tune.brake);
      const stopping = (50 / 3.6) ** 2 / (2 * (9.2 * tyreGrip(kit, 0, false) * bite * (kit.aids === 2 ? .8 : 1) + .14));
      if (this.car) this.car.kit = kit;
      e.querySelector('header strong').textContent = this.name() + ' · ' + OPTIONS.drive[1][kit.drive] + ' · ' + motor(kit).name;
      e.querySelector('.taxi-side').style.color = PAINT[kit.paint] || '';
      e.querySelector('.setup-tip').textContent = this.race ? '7 σχέσεις  /  Κράτα Space μαζί με το γκάζι για νίτρο' : this.free ? 'Επίλεξε Race για 7η σχέση και νίτρο.' : 'Το Race και το νίτρο είναι διαθέσιμα στην ελεύθερη οδήγηση.';
      for (const select of choices) select.selectedIndex = kit[select.name];
      e.dataset.fast = kmh >= 170 ? '2' : kmh >= 130 ? '1' : '0';
      [kmh, Number.isFinite(seconds) ? decimal(seconds) : '—', decimal(stopping)].forEach((value, i) => stats[i].textContent = value);
      modes.forEach((b, i) => b.setAttribute('aria-pressed', damage.enabled === (i === 0)));
      repair.disabled = !damage.worst;
      e.querySelector('.assessment').textContent = report(damage);
      tabs[2].classList.toggle('needs-repair', !!damage.worst);
      zones.forEach((zone, i) => {
        const n = Math.round(damage.zones[i] * 100);
        const colour = !damage.enabled ? '#88857c' : n >= 50 ? '#ff8264' : n ? 'var(--cab)' : '#90daba';
        zone.style.color = areas[i].style.fill = colour;
        zone.querySelector('b').textContent = n + '%';
        zone.querySelector('i').style.width = n + '%';
      });
      for (const b of buttons) b.setAttribute('aria-pressed', b.textContent === this.name());
      for (const input of sliders) {
        const value = this.values[input.name];
        input.value = value;
        input.style.setProperty('--fill', value * 20 + '%');
        input.nextElementSibling.textContent = value + '/5';
      }
      if (save) {
        this.saved = this.free || saveParts(this.values);
        const { values, control, race } = this;
        try { localStorage.setItem(this.store, JSON.stringify({ values, control, race, damage: damage.enabled })); } catch { this.saved = false; }
        this.onChange?.(this.label());
      }
      e.querySelector('.saved').textContent = this.saved === false ? 'Χωρίς αποθήκευση στον browser, οι αλλαγές ισχύουν μέχρι την ανανέωση.' : 'Οι ρυθμίσεις ισχύουν αμέσως και αποθηκεύονται σε αυτόν τον browser.';
    };
    const refresh = () => paint(false);
    damage.addEventListener('change', refresh);
    sheets.gone = () => damage.removeEventListener('change', refresh);
    modes.forEach((b, i) => b.onclick = () => {
      damage.enabled = i === 0;
      if (!damage.enabled) damage.repair();
      paint(true);
    });
    repair.onclick = () => {
      damage.repair();
      e.querySelector('.assessment').textContent = 'Το ταξί επισκευάστηκε. Οι επιδόσεις επανήλθαν.';
    };
    for (const b of buttons) b.onclick = () => {
      this.race = b.textContent === 'Race';
      this.values = parts(this.race ? PRESETS.Turbo : PRESETS[b.textContent]);
      if (this.race) this.control = handling({ drive: 2, rubber: 1, paint: this.control.paint });
      if (b.textContent === 'Εργοστασιακό') this.control = handling();
      paint(true);
    };
    for (const select of choices) select.onchange = () => { this.control[select.name] = select.selectedIndex; paint(true); };
    for (const input of sliders) input.oninput = () => { this.values[input.name] = input.valueAsNumber; paint(true); };
    e.querySelector('.done').onclick = () => sheets.back();
    paint(false);
  }
}
