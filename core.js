// Shared helpers and storage. Everything stays in this browser's localStorage.
export const $ = i => document.getElementById(i);
export const DAY = 864e5;
export const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = (plus = 0) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + plus); return ymd(d); };
export const fday = t => new Date(t).toLocaleDateString('it-IT', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
export const shortDay = s => s === today() ? 'oggi' : s === today(1) ? 'domani' : s === today(-1) ? 'ieri' :
  parseDay(s).toLocaleDateString('it-IT', {weekday: 'short', day: 'numeric', month: 'short', ...(s.slice(0, 4) !== today().slice(0, 4) && {year: 'numeric'})});
export const ftime = t => new Date(t).toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'});
export const dec = n => String(n).replace('.', ',');

const str = v => typeof v === 'string' ? v : '';
const ts = (v, or) => Number.isFinite(v) && Math.abs(v) < 8e15 ? v : or;
const day = v => /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(parseDay(v)) ? v : '';
const rate = n => Number.isInteger(n) && n >= 0 && n <= 10 ? n : null;
const pos = n => Number.isFinite(n) && n >= 0 && n < 1e6 ? n : null;
const base = e => ({id: String(e.id || crypto.randomUUID()), updated: ts(e.updated, 0)});
export const ABC = ['a', 'b', 'feel', 'did', 'd'];
// One cleaner per kind of record: whatever is read or restored goes through it.
export const KINDS = {
  // Earlier versions kept a flow level: 1 was spotting, 2 and up a period day.
  cycle(e) {
    const o = {id: e.day, day: day(e.day), updated: ts(e.updated, 0), per: e.per === true || e.flow >= 2, sym: (Array.isArray(e.sym) ? e.sym : []).filter(s => typeof s === 'string'), note: str(e.note)};
    if (e.flow === 1 && !o.sym.includes('spotting')) o.sym.push('spotting');
    return o.day && (o.per || o.sym.length || o.note) ? o : null;
  },
  prefs: e => e.id === 'cycle' && e.len >= 15 && e.len <= 90 && e.per >= 1 && e.per <= 14 ? {id: 'cycle', updated: ts(e.updated, 0), len: Math.round(e.len), per: Math.round(e.per)} : null,
  entries(e) {
    if (ts(e.at, null) === null) return null;
    const o = {...base(e), at: e.at, updated: ts(e.updated, e.at), n: rate(e.n), n2: rate(e.n2)};
    for (const f of ABC) o[f] = str(e[f]);
    return o;
  },
  todos: e => str(e.text) ? {...base(e), text: e.text, due: day(e.due), star: e.star === true, rep: ['day', 'week', 'month'].includes(e.rep) ? e.rep : '',
    dom: Number.isInteger(e.dom) && e.dom > 0 && e.dom < 32 ? e.dom : null, done: ts(e.done, null), created: ts(e.created, 0)} : null,
  workouts: e => day(e.day) ? {...base(e), day: e.day, type: str(e.type), min: pos(e.min), km: pos(e.km), eff: rate(e.eff), note: str(e.note), created: ts(e.created, 0),
    ex: (Array.isArray(e.ex) ? e.ex : []).filter(x => x && str(x.name)).map(x => ({name: x.name, sets: pos(x.sets), reps: pos(x.reps), kg: pos(x.kg)}))} : null,
  // Money: movements, the budget, and the rules that sort movements into categories.
  fin: e => day(e.day) && Number.isFinite(e.amt) && e.amt && Math.abs(e.amt) < 1e8 ? {...base(e), day: e.day, amt: e.amt, op: str(e.op), det: str(e.det), bcat: str(e.bcat), note: str(e.note), cat: str(e.cat), src: ['cash', 'hand'].includes(e.src) ? e.src : 'bank'} : null,
  finset(e) {
    const cats = (Array.isArray(e.cats) ? e.cats : []).filter(c => c && str(c.id) && str(c.name)).map(c => ({id: c.id, name: c.name, icon: str(c.icon), kind: ['save', 'year'].includes(c.kind) ? c.kind : 'spend', budget: pos(c.budget) || 0}));
    return e.id === 'fin' && cats.length ? {id: 'fin', updated: ts(e.updated, 0), start: Number.isInteger(e.start) && e.start > 0 && e.start < 32 ? e.start : 27, cats} : null;
  },
  finrule: e => str(e.text).trim() && str(e.cat) ? {...base(e), text: e.text, cat: e.cat, on: e.on === 'bcat' ? 'bcat' : 'text', sign: e.sign === 'in' ? 'in' : 'out', cash: e.cash === true, mine: e.mine === true, n: Number.isFinite(e.n) ? e.n : 0} : null,
  notes: e => str(e.text) ? {...base(e), text: e.text, col: [0, 1, 2, 3].includes(e.col) ? e.col : 0, pin: e.pin === true, created: ts(e.created, 0)} : null,
};
const cleanAll = (k, a) => (Array.isArray(a) ? a : []).filter(e => e && typeof e === 'object').map(KINDS[k]).filter(Boolean);

// The diary keeps the key and shape it had before the other sections existed.
const K_ABC = 'abc-log-v1', K_MAIN = 'mmle-v1';
export const K_DRAFT = 'abc-log-draft', K_UI = 'mmle-draft';
const MAIN = ['todos', 'workouts', 'notes', 'cycle', 'prefs', 'fin', 'finset', 'finrule'];   // every kind but the diary
const pick = o => Object.fromEntries(MAIN.map(k => [k, o[k]]));
const EMPTY = {entries: [], todos: [], workouts: [], notes: [], cycle: [], prefs: [], fin: [], finset: [], finrule: [], lastBackup: 0};
export let data = EMPTY;
export let mem = false;
let onChange = () => {};
export const setOnChange = f => onChange = f;

export function warn(m) { $('warn').hidden = !m; $('warn').firstElementChild.textContent = m || ''; }
function read(key) {
  const raw = localStorage.getItem(key);
  if (!raw) return {};
  try { const o = JSON.parse(raw); if (!o || typeof o !== 'object') throw 0; return o; }
  catch {
    try { localStorage.setItem(key + '-damaged-' + Date.now(), raw); localStorage.removeItem(key); } catch {}
    warn('Non riesco a leggere una parte dei dati salvati. La copia danneggiata è rimasta su questo dispositivo. Ripristina l’ultimo backup.');
    return {};
  }
}
// Always re-read before changing, so two open windows don't overwrite each other.
export function load() {
  if (mem) return;
  try {
    const a = read(K_ABC), m = read(K_MAIN);
    data = {entries: cleanAll('entries', a.entries), lastBackup: ts(a.lastBackup, 0),
      ...Object.fromEntries(MAIN.map(k => [k, cleanAll(k, m[k])]))};
  } catch {
    mem = true;
    warn('Questo browser blocca il salvataggio dei dati: spariranno quando chiudi la pagina. Salva un backup prima di uscire, oppure usa una finestra normale (non in incognito).');
  }
}
export function store(change) {
  const next = {...data, ...change};
  if (!mem) {
    const old = {};
    try {
      for (const k of [K_ABC, K_MAIN]) old[k] = localStorage.getItem(k);
      if ('entries' in change || 'lastBackup' in change) localStorage.setItem(K_ABC, JSON.stringify({entries: next.entries, lastBackup: next.lastBackup}));
      if (MAIN.some(k => k in change)) localStorage.setItem(K_MAIN, JSON.stringify(pick(next)));
    } catch {
      try { for (const k in old) old[k] === null ? localStorage.removeItem(k) : localStorage.setItem(k, old[k]); } catch {}
      toast('Salvataggio non riuscito: la memoria è piena o bloccata. Non è cambiato nulla.');
      return false;
    }
  }
  data = next;
  onChange();
  return true;
}
export const find = (kind, id) => { load(); return data[kind].find(x => x.id === id); };
export const put = (kind, e) => { load(); return store({[kind]: [...data[kind].filter(x => x.id !== e.id), e]}); };
export function del(kind, id, msg) {
  const e = find(kind, id);
  if (!e || !store({[kind]: data[kind].filter(x => x.id !== id)})) return false;
  toast(msg, () => put(kind, e));
  return true;
}
export function wipe() {
  if (!store(EMPTY)) return false;
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(K_ABC + '-damaged-') || k.startsWith(K_MAIN + '-damaged-') || k === K_DRAFT || k === K_UI) localStorage.removeItem(k); } catch {}
  ui = {};
  return true;
}
export const exportAll = () => JSON.stringify({app: 'mmle', version: 2, exported: new Date().toISOString(), entries: data.entries, ...pick(data)}, null, 1);
// Returns how many records were added or replaced, -1 if this is not a backup, -2 if saving failed.
export function importAll(text) {
  let o; try { o = JSON.parse(text); } catch {}
  if (!o || !Object.keys(KINDS).some(k => Array.isArray(o[k]))) return -1;
  load();
  const change = {}; let n = 0;
  for (const k in KINDS) {
    const m = new Map(data[k].map(e => [e.id, e])); let c = 0;
    for (const e of cleanAll(k, o[k])) { const h = m.get(e.id); if (!h || e.updated > h.updated) { m.set(e.id, e); c++; } }
    if (c) { change[k] = [...m.values()]; n += c; }
  }
  return !n || store(change) ? n : -2;
}

