// Period tracker. One record per day; predictions are plain averages of past cycles.
import {$, esc, data, load, put, store, find, toast, saveFile, today, ymd, parseDay, shortDay, dec} from './core.js';
const SYM = ['crampi', 'mal di testa', 'mal di schiena', 'gonfiore', 'seno sensibile', 'acne', 'stanchezza', 'nausea', 'insonnia', 'più fame', 'spotting'];
const MOOD = ['calma', 'energia', 'sbalzi d’umore', 'irritabilità', 'tristezza', 'ansia'];
const AVG = 6, MIN = 15, MAX = 90;
let sel = today(), month = sel.slice(0, 7), seen = sel;

const plus = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d); };
const diff = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
const mean = a => Math.round(a.reduce((s, x) => s + x, 0) / a.length);

// Groups logged days into periods: up to 2 unlogged days don't split one.
export function analyse(days, prefs, now) {
  const fl = days.filter(d => d.per && d.day <= now).map(d => d.day).sort(), ps = [];
  for (const d of fl) { const p = ps[ps.length - 1]; if (p && diff(p.end, d) <= 3) p.end = d; else ps.push({start: d, end: d}); }
  const cycles = ps.slice(1).map((p, i) => ({start: ps[i].start, len: diff(ps[i].start, p.start), per: diff(ps[i].start, ps[i].end) + 1}));
  const ok = cycles.filter(c => c.len >= MIN && c.len <= MAX).slice(-AVG);
  const last = ps[ps.length - 1], done = ps.filter(p => diff(p.end, now) > 3).slice(-AVG);
  const len = ok.length ? mean(ok.map(c => c.len)) : prefs.len, per = done.length ? mean(done.map(p => diff(p.start, p.end) + 1)) : prefs.per;
  const r = {periods: ps, cycles, used: ok.length, len, per, last, next: null, day: null, est: new Set()};
  if (!last) return r;
  r.day = diff(last.start, now) + 1;
  if (r.day > MAX) return r;
  r.next = plus(last.start, len);
  if (diff(last.end, now) <= 1) for (let i = 0; i < per; i++) r.est.add(plus(last.start, i));
  for (let c = 0; c < 6; c++) for (let i = 0; i < per; i++) r.est.add(plus(r.next, c * len + i));
  for (const d of [...r.est]) if (d < now) r.est.delete(d);
  return r;
}
const prefs = () => data.prefs.find(p => p.id === 'cycle') || {len: 28, per: 5};
const an = () => analyse(data.cycle, prefs(), today());
const gg = n => n + (n === 1 ? ' giorno' : ' giorni');
function status(a) {
  if (!a.last) return ['Nessun ciclo registrato', 'Segna i giorni di mestruazione per vedere le stime.'];
  if (!a.next) return ['Ultime mestruazioni: ' + shortDay(a.last.start), 'È passato molto tempo: segna le prossime per riavere le stime.'];
  const d = diff(today(), a.next);
  return ['Giorno ' + a.day + ' del ciclo', d > 1 ? `Prossime mestruazioni tra ${gg(d)}, ${shortDay(a.next)} (stima)` : d === 1 ? 'Prossime mestruazioni domani (stima)' : d === 0 ? 'Mestruazioni previste oggi (stima)' : `${gg(-d)} oltre la data stimata`];
}
export const home = () => { const [h, p] = status(an()); return `<p style="font-weight:800">${h}</p><p>${p}</p>`; };

