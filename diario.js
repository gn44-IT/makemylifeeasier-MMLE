// ABC diary: entry form, history and the report for therapy
import {$,esc,data,mem,load,put,del,find,toast,pad,ymd,fday,ftime,go,saveFile,copy,ABC as FIELDS,K_DRAFT as DKEY} from './core.js';
const FEEL=['ansia','tristezza','rabbia','paura','vergogna','colpa','dolore','solitudine','frustrazione','calma'];
const blank=()=>({a:'',b:'',feel:'',did:'',d:'',n:null,n2:null,when:''});
const localIn=t=>{const d=new Date(t);return ymd(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())};
let st={draft:blank(),edit:null},shown=50;
function keep(){try{localStorage.setItem(DKEY,JSON.stringify(st))}catch{}}

const cur=()=>st.edit||st.draft,words=()=>cur().feel.split(',').map(s=>s.trim()).filter(Boolean);
$('chips').innerHTML=FEEL.map(f=>`<button type="button" data-f="${f}">${f}</button>`).join('');
$('scale').innerHTML=$('scale2').innerHTML=Array.from({length:11},(_,i)=>`<button type="button" data-n="${i}">${i}</button>`).join('');
const SCALES=[['scale','n'],['scale2','n2']];
function marks(){const w=words().map(s=>s.toLowerCase());
  for(const b of $('chips').children)b.setAttribute('aria-pressed',w.includes(b.dataset.f));
  for(const [i,k] of SCALES)for(const b of $(i).children)b.setAttribute('aria-pressed',cur()[k]===+b.dataset.n);
  const {n,n2}=cur();$('shift').hidden=n===null||n2===null;$('shift').textContent=`Prima ${n}, adesso ${n2}`}
function fill(){const c=cur();for(const f of FIELDS)$(f).value=c[f];
  $('when').value=c.when;$('when').hidden=!c.when;$('whenNow').hidden=$('whenBtn').hidden=!!c.when;
  $('formTitle').textContent=st.edit?'Modifica voce':'Nuova voce';$('save').textContent=st.edit?'Salva modifiche':'Salva voce';$('cancel').hidden=!st.edit;$('clear').hidden=!!st.edit;marks()}
for(const f of FIELDS)$(f).addEventListener('input',()=>{cur()[f]=$(f).value;if(f==='feel')marks();keep()});
$('chips').onclick=e=>{const f=e.target.dataset.f;if(!f)return;const w=words(),i=w.findIndex(x=>x.toLowerCase()===f);i<0?w.push(f):w.splice(i,1);$('feel').value=cur().feel=w.join(', ');marks();keep()};
for(const [i,k] of SCALES)$(i).onclick=e=>{const n=e.target.dataset.n;if(n===undefined)return;cur()[k]=cur()[k]===+n?null:+n;marks();keep()};
$('whenBtn').onclick=()=>{cur().when=localIn(Date.now());fill();keep();$('when').focus()};
$('when').onchange=()=>{cur().when=$('when').value;fill();keep()};
$('clear').onclick=()=>{const old=st.draft;st.draft=blank();fill();keep();toast('Campi svuotati',()=>{st.draft=old;fill();keep()})};
$('cancel').onclick=()=>{st.edit=null;fill();keep();go('storico')};
$('form').onsubmit=e=>{e.preventDefault();const c=cur();
  if(!FIELDS.some(f=>c[f].trim())&&c.n===null&&c.n2===null){toast('Prima scrivi qualcosa');$('a').focus();return}
  const now=Date.now(),old=st.edit&&find('entries',c.id);
  let at=c.when?new Date(c.when).getTime():now;if(!Number.isFinite(at))at=now;
  if(old&&localIn(old.at)===c.when)at=old.at;
  const en={id:c.id||crypto.randomUUID(),at,updated:now,n:c.n,n2:c.n2};for(const f of FIELDS)en[f]=c[f].trim();
  if(!put('entries',en))return;
  if(st.edit)st.edit=null;else st.draft=blank();
  fill();keep();try{navigator.storage?.persist?.()?.catch?.(()=>{})}catch{}
  $('q').value='';go('storico');toast(mem?'Salvata finché non chiudi la pagina':'Salvata su questo dispositivo')};

// History
const sorted=()=>[...data.entries].sort((x,y)=>y.at-x.at);
const meter=(n,l)=>n===null?'':`<p class="meter"><i style="--w:${n*10}%"></i>${n}/10${l}</p>`;
const lines=e=>[['A','A',e.a?`<p>${esc(e.a)}</p>`:''],['B','B',e.b?`<p>${esc(e.b)}</p>`:''],
 ['C','C',(e.feel?`<p>${esc(e.feel)}</p>`:'')+meter(e.n,'')+(e.did?`<p>${esc(e.did)}</p>`:'')],['D','D',(e.d?`<p>${esc(e.d)}</p>`:'')+meter(e.n2,' adesso')]]
 .filter(l=>l[2]).map(l=>`<div class="ln ${l[0]}"><b>${l[1]}</b><div>${l[2]}</div></div>`).join('');
function byDay(es,foot){let day='';return es.map(e=>{const d=fday(e.at),h=d===day?'':`<div class="day">${esc(d)}</div>`;day=d;
  return h+`<article><header><b>${esc(ftime(e.at))}</b></header>${lines(e)}${foot?`<footer>${e.d?'':`<button data-add="${esc(e.id)}">Aggiungi D</button>`}<button data-edit="${esc(e.id)}">Modifica</button><button data-del="${esc(e.id)}">Elimina</button></footer>`:''}</article>`}).join('')}
