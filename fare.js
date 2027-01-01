// To-do list
import {$, esc, data, load, put, del, find, toast, today, shortDay, parseDay, ymd, draft, keepDraft, go} from './core.js';
const blank = () => ({text: '', due: '', star: false, rep: ''});
const st = {cur: blank(), edit: null, ...draft('fare')};
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7"/></svg>';
const REP = {day: 'ogni giorno', week: 'ogni settimana', month: 'ogni mese'};
const c = () => st.edit || st.cur, keep = () => keepDraft('fare', st);

const order = (x, y) => (x.due || '9') < (y.due || '9') ? -1 : (x.due || '9') > (y.due || '9') ? 1 : y.star - x.star || x.created - y.created;
export const row = (e, full) => `<li class="todo${e.done ? ' isdone' : ''}"><button class="tick" role="checkbox" aria-checked="${!!e.done}" aria-label="Fatto: ${esc(e.text)}" data-tick="${esc(e.id)}">${TICK}</button>
 <button class="plain tx" data-tedit="${esc(e.id)}">${e.star ? '<span class="star">Importante</span>' : ''}${esc(e.text)}${e.due || e.rep ? `<small class="${!e.done && e.due && e.due < today() ? 'late' : ''}">${e.due ? esc(shortDay(e.due)) : ''}${e.rep ? (e.due ? ', ' : '') + REP[e.rep] : ''}</small>` : ''}</button>${full ? `<button class="mini" data-tdel="${esc(e.id)}">Elimina</button>` : ''}</li>`;
export const dueNow = () => data.todos.filter(e => !e.done && e.due && e.due <= today()).sort(order);

// Next date after today, keeping the weekday or the day of the month.
export function nextDue(e) {
  const t = today(), d = parseDay(e.due || t), dom = e.dom || d.getDate();
  do {
    if (e.rep === 'day') d.setDate(d.getDate() + 1);
    else if (e.rep === 'week') d.setDate(d.getDate() + 7);
    else { const y = d.getFullYear(), m = d.getMonth() + 1; d.setFullYear(y, m, Math.min(dom, new Date(y, m + 1, 0).getDate())); }
  } while (ymd(d) <= t);
  return ymd(d);
}
function tick(id) {
  const e = find('todos', id); if (!e) return;
  const now = Date.now(), back = () => put('todos', {...e, updated: Date.now()});
  if (e.done) return put('todos', {...e, done: null, updated: now});
  if (e.rep) { const due = nextDue(e); if (put('todos', {...e, due, updated: now})) toast('Fatto. Prossima volta: ' + shortDay(due), back); }
  else if (put('todos', {...e, done: now, updated: now})) toast('Fatto', back);
}
export function add(o) {
  const now = Date.now(), text = o.text.trim(), due = o.due || (o.rep ? today() : '');
  const old = o.id && find('todos', o.id);
  return put('todos', {id: o.id || crypto.randomUUID(), text, due, star: o.star, rep: o.rep, dom: o.rep === 'month' ? (old && old.due === due && old.dom) || parseDay(due).getDate() : null,
    done: old ? old.done : null, created: old ? old.created : now, updated: now});
}
function marks() {
  for (const b of document.querySelectorAll('[data-due]')) b.setAttribute('aria-pressed', c().due === (b.dataset.due === '' ? '' : today(+b.dataset.due)));
  $('tDue').value = c().due; $('tStar').setAttribute('aria-pressed', c().star); $('tRep').value = c().rep;
}
function fill() {
  $('tText').value = c().text; $('tTitle').textContent = st.edit ? 'Modifica attività' : 'Da fare';
  $('tSave').textContent = st.edit ? 'Salva modifiche' : 'Aggiungi'; $('tCancel').hidden = !st.edit; marks();
}
export function render() {
  const t = today(), open = data.todos.filter(e => !e.done).sort(order), done = data.todos.filter(e => e.done).sort((x, y) => y.done - x.done);
  const g = [['In ritardo', open.filter(e => e.due && e.due < t)], ['Oggi', open.filter(e => e.due === t)], ['Prossimi giorni', open.filter(e => e.due > t)], ['Senza data', open.filter(e => !e.due)]];
  const wasOpen = $('tList').querySelector('details')?.open;
  $('tList').innerHTML = (open.length ? '' : '<p>Niente da fare per ora. Scrivi qui sopra la prima cosa che ti viene in mente.</p>') +
    g.filter(x => x[1].length).map(([h, l]) => `<h2 class="gh">${h}</h2><ul class="big-l">${l.map(e => row(e, true)).join('')}</ul>`).join('') +
    (done.length ? `<details${wasOpen ? ' open' : ''} style="margin-top:26px"><summary class="gh" style="margin:0;cursor:pointer">Completate (${done.length})</summary><ul class="big-l">${done.slice(0, 50).map(e => row(e, true)).join('')}</ul></details>` : '');
  marks();
}
export const reset = () => { st.cur = blank(); st.edit = null; fill(); };
$('tText').oninput = () => { c().text = $('tText').value; keep(); };
$('tForm').onclick = e => {
  const d = e.target.dataset.due;
  if (d !== undefined) c().due = d === '' ? '' : today(+d); else if (e.target.id === 'tStar') c().star = !c().star; else return;
  marks(); keep();
};
$('tDue').onchange = () => { c().due = $('tDue').value; marks(); keep(); };
$('tRep').onchange = () => { c().rep = $('tRep').value; keep(); };
$('tCancel').onclick = () => { st.edit = null; fill(); keep(); };
$('tForm').onsubmit = e => {
  e.preventDefault(); if (!c().text.trim()) { toast('Prima scrivi cosa devi fare'); $('tText').focus(); return; }
  if (!add(c())) return;
  toast(st.edit ? 'Modifica salvata' : 'Aggiunta'); if (st.edit) st.edit = null; else st.cur = blank(); fill(); keep();
};
$('quick').onsubmit = e => { e.preventDefault(); const text = $('quickT').value; if (text.trim() && add({...blank(), text, due: today()})) $('quickT').value = ''; };
document.addEventListener('click', e => {
  const s = e.target.closest?.('[data-tick],[data-tedit],[data-tdel]')?.dataset; if (!s) return;
  if (s.tick) tick(s.tick);
  else if (s.tdel) { if (del('todos', s.tdel, 'Attività eliminata') && st.edit?.id === s.tdel) { st.edit = null; fill(); keep(); } }
  else { const t = find('todos', s.tedit); if (!t) return; st.edit = {id: t.id, text: t.text, due: t.due, star: t.star, rep: t.rep}; fill(); keep(); go('fare'); }
});
fill();
