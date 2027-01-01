// Start: home page, navigation, backup, install
import {$, DAY, KINDS, esc, data, load, store, setOnChange, toast, today, fday, go, saveFile, copy, exportAll, importAll, wipe} from './core.js';
import * as fare from './fare.js';
import * as sport from './sport.js';
import * as note from './note.js';
import * as ciclo from './ciclo.js';
import * as finanze from './finanze.js';
import * as diario from './diario.js';

const VIEWS = ['oggi', 'fare', 'sport', 'ciclo', 'note', 'finanze', 'diario', 'storico', 'resoconto', 'backup'];
// Addresses used by the first, diary-only version
const OLD = {log: 'diario', history: 'storico'};
const view = () => { const h = location.hash.slice(1); return OLD[h] || (VIEWS.includes(h) ? h : 'oggi'); };

function home() {
  const d = fday(Date.now()); $('todayT').textContent = d[0].toUpperCase() + d.slice(1).replace(/ \d{4}$/, '');
  const l = fare.dueNow(), n = note.sorted().slice(0, 3);
  $('hFare').innerHTML = l.slice(0, 6).map(e => fare.row(e)).join('') + (l.length > 6 ? `<li><b>e altre ${l.length - 6}</b></li>` : '') || '<li>Niente in programma per oggi.</li>';
  $('hSport').innerHTML = sport.week(); $('hCiclo').innerHTML = ciclo.home();
  $('hNote').innerHTML = n.map(x => `<li><button class="plain" data-ned="${esc(x.id)}" style="font-weight:600;overflow-wrap:anywhere">${esc(note.split(x.text)[0])}</button></li>`).join('') || '<li>Ancora nessuna nota.</li>';
}
function refresh() {
  home(); fare.render(); sport.render(); ciclo.render(); note.render(); finanze.render(); diario.refresh();
  $('last').textContent = data.lastBackup ? 'Ultimo backup: ' + fday(data.lastBackup) : 'Nessun backup salvato finora.';
  const un = Object.keys(KINDS).flatMap(k => data[k]).filter(e => e.updated > data.lastBackup);
  $('remind').hidden = view() === 'backup' || !un.length || Date.now() - (data.lastBackup || un.reduce((m, e) => Math.min(m, e.updated), Infinity)) < 7 * DAY;
}
const ask = y => { $('wipe').hidden = y; $('wipeYes').hidden = $('wipeNo').hidden = !y; };
function show() {
  const v = view(), tab = {storico: 'diario', resoconto: 'diario', backup: 'oggi'}[v] || v;
  for (const x of VIEWS) $('v-' + x).hidden = x !== v;
  for (const b of document.querySelectorAll('nav button')) b.dataset.go === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  for (const b of document.querySelectorAll('.tabs button')) b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  load(); refresh(); ask(false);
}
setOnChange(refresh);
addEventListener('hashchange', show);
addEventListener('storage', () => { load(); refresh(); });
// The app can stay open overnight: redraw so "oggi" is right.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); refresh(); } });
document.addEventListener('click', e => { const g = e.target.closest?.('[data-go]'); if (g) go(g.dataset.go); });

$('backup').onclick = async () => { if (!finanze.guard()) return; load(); const t = Date.now(); if (await saveFile('heyme-backup-' + today() + '.json', exportAll(), 'application/json')) { load(); if (store({lastBackup: t})) toast('Backup inviato al dispositivo. Controlla che sia tra i tuoi file.'); } };
$('copyBackup').onclick = () => { if (!finanze.guard()) return; load(); copy(exportAll(), 'Backup copiato. Incollalo in un posto privato.'); };
function restore(t) {
  const n = importAll(t);
  if (n === -2) return false;
  toast(n < 0 ? 'Questo non è un backup dell’app' : n ? (n === 1 ? '1 elemento ripristinato' : n + ' elementi ripristinati') : 'Tutto il contenuto del backup è già qui');
  return n >= 0;
}
$('file').onchange = async () => { const f = $('file').files[0]; if (!f) return; try { restore(await f.text()); } catch { toast('Non riesco a leggere quel file'); } $('file').value = ''; };
$('restore').onclick = () => { if (restore($('paste').value)) $('paste').value = ''; };
$('wipe').onclick = () => ask(true); $('wipeNo').onclick = () => ask(false);
$('wipeYes').onclick = () => { ask(false); if (wipe()) { for (const m of [fare, sport, ciclo, note, finanze, diario]) m.reset(); toast('Tutti i dati eliminati'); } };
show();
navigator.storage?.persist?.().catch(() => {});

// Install and offline
const standalone = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let prompt = null, hide = false; try { hide = localStorage.getItem('abc-log-noinstall') === '1'; } catch {}
const inst = m => { $('inst').hidden = false; $('inst').querySelector('p').textContent = m; };
if (ios && !standalone && !hide) inst('Prima di iniziare a scrivere, installa l’app: in Safari tocca Condividi, poi “Aggiungi alla schermata Home”. L’app installata tiene i suoi dati separati da quelli di Safari.');
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; if (!hide) { inst('Puoi installare HeyMe come app, e usarlo anche senza internet.'); $('instBtn').hidden = false; } });
$('instBtn').onclick = async () => { $('inst').hidden = true; await prompt?.prompt(); prompt = null; };
$('instNo').onclick = () => { $('inst').hidden = true; try { localStorage.setItem('abc-log-noinstall', '1'); } catch {} };
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, had = !!sw.controller;
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r?.update().catch(() => {}); })).catch(() => {});
  // A new version has just been downloaded: offer it now instead of at the next start.
  sw.addEventListener('controllerchange', () => { if (had) $('upd').hidden = false; });
  $('updBtn').onclick = () => location.reload();
}
