// Workouts
import {$, esc, data, put, del, find, toast, today, shortDay, fday, parseDay, ymd, draft, keepDraft, scale, dec} from './core.js';
const blank = () => ({day: '', type: '', min: '', km: '', eff: null, note: '', ex: []});
const st = {cur: null, ...draft('sport')};   // null: form closed
const TYPES = ['Palestra', 'Corsa', 'Camminata', 'Bici', 'Nuoto', 'Yoga', 'A casa'];
const keep = () => keepDraft('sport', st);
const num = s => { const n = parseFloat(String(s).trim().replace(',', '.')); return Number.isFinite(n) && n >= 0 && n < 1e6 ? n : null; };
const txt = n => n === null ? '' : dec(n);
const sorted = () => [...data.workouts].sort((x, y) => x.day < y.day ? 1 : x.day > y.day ? -1 : y.created - x.created);
const exTxt = x => [x.sets !== null && x.reps !== null ? dec(x.sets) + '×' + dec(x.reps) : x.sets !== null ? dec(x.sets) + ' serie' : x.reps !== null ? dec(x.reps) + ' rip.' : '', x.kg !== null ? dec(x.kg) + ' kg' : ''].filter(Boolean).join(', ');

export function week() {
  const d = parseDay(today()); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  const days = 'LMMGVSD'.split('').map((l, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return [l, ymd(x)]; });
  const ws = data.workouts.filter(w => w.day >= days[0][1] && w.day <= days[6][1]), m = ws.reduce((s, w) => s + (w.min || 0), 0);
  return `<div class="week" aria-hidden="true">${days.map(([l, k]) => `<div class="${ws.some(w => w.day === k) ? 'on' : ''}${k === today() ? ' now' : ''}">${l}<i>${+k.slice(8)}</i></div>`).join('')}</div>
  <p style="margin:10px 0 0;font-weight:800">Questa settimana: ${ws.length === 1 ? '1 allenamento' : ws.length + ' allenamenti'}${m ? ', ' + dec(m) + ' min' : ''}</p>`;
}
function hint(i) {
  const x = st.cur.ex[i], n = x.name.trim().toLowerCase(); let m = '';
  if (n) for (const w of sorted()) { if (w.id === st.cur.id) continue; const p = w.ex.find(e => e.name.toLowerCase() === n); if (p && exTxt(p)) { m = `Ultima volta (${shortDay(w.day)}): ${exTxt(p)}`; break; } }
  const p = $('wEx').children[i].querySelector('p'); p.textContent = m; p.hidden = !m;
}
function exRows() {
  $('wEx').innerHTML = st.cur.ex.map((x, i) => `<div class="ex" data-i="${i}"><input class="nm" id="ex${i}n" data-k="name" list="exNames" placeholder="Nome dell’esercizio" aria-label="Nome dell’esercizio ${i + 1}" value="${esc(x.name)}">
  <p hidden></p>${[['sets', 'Serie'], ['reps', 'Ripet.'], ['kg', 'Kg']].map(([k, l]) => `<label for="ex${i}${k}">${l}<input id="ex${i}${k}" data-k="${k}" inputmode="decimal" value="${esc(x[k])}"></label>`).join('')}<button type="button" data-rm="${i}" aria-label="Togli esercizio ${i + 1}">×</button></div>`).join('');
  st.cur.ex.forEach((_, i) => hint(i));
}
const markEff = scale($('wEff'), () => st.cur?.eff ?? null, n => { st.cur.eff = n; keep(); });
function marks() { for (const b of $('wTypes').children) b.setAttribute('aria-pressed', st.cur?.type === b.textContent); }
function fill() {
  const c = st.cur; $('wForm').hidden = !c; $('wNew').hidden = !!c; $('wAgain').hidden = !!c || !data.workouts.length;
  if (!c) return;
  $('wTitle').textContent = c.id ? 'Modifica allenamento' : 'Nuovo allenamento'; $('wSave').textContent = c.id ? 'Salva modifiche' : 'Salva allenamento';
  $('wDay').value = c.day; $('wDay').hidden = !c.day; $('wNow').hidden = $('wDayBtn').hidden = !!c.day;
  for (const [i, k] of [['wType', 'type'], ['wMin', 'min'], ['wKm', 'km'], ['wNote', 'note']]) $(i).value = c[k];
  marks(); markEff(); exRows();
}
const open = c => { st.cur = c; keep(); fill(); $('wForm').scrollIntoView({block: 'start'}); };
const toForm = w => ({type: w.type, min: txt(w.min), km: txt(w.km), eff: w.eff, note: w.note, ex: w.ex.map(x => ({name: x.name, sets: txt(x.sets), reps: txt(x.reps), kg: txt(x.kg)}))});
export const reset = () => { st.cur = null; fill(); };

