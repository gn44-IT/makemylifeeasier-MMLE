// Budget and expenses. This file holds no personal amounts, names or shops:
// budgets and sorting rules come from the user's own private file, or are set in the app.
import {$, esc, data, load, store, put, del, find, toast, today, parseDay, ymd, go, importAll, DAY} from './core.js';
import {rows, movements} from './xlsx.js';

const PRESET = [['casa', '🏠', 'Casa'], ['spesa', '🛒', 'Supermercato'], ['salute', '🩺', 'Salute'], ['fuori', '🍽️', 'Ristoranti e bar'], ['shop', '🛍️', 'Shopping'], ['auto', '🚗', 'Auto e trasporti'],
  ['svago', '🎭', 'Svago'], ['altro', '🧾', 'Altro'], ['risp', '🐷', 'Risparmi', 'save'], ['viaggi', '✈️', 'Viaggi', 'year']].map(([id, icon, name, kind = 'spend']) => ({id, icon, name, kind, budget: 0}));
// Where a movement can go besides the budget categories.
const TODO = {id: 'todo', icon: '❓', name: 'Da sistemare', kind: 'spend', budget: 0};
const OUT = [{id: 'stip', icon: '💼', name: 'Stipendio'}, {id: 'in', icon: '💶', name: 'Altre entrate'}, {id: 'x', icon: '🚫', name: 'Non contare'}];
const eur = (n, d = 2) => n.toLocaleString('it-IT', {minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always'}) + ' €';
const short = n => eur(n, Math.abs(n % 1) < .005 ? 0 : 2);
const num = s => { const t = String(s).trim().replace(/\s|€/g, ''), n = +(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return t && Number.isFinite(n) && n >= 0 && n < 1e6 ? Math.round(n * 100) / 100 : null; };
const set = () => data.finset[0] || {id: 'fin', updated: 0, start: 27, cats: PRESET};
const st = {per: null, cat: null, tx: null, form: false, round: false};

// --- PIN. A screen lock for this section: only a salted hash is kept, and it never goes into a backup.
const K_PIN = 'mmle-pin';
let open = false, back = '', hiddenAt = 0, first = '';
const pin = () => { try { return JSON.parse(localStorage.getItem(K_PIN)); } catch { return null; } };
const savePin = o => { try { localStorage.setItem(K_PIN, JSON.stringify(o)); return true; } catch { toast('Non riesco a salvare il PIN su questo browser'); return false; } };
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
async function hash(p, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(p), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 2e5}, k, 256));
}
// Backups contain this section in clear, so they ask for the PIN too.
export function guard() {
  if (open || !pin()) return true;
  back = 'backup'; go('finanze'); toast('Il backup contiene anche le finanze: prima scrivi il PIN');
  return false;
}
export function lock() { open = false; first = ''; Object.assign(st, {per: null, cat: null, tx: null, form: false, round: false}); $('fMsg').textContent = ''; $('fPin').value = ''; $('fForget').hidden = false; $('fErase').hidden = true; render(); }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now(); else if (open && Date.now() - hiddenAt > 3 * 6e4) lock();
});
$('fLock').onsubmit = async e => {
  e.preventDefault();
  const v = $('fPin').value, p = pin(), say = m => { $('fMsg').textContent = m; $('fPin').value = ''; $('fPin').focus(); };
  if (!/^\d{4,8}$/.test(v)) return say('Il PIN ha da 4 a 8 cifre.');
  if (!p) {
    if (!first) { first = v; render(); return say('Scrivilo di nuovo per conferma.'); }
    if (first !== v) { first = ''; render(); return say('I due PIN sono diversi. Ricomincia.'); }
    const salt = crypto.randomUUID();
    if (!savePin({salt, hash: await hash(v, salt), bad: 0, until: 0})) return;
  } else {
    const wait = Math.ceil((p.until - Date.now()) / 1000);
    if (wait > 0) return say(`Troppi tentativi. Riprova tra ${wait} secondi.`);
    if (await hash(v, p.salt) !== p.hash) { const bad = p.bad + 1; savePin({...p, bad, until: bad % 5 ? 0 : Date.now() + 3e4 * bad / 5}); return say('PIN sbagliato.'); }
    savePin({...p, bad: 0, until: 0});
  }
  open = true; first = ''; $('fPin').value = ''; $('fMsg').textContent = ''; render();
  if (back) { const b = back; back = ''; go(b); }
};
$('fForget').onclick = () => { $('fForget').hidden = true; $('fErase').hidden = false; };
$('fEraseNo').onclick = () => { $('fForget').hidden = false; $('fErase').hidden = true; };
$('fEraseYes').onclick = () => { load(); if (!store({fin: [], finset: [], finrule: []})) return; localStorage.removeItem(K_PIN); lock(); toast('Finanze e PIN eliminati. Il resto dell’app è rimasto.'); };
$('fLockNow').onclick = () => lock();
$('fNewPin').onclick = () => { localStorage.removeItem(K_PIN); lock(); };