export function refresh(){
  const q=$('q').value.trim().toLowerCase(),all=sorted(),hit=q?all.filter(e=>(FIELDS.map(f=>e[f]).join(' ')+' '+fday(e.at)).toLowerCase().includes(q)):all;
  $('count').textContent=all.length?(q?hit.length+' di ':'')+all.length+(all.length===1?' voce':' voci'):'';
  $('q').hidden=!all.length;
  $('list').innerHTML=hit.length?byDay(hit.slice(0,shown),true):all.length?'<p style="margin-top:20px">Nessuna voce corrisponde alla ricerca.</p>':
   `<div class="empty">${[['A','Cosa è successo'],['B','Cosa ho pensato'],['C','Cosa ho provato e fatto'],['D','Un altro modo di vederla']].map(x=>`<div class="ln ${x[0]}"><b>${x[0]}</b><p>${x[1]}</p></div>`).join('')}</div><p style="margin:16px 0">Le tue voci appariranno qui, dalla più recente.</p><button class="main" data-new>Scrivi la prima</button>`;
  $('more').hidden=hit.length<=shown;
  const r=inRange().length;$('rcount').textContent=r+(r===1?' voce':' voci');$('report').disabled=$('copyText').disabled=!r}
$('q').oninput=()=>{shown=50;refresh()};$('more').onclick=()=>{shown+=50;refresh()};
$('list').onclick=ev=>{const s=ev.target.dataset;
  if('new'in s)return go('diario');
  const id=s.edit||s.add||s.del;if(!id)return;
  if(s.del){if(del('entries',id,'Voce eliminata')&&st.edit?.id===id){st.edit=null;fill();keep()}return}
  const e=find('entries',id);if(!e)return refresh();
  st.edit={...e,when:localIn(e.at)};fill();keep();go('diario');if(s.add)$('d').focus()};

// Export
function inRange(){const n=+$('range').value;if(!n)return sorted();const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-n+1);return sorted().filter(e=>e.at>=+d)}
$('range').onchange=refresh;
$('copyText').onclick=()=>{load();copy(inRange().reverse().map(e=>[fday(e.at)+', '+ftime(e.at),e.a&&'A. Cosa è successo: '+e.a,e.b&&'B. Cosa ho pensato: '+e.b,(e.feel||e.n!==null)&&'C. Cosa ho provato: '+[e.feel,e.n!==null&&e.n+'/10'].filter(Boolean).join(' '),e.did&&'C. Cosa ho fatto: '+e.did,e.d&&'D. Un altro modo di vederla: '+e.d,e.n2!==null&&'D. L’emozione adesso: '+e.n2+'/10'].filter(Boolean).join('\n')).join('\n\n'),'Testo copiato')};
$('report').onclick=()=>{load();const es=inRange().reverse();if(!es.length)return refresh();
  const row=(k,l,v)=>v?`<div class="l ${k}"><b>${k}</b><div><small>${l}</small><p>${esc(v)}</p></div></div>`:'';
  const body=es.map(e=>`<article><h2>${esc(fday(e.at))}, ${esc(ftime(e.at))}</h2>${row('A','Cosa è successo',e.a)}${row('B','Cosa ho pensato',e.b)}${row('C','Cosa ho provato',[e.feel,e.n!==null&&e.n+'/10'].filter(Boolean).join(' · '))}${row('C','Cosa ho fatto',e.did)}${row('D','Un altro modo di vederla',e.d)}${row('D','L’emozione adesso',e.n2===null?'':(e.n===null?'':'Prima '+e.n+'/10, adesso ')+e.n2+'/10')}</article>`).join('');
  saveFile('abc-resoconto-'+ymd(new Date())+'.html',`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Resoconto ABC</title><style>*{box-sizing:border-box}body{font:16px/1.5 system-ui,sans-serif;color:#33291f;background:#fff;max-width:760px;margin:0 auto;padding:24px 16px}h1{margin:0}h2{font-size:18px;margin:28px 0 8px}article{break-inside:avoid}.l{display:flex;gap:14px;padding:8px 14px;border-left:14px solid var(--k);background:var(--t);-webkit-print-color-adjust:exact;print-color-adjust:exact}.l>b{font-size:26px;line-height:1.2;width:24px}.l p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.l div{min-width:0}small{font-size:13px}.A{--k:#C75F71;--t:#f4e0e3}.B{--k:#F0B8B8;--t:#fcf0f0}.C{--k:#A2AE9D;--t:#ebeeea}.D{--k:#54463A;--t:#dedad7}</style></head><body><h1>Resoconto ABC</h1><p>Da ${esc(fday(es[0].at))} a ${esc(fday(es[es.length-1].at))}, ${es.length} ${es.length===1?'voce':'voci'}</p>${body}</body></html>`,'text/html').then(ok=>ok&&toast('Resoconto inviato al dispositivo'))};


export const reset=()=>{st={draft:blank(),edit:null};fill()};
{let s;try{s=JSON.parse(localStorage.getItem(DKEY))}catch{}
  const fix=x=>{const o=blank();for(const k of [...FIELDS,'when'])if(typeof x?.[k]==='string')o[k]=x[k];for(const k of ['n','n2'])if(Number.isInteger(x?.[k]))o[k]=x[k];if(x?.id)o.id=x.id;return o};
  if(s)st={draft:fix(s.draft),edit:s.edit?.id?fix(s.edit):null}}
fill();
