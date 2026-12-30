// The menu of the game. In the street one button opens it, and Esc, and the cab stands meanwhile. On the first page it is behind «Ρυθμίσεις», with less in it.
// Whatever one sets once and then forgets belongs here and not over the street: there stands only what one needs while driving.
import { driver } from '../game/driver.js';
import { el, keyList } from './bits.js';
import { plainOne, ticket } from './pay.js';
import { CAN, turn, whole } from './whole.js';

const BEAT = 500; // milliseconds between two looks at what may have changed: the pictures a second, or a switch that has a key as well

/** Something that is on or off. key: does the same. now(): whether it is on. */
function toggle({ name, key, now, turn }, tell) {
  const b = el('button', 'switch', `<span>${name}${key ? ` <kbd class="for-keys">${key}</kbd>` : ''}</span><i></i>`);
  b.setAttribute('role', 'switch');
  b.tell = () => b.setAttribute('aria-checked', !!now());
  b.onclick = () => (turn(), tell());
  return b;
}
/** A line that leads to a page of its own: open(from). */
function leads(name, open) {
  const b = el('button', 'switch', `<span>${name}</span><svg viewBox="0 0 10 16" aria-hidden="true"><path d="M1.5 1.5 8 8l-6.5 6.5"/></svg>`);
  b.onclick = () => open(b);
  return b;
}
/** Who is at the wheel. Greek has a word for each of them, and the hands are others (game/driver.js). */
function who(hud) {
  const e = el('div', 'who', '<h3>Οδηγεί</h3><div class="chips" role="group" aria-label="Οδηγεί"><button>Ταξιτζής</button><button>Ταξιτζού</button></div>'), both = e.querySelectorAll('button');
  const tell = () => both.forEach((b, i) => b.setAttribute('aria-pressed', driver.woman === !!i));
  both.forEach((b, i) => (b.onclick = () => {
    if (driver.woman === !!i) return;
    driver.woman = !!i;
    tell();
    hud.onDriver?.(driver.woman);
  }));
  tell();
  return e;
}

function effects(mix) {
  const e = el('div', 'who mix-road', '<h3>Ήχοι δρόμου και κινητήρα</h3><div class="chips" role="group" aria-label="Ένταση εφέ"><button>Σίγαση</button><button>Χαμηλά</button><button>Κανονικά</button></div>');
  const levels = [0, .4, 1], buttons = e.querySelectorAll('button');
  const tell = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', mix.level === levels[i]));
  buttons.forEach((b, i) => b.onclick = () => { mix.level = levels[i]; tell(); });
  tell();
  return e;
}

export class Options {
  constructor(hud) {
    this.hud = hud;
  }
  /** What the game can switch while one drives, as for toggle() (main.js). */
  switches() {
    return [];
  }
  /** sheets: where it opens (sheet.js), out of the button `from`. street: what there is only at the wheel (game/shop.js), or nothing on the first page: can: what the server says to whoever could have a pass, shop(from): the page about it, news(from): what is new, unread: and they have not read it, top(from): the leaderboard, once the city has said who is on it, home(): back to the first page. */
  show(sheets, from, street) {
    const { hud } = this, e = sheets.show('options', from, `<div class="page"><h2>${street ? 'Μενού' : 'Ρυθμίσεις'}</h2></div>`), page = e.querySelector('.page');
    const full = CAN && { name: 'Πλήρης οθόνη', key: 'U', now: whole, turn: () => (hud.onUse?.('full screen'), void turn()) };
    const tell = () => (graphics.isConnected && hud.graphics.tell(graphics), all.forEach((b) => b.tell()));
    const graphics = hud.graphics.part(!!street, () => sheets.back()), all = [full, ...(street ? this.switches() : [])].filter(Boolean).map((s) => toggle(s, tell));
    if (street && hud.garage) page.append(leads('Γκαράζ <b>' + hud.garage.label() + '</b>', (b) => hud.garage.show(sheets, b, true)));
    if (street && hud.driving) {
      const name = hud.driving.free ? 'Πόλη & κάμερα' : 'Ώρα, καιρός & κάμερα';
      page.append(leads(name + ' <kbd>V</kbd>', (b) => hud.driving.show(sheets, b)));
      if (hud.patrol) page.append(leads('Τροχαία & κλήσεις', (b) => hud.patrol.show(sheets, b)));
      if (hud.driving.free) page.append(el('p', 'small', 'M για μεταφορά στον χάρτη, R για επαναφορά. Στο Race κράτα Space για νίτρο. Με [ και ] αλλάζεις σχέση στο χειροκίνητο.'));
      else page.append(el('p', 'small', 'Με πελάτη στο ταξί κράτα <kbd>Space</kbd> και μίλησε στα ελληνικά. Δοκίμασε «Πού πάμε;», «Πού στρίβω;» ή «Πόσο ακόμα;». Τα λόγια του πελάτη εμφανίζονται στα ελληνικά.'));
    }
    page.append(graphics, ...(hud.effects ? [effects(hud.effects)] : []), ...all, ...(street?.top ? [leads('Κατάταξη', street.top)] : []), ...(street ? [this.news(street)] : []), who(hud));
    if (street) this.road(e, page, street);
    tell();
    const beat = setInterval(tell, BEAT), stop = new AbortController();
    document.addEventListener('fullscreenchange', tell, { signal: stop.signal });
    sheets.gone = () => (clearInterval(beat), stop.abort());
    return e;
  }
  /** One line for what is new in the game, with a mark as long as they have not read it. */
  news({ news, unread }) {
    return leads(`Τα νέα${unread ? ' <b>Νέο</b>' : ''}`, news);
  }
  road(e, page, { can, shop, home }) {
    e.querySelector('.back').lastChild.textContent = 'Πίσω στο ταξί';
    if (!this.hud.driving?.free) page.append(keyList(!!this.hud.garage));
    if (can) {
      const offer = el('div', 'tickets one', ticket(plainOne(can)));
      offer.firstChild.onclick = () => shop(offer.firstChild);
      page.append(offer);
    }
    const b = el('button', 'home', 'Αρχική σελίδα');
    b.onclick = home;
    page.append(b, el('p', 'small', this.hud.driving?.free ? 'Η ελεύθερη οδήγηση δεν αλλάζει την αποθηκευμένη βάρδια.' : 'Η βάρδια σας μένει. Αν αργήσετε, ίσως βρείτε ουρά.'));
  }
}