export function render() {
  $('week').innerHTML = week(); $('wAgain').hidden = !!st.cur || !data.workouts.length;
  $('exNames').innerHTML = [...new Map(data.workouts.flatMap(w => w.ex).map(x => [x.name.toLowerCase(), x.name])).values()].map(n => `<option value="${esc(n)}">`).join('');
  const l = sorted();
  $('wList').innerHTML = (l.length ? '<h2>I miei allenamenti</h2>' : '<p>Qui troverai i tuoi allenamenti, dal più recente.</p>') + l.slice(0, 100).map(w => `<div class="card s-sport"><div class="hd"><span>${esc(w.type || 'Allenamento')}</span><span>${esc(fday(parseDay(w.day)))}</span></div>
  <div class="bd">${[w.min !== null && dec(w.min) + ' min', w.km !== null && dec(w.km) + ' km', w.eff !== null && 'fatica ' + w.eff + '/10'].filter(Boolean).map(x => `<b>${x}</b>`).join(', ')}${w.ex.length ? `<table>${w.ex.map(x => `<tr><td>${esc(x.name)}</td><td>${exTxt(x)}</td></tr>`).join('')}</table>` : ''}${w.note ? `<div style="margin-top:6px">${esc(w.note)}</div>` : ''}</div>
  <footer><button class="mini" data-wre="${esc(w.id)}">Ripeti</button><button class="mini" data-wed="${esc(w.id)}">Modifica</button><button class="mini" data-wdel="${esc(w.id)}">Elimina</button></footer></div>`).join('');
}
$('wTypes').innerHTML = TYPES.map(t => `<button type="button">${t}</button>`).join('');
$('wTypes').onclick = e => { if (!e.target.matches('button')) return; const t = e.target.textContent; $('wType').value = st.cur.type = st.cur.type === t ? '' : t; marks(); keep(); };
for (const [i, k] of [['wType', 'type'], ['wMin', 'min'], ['wKm', 'km'], ['wNote', 'note']]) $(i).oninput = () => { st.cur[k] = $(i).value; marks(); keep(); };
$('wDayBtn').onclick = () => { st.cur.day = today(); keep(); fill(); };
$('wDay').onchange = () => { st.cur.day = $('wDay').value; keep(); fill(); };
$('wNew').onclick = () => open(blank());
$('wAgain').onclick = () => { const w = sorted()[0]; if (w) open({...toForm(w), day: '', eff: null, note: ''}); };
$('wCancel').onclick = () => { const old = st.cur; st.cur = null; keep(); fill(); toast('Chiuso senza salvare', () => open(old)); };
$('wAdd').onclick = () => { st.cur.ex.push({name: '', sets: '', reps: '', kg: ''}); keep(); exRows(); $('ex' + (st.cur.ex.length - 1) + 'n').focus(); };
$('wEx').oninput = e => { const i = +e.target.closest('.ex').dataset.i; st.cur.ex[i][e.target.dataset.k] = e.target.value; keep(); if (e.target.dataset.k === 'name') hint(i); };
$('wEx').onclick = e => { const i = e.target.dataset.rm; if (i === undefined) return; st.cur.ex.splice(+i, 1); keep(); exRows(); };
$('wForm').onsubmit = e => {
  e.preventDefault(); const c = st.cur;
  const bad = [['wMin', c.min], ['wKm', c.km], ...c.ex.flatMap((x, i) => ['sets', 'reps', 'kg'].map(k => ['ex' + i + k, x[k]]))].find(([, v]) => v.trim() && num(v) === null);
  if (bad) { toast('Qui serve un numero'); $(bad[0]).focus(); return; }
  const noName = c.ex.findIndex(x => !x.name.trim() && (x.sets + x.reps + x.kg).trim());
  if (noName >= 0) { toast('Scrivi il nome dell’esercizio'); $('ex' + noName + 'n').focus(); return; }
  const ex = c.ex.filter(x => x.name.trim()).map(x => ({name: x.name.trim(), sets: num(x.sets), reps: num(x.reps), kg: num(x.kg)}));
  if (!c.type.trim() && !c.min.trim() && !c.km.trim() && !ex.length && !c.note.trim()) { toast('Scrivi almeno il tipo di allenamento'); $('wType').focus(); return; }
  const old = c.id && find('workouts', c.id), now = Date.now();
  if (!put('workouts', {id: c.id || crypto.randomUUID(), day: c.day || today(), type: c.type.trim(), min: num(c.min), km: num(c.km), eff: c.eff, note: c.note.trim(), ex, created: old ? old.created : now, updated: now})) return;
  st.cur = null; keep(); fill(); scrollTo(0, 0); toast('Allenamento salvato');
};
$('wList').onclick = e => {
  const s = e.target.dataset;
  if (s.wdel) { if (del('workouts', s.wdel, 'Allenamento eliminato') && st.cur?.id === s.wdel) reset(), keep(); return; }
  const w = (s.wed || s.wre) && find('workouts', s.wed || s.wre); if (!w) return;
  const was = st.cur, dirty = was && JSON.stringify(was) !== JSON.stringify(blank());
  open(s.wed ? {...toForm(w), id: w.id, day: w.day} : {...toForm(w), day: '', eff: null, note: ''});
  if (dirty) toast('Ho aperto un altro allenamento', () => open(was));
};
fill();