// Unsaved text in the new sections survives closing the app.
let ui = {}; try { ui = JSON.parse(localStorage.getItem(K_UI)) || {}; } catch {}
export const draft = k => ui[k];
export function keepDraft(k, v) { ui[k] = v; try { localStorage.setItem(K_UI, JSON.stringify(ui)); } catch {} }

let timer, undo;
export function toast(m, u) {
  clearTimeout(timer); undo = u || null;
  $('toast').hidden = false; $('toast').firstElementChild.textContent = m; $('toast').lastElementChild.hidden = !u;
  timer = setTimeout(() => $('toast').hidden = true, u ? 9000 : 5000);
}
$('toast').lastElementChild.onclick = () => { $('toast').hidden = true; undo?.(); };
$('toast').firstElementChild.onclick = () => $('toast').hidden = true;

export async function saveFile(filename, text, type) {
  try {
    // On phones the share sheet is the reliable way to keep a file from an installed app.
    const f = new File([text], filename, {type});
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [f]})) try { await navigator.share({files: [f]}); return true; } catch (e) { if (e.name === 'AbortError') { toast('Non salvato'); return false; } }
    const u = URL.createObjectURL(f), a = document.createElement('a');
    a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
    return true;
  } catch { toast('Qui non si possono salvare file. Usa il pulsante Copia e incolla in una nota privata.'); return false; }
}
export async function copy(t, m) { try { await navigator.clipboard.writeText(t); toast(m); } catch { toast('Questo browser ha bloccato la copia'); } }
export const scale = (el, get, set) => {
  el.innerHTML = Array.from({length: 11}, (_, i) => `<button type="button" data-n="${i}">${i}</button>`).join('');
  const mark = () => { for (const b of el.children) b.setAttribute('aria-pressed', get() === +b.dataset.n); };
  el.onclick = e => { const n = e.target.dataset.n; if (n === undefined) return; set(get() === +n ? null : +n); mark(); };
  return mark;
};
export const go = v => { if (location.hash.slice(1) === v) dispatchEvent(new Event('hashchange')); else location.hash = v; scrollTo(0, 0); };
