// Notes
import {$, esc, data, put, del, find, toast, draft, keepDraft, go} from './core.js';
const blank = () => ({text: '', col: 0, pin: false}), NAMES = ['Rosa cipria', 'Rosa intenso', 'Salvia', 'Marrone'];
const st = {cur: blank(), edit: null, ...draft('note')};
const c = () => st.edit || st.cur, keep = () => keepDraft('note', st);
export const sorted = () => [...data.notes].sort((x, y) => y.pin - x.pin || y.updated - x.updated);
export const split = t => { const i = t.indexOf('\n'); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1).trim()]; };
$('nCol').innerHTML = NAMES.map((n, i) => `<button type="button" role="radio" class="sw c${i}" data-col="${i}" aria-label="${n}"></button>`).join('');
function marks() { for (const b of $('nCol').children) b.setAttribute('aria-checked', c().col === +b.dataset.col); $('nPin').setAttribute('aria-pressed', c().pin); }
function fill() { $('nText').value = c().text; $('nTitle').textContent = st.edit ? 'Modifica nota' : 'Note'; $('nSave').textContent = st.edit ? 'Salva modifiche' : 'Salva nota'; $('nCancel').hidden = !st.edit; marks(); }
export const reset = () => { st.cur = blank(); st.edit = null; fill(); };
export function render() {
  const q = $('nQ').value.trim().toLowerCase(), all = sorted(), l = q ? all.filter(n => n.text.toLowerCase().includes(q)) : all;
  $('nQ').hidden = !all.length;
  $('nList').innerHTML = l.length ? `<div class="notes">${l.slice(0, 200).map(n => { const [h, b] = split(n.text); return `<div class="nota c${n.col}"><p>${esc(h)}</p>${b ? `<p>${esc(b)}</p>` : ''}<footer><button class="mini" data-nped="${esc(n.id)}" aria-pressed="${n.pin}" style="--btn:${n.col === 3 ? '#F0B8B8' : '#000'};--btnink:${n.col === 3 ? '#1f1712' : '#fff'}">In evidenza</button><button class="mini" data-ned="${esc(n.id)}">Modifica</button><button class="mini" data-ndel="${esc(n.id)}">Elimina</button></footer></div>`; }).join('')}</div>` :
    `<p>${all.length ? 'Nessuna nota corrisponde alla ricerca.' : 'Le tue note appariranno qui, ognuna con il colore che scegli.'}</p>`;
}
$('nQ').oninput = render;
$('nText').oninput = () => { c().text = $('nText').value; keep(); };
$('nCol').onclick = e => { const i = e.target.dataset.col; if (i === undefined) return; c().col = +i; marks(); keep(); };
$('nPin').onclick = () => { c().pin = !c().pin; marks(); keep(); };
$('nCancel').onclick = () => { st.edit = null; fill(); keep(); };
$('nForm').onsubmit = e => {
  e.preventDefault(); const n = c(); if (!n.text.trim()) { toast('Prima scrivi qualcosa'); $('nText').focus(); return; }
  const old = n.id && find('notes', n.id), now = Date.now();
  if (!put('notes', {id: n.id || crypto.randomUUID(), text: n.text.trim(), col: n.col, pin: n.pin, created: old ? old.created : now, updated: now})) return;
  if (st.edit) st.edit = null; else st.cur = blank(); fill(); keep(); toast('Nota salvata');
};
document.addEventListener('click', e => {
  const s = e.target.closest?.('[data-ned],[data-ndel],[data-nped]')?.dataset; if (!s) return;
  if (s.ndel) { if (del('notes', s.ndel, 'Nota eliminata') && st.edit?.id === s.ndel) { st.edit = null; fill(); keep(); } return; }
  const n = find('notes', s.ned || s.nped); if (!n) return;
  if (s.nped) return put('notes', {...n, pin: !n.pin, updated: Date.now()});
  st.edit = {id: n.id, text: n.text, col: n.col, pin: n.pin}; fill(); keep(); go('note');
});
fill();