// --- Sorting movements into categories. Worked out each time, so a new rule also applies to the past.
const norm = s => s.toLowerCase().replace(/\s+/g, ' ');
// Last resort, also without a budget file: common words in the category given by the bank.
const GUESS = [[/stipend/, 'stip', 1], [/supermercat|alimentar/, 'spesa'], [/ristorant/, 'fuori'], [/farmac|medic|clinic/, 'salute'], [/viagg|vacanz|treno|aereo/, 'viaggi'], [/carburant|veicol|trasport|parchegg/, 'auto'],
  [/spettacol|musei|sport/, 'svago'], [/abbigliament|tempo libero|tecnolog|informatic|arredament|regal|libri/, 'shop'], [/investiment|risparmi/, 'risp'], [/utenz|energia|affitt|mutu/, 'casa'], [/impost|tass|commission/, 'altro']];
const guess = (t, b, ids) => GUESS.find(([re, c, pay]) => !!pay === t.amt > 0 && ids.has(c) && re.test(b))?.[1];
let memo = {};
function sorted() {
  if (memo.fin === data.fin && memo.rule === data.finrule && memo.set === data.finset) return memo.out;
  const ids = new Set([...set().cats, TODO, ...OUT].map(c => c.id));
  const rules = data.finrule.filter(r => ids.has(r.cat)).sort((a, b) => b.mine - a.mine || (a.mine ? b.updated - a.updated : a.n - b.n)).map(r => ({...r, text: norm(r.text)}));
  const out = data.fin.map(t => {
    if (t.cat && ids.has(t.cat)) return {...t, c: t.cat};
    const all = norm(t.op + ' ' + t.det), b = norm(t.bcat);
    const r = rules.find(r => (r.sign === 'in') === t.amt > 0 && (r.on === 'bcat' ? b === r.text : all.includes(r.text)));
    return {...t, c: r ? r.cat : guess(t, b, ids) || (t.amt > 0 ? 'in' : 'todo'), cash: !!r?.cash};
  }).sort((x, y) => x.day < y.day ? 1 : x.day > y.day ? -1 : 0);
  memo = {fin: data.fin, rule: data.finrule, set: data.finset, out};
  return out;
}
// The month runs from payday to the day before the next one. Without a salary near the usual day, the usual day counts.
function startOf(y, m) {
  const d = new Date(y, m, 1, 12), last = new Date(y, m + 1, 0).getDate(), s = Math.min(set().start, last), k = ymd(d).slice(0, 8);
  const pays = sorted().filter(t => t.c === 'stip' && t.day.startsWith(k) && Math.abs(+t.day.slice(8) - s) <= 7).map(t => t.day);
  return pays.length ? pays.reduce((a, b) => a < b ? a : b) : k + String(s).padStart(2, '0');
}
// Month i counts from year 0; it is named after the calendar month it ends in, when payday is late in the month.
const shift = () => set().start > 15 ? 1 : 0;
function period(i) {
  const at = j => { const n = j - shift(); return startOf(Math.floor(n / 12), (n % 12 + 12) % 12); };
  const from = at(i), d = parseDay(at(i + 1)); d.setDate(d.getDate() - 1);
  return {i, from, to: ymd(d), year: Math.floor(i / 12), name: new Date(Math.floor(i / 12), i % 12, 1).toLocaleDateString('it-IT', {month: 'long', year: 'numeric'})};
}
function current(day = today()) {
  const d = parseDay(day); let i = d.getFullYear() * 12 + d.getMonth() + 1;
  while (period(i).from > day) i--;
  return i;
}
const inside = (p, l = sorted()) => l.filter(t => t.day >= p.from && t.day <= p.to);
const sum = l => Math.round(l.reduce((s, t) => s + t.amt, 0) * 100) / 100;
// Cash written by hand explains part of what was withdrawn, so it is not counted twice.
function spent(l, id) {
  const m = l.filter(t => t.c === id), cash = -sum(m.filter(t => t.cash)), hand = -sum(l.filter(t => t.src === 'cash' && t.c !== 'x'));
  return Math.round((-sum(m.filter(t => !t.cash)) + Math.max(0, cash - (cash ? hand : 0))) * 100) / 100;
}
function label(t) {
  const shop = /pos estero|^$/i.test(t.op) && /presso (.+?)(?: \(ctv|$)/i.exec(t.det);
  return (shop ? shop[1] : t.op).replace(/^bonifico (?:istantaneo )?(?:da voi )?disposto a favore di /i, 'Bonifico a ').replace(/^addebito diretto disposto a favore di /i, '').replace(/ mandato .*$/i, '') || 'Movimento';
}
const dm = d => parseDay(d).toLocaleDateString('it-IT', {day: 'numeric', month: 'short'});

// --- Drawing
const options = sel => [...(sel === 'todo' ? [TODO] : []), ...set().cats, ...OUT].map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.icon + ' ' + c.name)}</option>`).join('');
function txRow(t) {
  const name = t.note || label(t);
  return `<li class="ftx"><button class="plain" data-ftx="${esc(t.id)}" aria-expanded="${st.tx === t.id}"><span>${esc(name)}<small>${dm(t.day)}${t.src === 'bank' ? '' : t.src === 'cash' ? ', contanti' : ', segnata a mano'}</small></span><b>${eur(-t.amt).replace(/^-/, '+')}</b></button>
  ${st.tx !== t.id ? '' : `<div class="fed"><label for="fSel">Categoria</label><select id="fSel">${options(t.c)}</select>
   ${t.src === 'bank' ? `<label for="fLike">Per ricordarla, usa questa parola</label><input id="fLike" value="${esc(name.replace(/^bonifico a /i, '').split(/[*\d]/)[0].trim().toLowerCase() || name.toLowerCase())}">` : ''}
   <div class="row"><button class="main" data-fone="${esc(t.id)}">Solo questo</button>${t.src === 'bank' ? `<button data-fall="${esc(t.id)}">Questo e tutti i simili</button>` : `<button data-fdel="${esc(t.id)}">Elimina</button>`}</div></div>`}</li>`;
}
// The bank saves the change of every card payment with a row of its own: shown as one row that opens.
const isRound = t => t.src === 'bank' && /^arrotondamento/i.test(t.op);
function txRows(l) {
  const r = l.filter(isRound); if (r.length < 2) return l.map(txRow).join('');
  return `<li class="ftx"><button class="plain" data-fround="1" aria-expanded="${st.round}"><span>🐷 Arrotondamenti del mese<small>${r.length} movimenti, tocca per ${st.round ? 'chiuderli' : 'vederli'}</small></span><b>${eur(-sum(r)).replace(/^-/, '+')}</b></button>${st.round ? `<ul class="fsub">${r.map(txRow).join('')}</ul>` : ''}</li>` + l.filter(t => !isRound(t)).map(txRow).join('');
}
function bar(c, l, used, budget) {
  const k = budget ? used / budget : used > 0 ? 2 : 0, save = c.kind === 'save', left = Math.round((budget - used) * 100) / 100;
  const cls = save || k === 1 ? 'ok' : k > 1 ? 'over' : k >= .8 ? 'near' : 'ok', on = st.cat === c.id;
  const say = !budget ? (used ? 'nessun budget' : '') : save ? (left > 0 ? `mancano ${short(left)}` : 'fatto') : left < 0 ? `superato di ${short(-left)}` : left === 0 ? 'usato tutto' : k >= .8 ? `quasi finito, restano ${short(left)}` : `restano ${short(left)}`;
  const mine = l.filter(t => t.c === c.id);
  return `<li class="fcat ${cls}"><button class="plain" data-fcat="${esc(c.id)}" aria-expanded="${on}"><span class="top"><b>${esc(c.icon)} ${esc(c.name)}</b><span>${short(used)}${budget ? ' di ' + short(budget) : ''}</span></span>
  <i aria-hidden="true"><u style="width:${Math.min(100, Math.max(0, k * 100))}%"></u></i><small>${say}</small></button>${on ? `<ul>${txRows(mine.slice(0, 300)) || '<li>Nessun movimento.</li>'}</ul>` : ''}</li>`;
}
export function home() {
  if (!open) return '<p>Protette dal PIN.</p>';
  const p = period(current()), l = inside(p), c = set().cats.filter(c => c.kind === 'spend'), b = c.reduce((s, x) => s + x.budget, 0);
  if (!b) return '<p>Budget ancora da impostare.</p>';
  const left = b - [...c, TODO].reduce((s, x) => s + spent(l, x.id), 0);
  return `<p style="font-weight:800">${left < 0 ? 'Budget superato di ' + eur(-left, 0) : 'Restano ' + eur(left, 0)}</p>`;
}
export function render() {
  const has = !!pin();
  $('fLock').hidden = open; $('fMain').hidden = !open; $('hFin').innerHTML = home();
  if (!open) {
    $('fLockT').textContent = has ? 'Scrivi il PIN' : first ? 'Ripeti il PIN' : 'Scegli un PIN'; $('fLockP').hidden = has; $('fForgetBox').hidden = !has;
    for (const i of ['fTop', 'fTodo', 'fBars', 'fOther', 'fSetup']) $(i).innerHTML = '';
    return;
  }
  const now = current(), i = Math.min(st.per ?? now, now), p = period(i), all = sorted(), l = inside(p, all), cats = set().cats, by = k => cats.filter(c => c.kind === k);
  const budget = by('spend').reduce((s, c) => s + c.budget, 0), used = [...by('spend'), TODO].reduce((s, c) => s + spent(l, c.id), 0), left = budget - used;
  const days = Math.round((parseDay(p.to) - parseDay(today())) / DAY) + 1, pay = sum(l.filter(t => t.c === 'stip')), extra = sum(l.filter(t => t.c === 'in'));
  const year = all.filter(t => t.day >= period(p.year * 12).from && t.day <= period(p.year * 12 + 11).to), todo = l.filter(t => t.c === 'todo'), oldest = all.at(-1)?.day;
  $('fTop').innerHTML = `<div class="top fnav"><button data-fper="${i - 1}" aria-label="Mese precedente"${!oldest || p.from <= oldest ? ' disabled' : ''}>‹</button><div><b>${p.name}</b><small>${dm(p.from)} – ${dm(p.to)}</small></div><button data-fper="${i + 1}" aria-label="Mese successivo"${i >= now ? ' disabled' : ''}>›</button></div>
   ${budget ? `<p class="fbig">${eur(Math.abs(left), 0)}</p><p>${left < 0 ? 'oltre il budget' : i === now ? `da spendere, circa ${eur(Math.max(0, left / days), 0)} al giorno per ${days === 1 ? '1 giorno' : days + ' giorni'}` : 'avanzati'}</p>` : '<p style="font-weight:800">Il budget non c’è ancora.</p>'}
   ${pay || extra ? `<p>${pay ? `Stipendio ${eur(pay)}` : ''}${pay && extra ? ', ' : ''}${extra ? `altre entrate ${eur(extra)}` : ''}</p>` : ''}`;
  // Without sorting rules many movements end up here: ask for the budget file first, and keep the list closed.
  const bare = !data.finrule.length, nTodo = todo.length - Math.max(0, todo.filter(isRound).length - 1);
  $('fMiss').hidden = !bare;
  $('fTodo').innerHTML = !todo.length ? '' : bare ? `<details${$('fTodo').querySelector('details')?.open ? ' open' : ''}><summary class="gh">Da sistemare (${nTodo})</summary><ul>${txRows(todo)}</ul></details>` :
    `<h2>Da sistemare (${nTodo})</h2><p>Non so in che categoria metterli. Tocca un movimento per sceglierla.</p><ul>${txRows(todo)}</ul>`;
  $('fBars').innerHTML = `<h2>Spese del mese</h2><ul>${by('spend').map(c => bar(c, l, spent(l, c.id), c.budget)).join('')}</ul>`;
  const sec = (h, x) => x ? `<h2 class="gh">${h}</h2><ul>${x}</ul>` : '', rest = id => l.filter(t => t.c === id);
  $('fOther').innerHTML = sec('Messi da parte', by('save').map(c => bar(c, l, spent(l, c.id), c.budget)).join('')) +
    sec('Spese dell’anno ' + p.year, by('year').map(c => bar(c, year, spent(year, c.id), c.budget)).join('')) +
    (l.some(t => OUT.some(c => c.id === t.c)) ? `<details${$('fOther').querySelector('details')?.open ? ' open' : ''}><summary class="gh">Entrate e movimenti non contati</summary><ul>${OUT.flatMap(c => rest(c.id)).map(txRow).join('')}</ul></details>` : '');
  if (!$('fSetup').contains(document.activeElement)) $('fSetup').innerHTML = cats.map(c => `<label class="fset"><span>${esc(c.icon)} ${esc(c.name)}${c.kind === 'year' ? ' <small>all’anno</small>' : ''}</span><input inputmode="decimal" data-fb="${esc(c.id)}" value="${esc(c.budget ? String(c.budget).replace('.', ',') : '')}" placeholder="0"></label>`).join('') +
    `<label class="fset"><span>📅 Giorno dello stipendio</span><input inputmode="numeric" data-fb="" value="${set().start}"></label>`;
  $('fAdd').hidden = !st.form; $('fAddBtn').setAttribute('aria-expanded', st.form);
  const sel = $('fCat').value; $('fCat').innerHTML = cats.map(c => `<option value="${esc(c.id)}">${esc(c.icon + ' ' + c.name)}</option>`).join(''); if (sel) $('fCat').value = sel;
}
export const reset = () => { try { localStorage.removeItem(K_PIN); } catch {} lock(); };

// --- Actions
$('v-finanze').addEventListener('click', e => {
  const s = e.target.closest('button')?.dataset; if (!s) return;
  if (s.fper) { st.per = +s.fper; st.cat = st.tx = null; render(); }
  else if (s.fcat) { st.cat = st.cat === s.fcat ? null : s.fcat; st.tx = null; render(); }
  else if (s.fround) { st.round = !st.round; st.tx = null; render(); }
  else if (s.ftx) { st.tx = st.tx === s.ftx ? null : s.ftx; render(); }
  else if (s.fdel) { st.tx = null; del('fin', s.fdel, 'Spesa eliminata'); }
  else if (s.fone) { const t = find('fin', s.fone), cat = $('fSel').value; if (t && cat !== 'todo') { st.tx = null; if (put('fin', {...t, cat, updated: Date.now()})) toast('Categoria salvata', () => put('fin', {...t, updated: Date.now()})); } else toast('Prima scegli una categoria'); }
  else if (s.fall) {
    const t = find('fin', s.fall), cat = $('fSel').value, text = norm($('fLike').value.trim());
    if (!t || cat === 'todo') return toast('Prima scegli una categoria');
    if (text.length < 3 || !norm(t.op + ' ' + t.det).includes(text)) { toast('Scrivi una parola che c’è nel movimento, di almeno 3 lettere'); $('fLike').focus(); return; }
    const was = {fin: data.fin, finrule: data.finrule}, sign = t.amt > 0 ? 'in' : 'out', id = 'mine:' + sign + ':' + text, now = Date.now();
    st.tx = null;
    if (store({finrule: [...data.finrule.filter(r => r.id !== id), {id, updated: now, text, on: 'text', cat, sign, cash: false, mine: true, n: 0}], fin: data.fin.map(x => x.id === t.id && x.cat ? {...x, cat: '', updated: now} : x)}))
      toast('Fatto: vale anche per i prossimi', () => store(was));
  }
});
$('fAddBtn').onclick = () => { st.form = !st.form; if (st.form) $('fDay').value = today(); render(); if (st.form) $('fAmt').focus(); };
$('fAdd').onsubmit = e => {
  e.preventDefault(); const n = num($('fAmt').value), day = $('fDay').value || today();
  if (!n) { toast('Scrivi quanto hai speso'); $('fAmt').focus(); return; }
  if (!put('fin', {id: crypto.randomUUID(), updated: Date.now(), day, amt: -n, op: '', det: '', bcat: '', note: $('fNote').value.trim(), cat: $('fCat').value, src: $('fCash').checked ? 'cash' : 'hand'})) return;
  $('fAmt').value = $('fNote').value = ''; st.form = false; render(); toast('Spesa segnata');
};
$('fSetup').onchange = e => {
  const id = e.target.dataset.fb, n = e.target.value.trim() ? num(e.target.value) : 0, s = set(); if (id === undefined) return;
  if (n === null || (!id && (n < 1 || n > 31 || n % 1))) { toast(id ? 'Qui serve un importo' : 'Scrivi un giorno da 1 a 31'); return; }
  if (put('finset', id ? {...s, updated: Date.now(), cats: s.cats.map(c => c.id === id ? {...c, budget: n} : c)} : {...s, updated: Date.now(), start: n})) toast('Budget salvato');
};
$('fImp').onchange = async () => {
  const f = $('fImp').files[0]; if (!f) return;
  let n = -1; try { n = importAll(await f.text()); } catch {}
  $('fImp').value = '';
  if (n === -2) return;
  toast(n < 0 || !data.finrule.length ? 'Questo non è il file del budget' : 'Budget importato: i movimenti sono divisi per categoria');
};
async function sha(s) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).slice(0, 24); }
$('fFile').onchange = async () => {
  const f = $('fFile').files[0]; if (!f) return;
  let m = null; try { m = movements(await rows(await f.arrayBuffer())); } catch {}
  $('fFile').value = '';
  if (!m || !m.list.length) return toast(m?.pending ? 'Questi movimenti sono ancora in sospeso: riprova tra qualche giorno' : 'Non trovo i movimenti in questo file. Serve l’Excel (.xlsx) della lista movimenti.');
  const ids = await Promise.all(m.list.map(t => sha(t.key)));
  load();
  const have = new Set(data.fin.map(t => t.id)), now = Date.now(), gone = new Set(), fresh = [];
  m.list.forEach(({key, ...t}, i) => {
    if (have.has(ids[i])) return;
    // A card payment already written by hand gives way to the bank's own line, and passes on its category.
    const h = data.fin.find(x => x.src === 'hand' && !gone.has(x.id) && x.amt === t.amt && Math.abs(parseDay(x.day) - parseDay(t.day)) < 5.5 * DAY);
    if (h) gone.add(h.id);
    fresh.push({id: ids[i], updated: now, ...t, note: h?.note || '', cat: h?.cat || '', src: 'bank'});
  });
  if (fresh.length && !store({fin: [...data.fin.filter(t => !gone.has(t.id)), ...fresh]})) return;
  st.per = null; render();
  toast((fresh.length ? fresh.length === 1 ? '1 movimento aggiunto' : fresh.length + ' movimenti aggiunti' : 'Questi movimenti c’erano già tutti') + (m.pending ? `. ${m.pending} ancora in sospeso: ${m.pending === 1 ? 'arriverà' : 'arriveranno'} col prossimo file` : ''));
};
