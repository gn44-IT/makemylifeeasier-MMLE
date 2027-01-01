// Reads the first sheet of an .xlsx file, entirely on this device: an xlsx is a zip of XML files.
const MAX = 6e7, td = new TextDecoder();
async function unzip(buf) {
  const v = new DataView(buf), files = new Map();
  let p = buf.byteLength - 22;
  while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw Error('zip');
  let n = v.getUint16(p + 10, true), q = v.getUint32(p + 16, true);
  for (; n--;) {
    const method = v.getUint16(q + 10, true), size = v.getUint32(q + 20, true), full = v.getUint32(q + 24, true);
    const nl = v.getUint16(q + 28, true), at = v.getUint32(q + 42, true), name = td.decode(new Uint8Array(buf, q + 46, nl));
    q += 46 + nl + v.getUint16(q + 30, true) + v.getUint16(q + 32, true);
    files.set(name, async () => {
      if (full > MAX) throw Error('size');
      const raw = new Uint8Array(buf, at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), size);
      if (!method) return td.decode(raw);
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    });
  }
  return files;
}
const xml = s => { const d = new DOMParser().parseFromString(s, 'application/xml'); if (d.querySelector('parsererror')) throw Error('xml'); return d; };
const text = el => [...el.getElementsByTagName('t')].filter(t => t.parentNode.nodeName !== 'rPh').map(t => t.textContent).join('');

// Rows as arrays of strings and numbers.
export async function rows(buf) {
  const z = await unzip(buf), name = [...z.keys()].filter(k => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort((a, b) => a.localeCompare(b, 'en', {numeric: true}))[0];
  const shared = z.has('xl/sharedStrings.xml') ? [...xml(await z.get('xl/sharedStrings.xml')()).getElementsByTagName('si')].map(text) : [];
  return [...xml(await z.get(name)()).getElementsByTagName('row')].map(r => {
    const out = [];
    for (const c of r.getElementsByTagName('c')) {
      const col = [...(c.getAttribute('r') || '').replace(/\d/g, '')].reduce((s, l) => s * 26 + l.charCodeAt(0) - 64, 0) - 1;
      const t = c.getAttribute('t'), val = c.getElementsByTagName('v')[0]?.textContent ?? '';
      const x = t === 's' ? shared[+val] : t === 'inlineStr' ? text(c) : t === 'str' || val === '' ? val : +val;
      out[col < 0 ? out.length : col] = x;
    }
    return out;
  });
}

const p2 = n => String(n).padStart(2, '0');
function toDay(v) {
  if (typeof v === 'number' && v > 2e4 && v < 8e4) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10);
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(String(v ?? '').trim());
  return m ? `${m[3]}-${p2(m[2])}-${p2(m[1])}` : '';
}
function toNum(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').replace(/[^\d,.-]/g, ''), n = parseFloat(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n : null;
}
// Finds the table of movements by its column names. Movements not booked yet are only counted:
// the bank rewrites them when it books them, and they would be read twice.
export function movements(rs) {
  const low = r => Array.from(r, c => String(c ?? '').trim().toLowerCase());
  const h = rs.findIndex(r => { const l = low(r); return l.includes('data') && l.includes('importo'); });
  if (h < 0) return null;
  const head = low(rs[h]), col = (...names) => head.findIndex(x => names.includes(x)), list = [], seen = {};
  const cd = col('data'), ca = col('importo'), co = col('operazione', 'descrizione'), cx = col('dettagli'), cb = col('categoria'), cs = col('contabilizzazione');
  let pending = 0;
  for (const r of rs.slice(h + 1)) {
    const day = toDay(r[cd]), amt = toNum(r[ca]);
    if (!day || !amt) continue;
    if (cs >= 0 && String(r[cs]).trim().toUpperCase() === 'NO') { pending++; continue; }
    const s = i => i < 0 ? '' : String(r[i] ?? '').replace(/\s+/g, ' ').trim(), op = s(co), det = s(cx);
    const key = day + '|' + amt.toFixed(2) + '|' + (det + op).toLowerCase().replace(/[^a-z0-9]/g, '');
    seen[key] = (seen[key] || 0) + 1;
    list.push({key: key + '|' + seen[key], day, amt: Math.round(amt * 100) / 100, op, det: det.slice(0, 240), bcat: s(cb)});
  }
  return {list, pending};
}
