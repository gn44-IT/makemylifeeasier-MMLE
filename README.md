# makemylifeeasier-MMLE: Il mio assistente

App web installabile (PWA) con attività, allenamenti, ciclo, note e diario ABC.

I dati restano solo sul dispositivo: l'app non ha server e non invia nulla. Questo repository contiene soltanto il codice. Non caricare qui i file di backup o i resoconti.

- `core.js`: dati, salvataggio, funzioni comuni
- `fare.js`, `sport.js`, `ciclo.js`, `note.js`, `diario.js`: una sezione ciascuno
- `app.js`: pagina Oggi, navigazione, backup
- `sw.js`: uso offline. A ogni modifica va aumentata la versione in `CACHE`

Carattere: [Figtree](https://github.com/erikdkennedy/figtree), licenza SIL Open Font License 1.1 (vedi `OFL.txt`).