// The reminder lives in the phone's calendar: a closed web app can't notify reliably by itself.
const BEFORE = 4, TITLE = 'Promemoria: mancano 4 giorni';
export function reminder(next, now = new Date()) {
  if (!next) return null;
  const d = plus(next, -BEFORE), at = parseDay(d); at.setHours(9);
  if (at <= now) return null;
  const k = d.replaceAll('-', ''), from = k + 'T090000', to = k + 'T091500';
  return {day: d, url: 'https://calendar.google.com/calendar/render?' + new URLSearchParams({action: 'TEMPLATE', text: TITLE, dates: from + '/' + to}),
    ics: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mmle//IT', 'BEGIN:VEVENT', 'UID:' + k + '-promemoria@mmle', 'DTSTAMP:' + now.toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART:' + from, 'DTEND:' + to, 'SUMMARY:' + TITLE,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + TITLE, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')};
}

function save(change) {
  load();
  const e = {id: sel, day: sel, per: false, sym: [], note: '', ...find('cycle', sel), ...change, updated: Date.now()};
  return e.per || e.sym.length || e.note.trim() ? put('cycle', e) : store({cycle: data.cycle.filter(x => x.id !== sel)});
}
function calendar(a) {
  const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate(), by = new Map(data.cycle.map(d => [d.day, d])), t = today();
  $('cMonth').textContent = first.toLocaleDateString('it-IT', {month: 'long', year: 'numeric'});
  $('cGrid').innerHTML = 'LMMGVSD'.split('').map(l => `<b aria-hidden="true">${l}</b>`).join('') + Array.from({length: n}, (_, i) => {
    const d = month + '-' + String(i + 1).padStart(2, '0'), e = by.get(d), est = a.est.has(d) && !e?.per;
    const say = [parseDay(d).toLocaleDateString('it-IT', {day: 'numeric', month: 'long'}), e?.per ? 'mestruazioni' : '', est ? 'mestruazioni stimate' : '', e && (e.sym.length || e.note) ? 'con sintomi o note' : ''].filter(Boolean).join(', ');
    return `<button type="button" data-cd="${d}" aria-label="${say}" aria-pressed="${d === sel}" ${d > t ? 'disabled' : ''} class="${e?.per ? 'per' : ''}${est ? ' est' : ''}${d === t ? ' now' : ''}"${i ? '' : ` style="grid-column:${(first.getDay() + 6) % 7 + 1}"`}>${i + 1}${e && (e.sym.length || e.note) ? '<i></i>' : ''}</button>`;
  }).join('');
}
function dayForm() {
  const e = data.cycle.find(x => x.id === sel), sy = e?.sym || [];
  $('cDay').textContent = shortDay(sel)[0].toUpperCase() + shortDay(sel).slice(1);
  $('cPerB').setAttribute('aria-pressed', !!e?.per);
  for (const b of document.querySelectorAll('[data-sym]')) b.setAttribute('aria-pressed', sy.includes(b.dataset.sym));
  if (document.activeElement !== $('cNote') || $('cNote').dataset.day !== sel) { $('cNote').value = e?.note || ''; $('cNote').dataset.day = sel; }
}
export function render() {
  const t = today(); if (t !== seen) { if (sel === seen) { sel = t; month = t.slice(0, 7); } seen = t; }   // open overnight
  const a = an(), [h, p] = status(a), pr = prefs();
  $('cHead').textContent = h; $('cNext').textContent = p;
  calendar(a); dayForm();
  const rem = reminder(a.next); $('cRem').hidden = !rem;
  $('cRemT').textContent = rem ? `Avviso ${BEFORE} giorni prima delle prossime mestruazioni stimate: ${shortDay(rem.day)}, ore 9.` : a.next ? `Per le date stimate ora è tardi per un avviso ${BEFORE} giorni prima. Segna le prossime mestruazioni e qui comparirà il nuovo promemoria.` : 'Segna le mestruazioni sul calendario e qui potrai aggiungere un avviso 4 giorni prima delle prossime.';
  if (rem) $('cGoo').href = rem.url;
  const cs = a.cycles.slice(-6).reverse(), top = Math.max(...cs.map(c => c.len), 1);
  $('cStats').innerHTML = (a.last ? `<div class="two" style="max-width:420px"><div><b class="num">${a.len}</b>giorni di ciclo${a.used ? ', in media' : ', valore abituale'}</div><div><b class="num">${a.per}</b>giorni di mestruazioni</div></div>` : '') +
    (cs.length ? `<h2 class="gh">Ultimi cicli</h2>${cs.map(c => `<div class="bar"><span>${parseDay(c.start).toLocaleDateString('it-IT', {day: 'numeric', month: 'short', year: 'numeric'})}</span><div><i style="width:${c.len / top * 100}%"><u style="width:${Math.min(100, c.per / c.len * 100)}%"></u></i></div><b>${dec(c.len)}</b></div>`).join('')}<p style="font-size:14px;color:var(--soft);margin-top:8px">In rosa intenso i giorni di mestruazioni.${a.cycles.slice(-6).some(c => c.len < MIN || c.len > MAX) ? ` I cicli sotto i ${MIN} o sopra i ${MAX} giorni non entrano nella media.` : ''}</p>` : '');
  if (!$('cPrefs').contains(document.activeElement)) { $('cLen').value = pr.len; $('cPer').value = pr.per; }
}
export const reset = () => { sel = today(); month = sel.slice(0, 7); delete $('cNote').dataset.day; };

const chips = l => l.map(s => `<button type="button" data-sym="${s}">${s}</button>`).join('');
$('cSym').innerHTML = chips(SYM); $('cMood').innerHTML = chips(MOOD);
$('cGrid').onclick = e => { const d = e.target.closest('[data-cd]')?.dataset.cd; if (d && d <= today()) { sel = d; render(); } };
const shift = n => { const [y, m] = month.split('-').map(Number); month = ymd(new Date(y, m - 1 + n, 1)).slice(0, 7); render(); };
$('cPrev').onclick = () => shift(-1); $('cFwd').onclick = () => shift(1);
$('cToday').onclick = () => { sel = today(); month = sel.slice(0, 7); render(); };
$('cPerB').onclick = () => save({per: !find('cycle', sel)?.per});
$('cDayForm').addEventListener('click', e => { const s = e.target.dataset.sym; if (!s) return; const l = find('cycle', sel)?.sym || []; save({sym: l.includes(s) ? l.filter(x => x !== s) : [...l, s]}); });
$('cIcs').onclick = async () => { const r = reminder(an().next); if (r && await saveFile('promemoria-' + r.day + '.ics', r.ics, 'text/calendar')) toast('Apri il file appena salvato per aggiungerlo al calendario'); };
$('cNote').oninput = () => save({note: $('cNote').value});
$('cPrefs').onsubmit = e => {
  e.preventDefault(); const len = +$('cLen').value, per = +$('cPer').value;
  if (!Number.isInteger(len) || len < MIN || len > MAX || !Number.isInteger(per) || per < 1 || per > 14) { toast(`Ciclo da ${MIN} a ${MAX} giorni, mestruazioni da 1 a 14`); return; }
  document.activeElement?.blur(); if (put('prefs', {id: 'cycle', len, per, updated: Date.now()})) toast('Durate salvate');
};
