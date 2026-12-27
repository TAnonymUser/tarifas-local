import { TUNES, PARTS } from '../cab/drive.js';
import { motor } from '../game/motor.js';
import { PRESETS, nameOf, parts, setup, estimate, readParts, saveParts, handling, OPTIONS, PAINT, tyreGrip } from '../cab/tuning.js';

const labels = {
  engine: ['Κινητήρας', 'Επιτάχυνση και ισχύς'],
  aero: ['Αεροδυναμική', 'Λιγότερη αντίσταση στον αέρα'],
  grip: ['Ανάρτηση', 'Κράτημα στις στροφές'],
  brakes: ['Φρένα', 'Μικρότερη απόσταση ακινητοποίησης'],
};
const decimal = (n) => n.toFixed(1).replace('.', ',');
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
    this.race = free && data?.race === true;
    this.values = free && data?.values ? parts(data.values) : readParts();
  }
  kit() { return setup(this.values, this.control, this.race); }
  name() { return this.race ? 'Race' : nameOf(this.values); }

  attach(car) {
    this.car = car;
    car.kit = this.kit();
  }
  label() {
    return this.name() + ' · ' + estimate(this.kit(), this.car?.tune || TUNES.plain).kmh + ' km/h';
  }
  show(sheets, from, driving = false) {
    const e = sheets.show('garage', from, `<div class="page"><div class="bench">
      <header><div><h2>Γκαράζ</h2><strong></strong></div>${drawing}</header>
      <div class="results" aria-live="polite">
        <div><span>Τελική</span><b></b> km/h</div>
        <div><span>0–100 km/h</span><b></b> δευτ.</div>
        <div><span>Φρενάρισμα από 50</span><b></b> μ.</div>
      </div>
      <p class="conditions">Εκτιμήσεις σε στεγνή ευθεία με αυτόματο κιβώτιο, χωρίς νίτρο.</p>
      <div class="chips presets" role="group" aria-label="Έτοιμες ρυθμίσεις">${[...Object.keys(PRESETS), ...(this.free ? ['Race'] : [])].map(name => `<button>${name}</button>`).join('')}</div>
      <div class="bench-tabs"><button aria-pressed="true">Επιδόσεις</button><button aria-pressed="false">Οδήγηση & χρώμα</button></div>
      <div class="bench-panel">
      ${Object.entries(labels).map(([k, [title, detail]]) => `<label class="part">
        <span>${title}<small>${detail}</small></span><input aria-label="${title}" type="range" min="0" max="5" step="1" name="${k}"><output></output>
      </label>`).join('')}
      </div>
      <div class="bench-panel" hidden>
        ${Object.entries(OPTIONS).map(([k, [title, options]]) => `<label class="config"><span>${title}</span><select name="${k}">${options.map(n => `<option>${n}</option>`).join('')}</select></label>`).join('')}
        <p class="conditions">Με [ και ] αλλάζεις σχέση στο χειροκίνητο. Για πλαγιολίσθηση δοκίμασε RWD, Drift και μόνο ABS. Με V βλέπεις το χρώμα από έξω.</p>
      </div>
      <p class="setup-tip"></p>
      <p class="saved" role="status"></p>
      <button class="done">${driving ? 'Πίσω στο ταξί' : 'Πίσω στην αρχική'} <span aria-hidden="true">→</span></button>
    </div></div>`);
    const buttons = e.querySelectorAll('.presets button'), sliders = e.querySelectorAll('input'), stats = e.querySelectorAll('.results b');
    const tabs = e.querySelectorAll('.bench-tabs button'), panels = e.querySelectorAll('.bench-panel'), choices = e.querySelectorAll('select');
    tabs.forEach((b, i) => b.onclick = () => tabs.forEach((tab, k) => {
      tab.setAttribute('aria-pressed', i === k);
      panels[k].hidden = i !== k;
    }));
    const paint = (save) => {
      const tune = this.car?.tune || TUNES.plain, kit = this.kit(), { kmh, seconds } = estimate(kit, tune);
      const bite = kit.brake * (this.car?.brakes ? PARTS.brakes : tune.brake);
      const stopping = (50 / 3.6) ** 2 / (2 * (9.2 * tyreGrip(kit, 0, false) * bite * (kit.aids === 2 ? .8 : 1) + .14));
      if (this.car) this.car.kit = kit;
      e.querySelector('header strong').textContent = this.name() + ' · ' + OPTIONS.drive[1][kit.drive] + ' · ' + motor(kit).name;
      e.querySelector('.taxi-side').style.color = PAINT[kit.paint] || '';
      e.querySelector('.setup-tip').textContent = this.race ? '7 σχέσεις  /  Κράτα Space μαζί με το γκάζι για νίτρο' : this.free ? 'Επίλεξε Race για 7η σχέση και νίτρο.' : 'Το Race και το νίτρο είναι διαθέσιμα στην ελεύθερη οδήγηση.';
      for (const select of choices) select.selectedIndex = kit[select.name];
      e.dataset.fast = kmh >= 170 ? '2' : kmh >= 130 ? '1' : '0';
      [kmh, decimal(seconds), decimal(stopping)].forEach((value, i) => stats[i].textContent = value);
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
        try { localStorage.setItem(this.store, JSON.stringify({ values, control, race })); } catch { this.saved = false; }
        this.onChange?.(this.label());
      }
      e.querySelector('.saved').textContent = this.saved === false ? 'Χωρίς αποθήκευση στον browser, οι αλλαγές ισχύουν μέχρι την ανανέωση.' : 'Οι αλλαγές ισχύουν αμέσως και αποθηκεύονται σε αυτόν τον browser.';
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
