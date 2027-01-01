# makemylifeeasier-MMLE: HeyMe

App web installabile (PWA) con attività, allenamenti, ciclo, note, finanze e diario ABC.

I dati restano solo sul dispositivo: l'app non ha server e non invia nulla. Questo repository contiene soltanto il codice. Non caricare qui i file di backup, i resoconti, gli Excel della banca o il file del budget.

- `core.js`: dati, salvataggio, funzioni comuni
- `fare.js`, `sport.js`, `ciclo.js`, `note.js`, `finanze.js`, `diario.js`: una sezione ciascuno
- `xlsx.js`: legge sul dispositivo l'Excel dei movimenti bancari
- `app.js`: pagina Oggi, navigazione, backup
- `sw.js`: uso offline. A ogni modifica va aumentata la versione in `CACHE`

Carattere: [Figtree](https://github.com/erikdkennedy/figtree), licenza SIL Open Font License 1.1 (vedi `OFL.txt`).
