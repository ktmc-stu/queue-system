/* js/printer.js — thermal printer station: remote jobs + instant local issue (button / Space) */
I18N.extend({zh:{
'qp.title':'快速取號','qp.take':'取 號','qp.hint':'空白鍵即可取號','qp.last':'最後發出','qp.none':'尚未發出籌號','qp.waiting':'等候中','qp.reprint':'重印最後籌號','qp.issued':'已發出 {l}','qp.noLast':'沒有可重印的籌號','qp.soundOn':'提示聲：開','qp.soundOff':'提示聲：關','qp.local':'本機取號'
},en:{
'qp.title':'Quick issue','qp.take':'TAKE NUMBER','qp.hint':'press space to issue','qp.last':'Last issued','qp.none':'No ticket issued yet','qp.waiting':'Waiting','qp.reprint':'Reprint last','qp.issued':'Issued {l}','qp.noLast':'No ticket to reprint','qp.soundOn':'Beep: on','qp.soundOff':'Beep: off','qp.local':'Local issue'
}});

(function(){
const code='setInterval(()=>postMessage(1),500);';
const w=new Worker(URL.createObjectURL(new Blob([code],{type:'application/javascript'})));
w.onmessage=()=>{};
})();

const $=id=>document.getElementById(id);
const jobs=[],seen={};
let printing=false,issuing=false,lastIssued=null;
let beepOn=true;try{beepOn=localStorage.getItem('qsBeep')!=='0';}catch(e){}
try{const s=localStorage.getItem('qsLastIssued');if(s)lastIssued=JSON.parse(s);}catch(e){}

function log(msg){const d=document.createElement('div');d.textContent='['+new Date().toLocaleTimeString('en-GB')+'] '+msg;$('log').prepend(d);}
function updateCount(){$('countChip').textContent=t('pr.queue')+': '+jobs.length;}

/* ===== live status + quick panel ===== */
onState(s=>{
  $('dot').classList.add('on');
  $('statusText').textContent=t('pr.online');
  $('sessChip').textContent=t('k.session')+' '+((s.session&&s.session.prefix)||'A');
  $('paperChip').textContent=t('pr.paper')+': '+((s.settings.paper==='58')?'58mm':'80mm');
  renderQuick();
});
function renderQuick(){
  $('qpNum').textContent=lastIssued?lastIssued.label:'—';
  $('qpMeta').textContent=lastIssued?(lastIssued.time+' · '+t('k.session')+' '+lastIssued.session):t('qp.none');
  $('qpSess').textContent=t('k.session')+' '+((STATE&&STATE.session&&STATE.session.prefix)||'A');
  $('qpWait').textContent=STATE?waiting().length:0;
}
function flash(){
  const n=$('qpNum');n.classList.remove('hit');void n.offsetWidth;n.classList.add('hit');
  const f=$('qpFlash');f.classList.remove('on');void f.offsetWidth;f.classList.add('on');
}
function renderBeep(){
  $('beepDot').className='dot'+(beepOn?' on':'');
  $('beepTxt').textContent=t(beepOn?'qp.soundOn':'qp.soundOff');
}

/* ===== confirmation beep (tied to the visible issue flash) ===== */
let actx=null;
function beep(){
  if(!beepOn)return;
  try{
    actx=actx||new (window.AudioContext||window.webkitAudioContext)();
    if(actx.state==='suspended')actx.resume();
    const t0=actx.currentTime;
    [[880,0],[1320,.07]].forEach(p=>{
      const o=actx.createOscillator(),g=actx.createGain();
      o.type='sine';o.frequency.value=p[0];
      g.gain.setValueAtTime(.0001,t0+p[1]);
      g.gain.exponentialRampToValueAtTime(.18,t0+p[1]+.012);
      g.gain.exponentialRampToValueAtTime(.0001,t0+p[1]+.06);
      o.connect(g);g.connect(actx.destination);
      o.start(t0+p[1]);o.stop(t0+p[1]+.07);
    });
  }catch(e){}
}

/* ===== remote job intake ===== */
function enqueue(key,j){
  if(seen[key])return;
  seen[key]=1;jobs.push(Object.assign({key:key},j));
  updateCount();
  const name=j.type==='free'?t('pr.free'):(j.type==='waitlist'?t('pr.waitlist'):j.label);
  log(t('pr.job',{x:name+(j.reprint?' ('+t('pr.reprint')+')':'')}));
  processJobs();
}
stateRef.child('printQueue').on('child_added',snap=>{const j=snap.val();if(!j||j.done)return;enqueue(snap.key,j);});
setInterval(()=>{
  stateRef.child('printQueue').once('value').then(snap=>{
    const all=snap.val()||{};
    Object.keys(all).forEach(k=>{const j=all[k];if(j&&!j.done&&!seen[k])enqueue(k,j);});
  }).catch(()=>{});
},3000);

/* local jobs join the same queue so printing never interleaves */
function enqueueLocal(j){
  jobs.push(Object.assign({key:'local-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),local:true},j));
  updateCount();
  log(t('pr.job',{x:(j.label||t('pr.free'))+(j.reprint?' ('+t('pr.reprint')+')':' · '+t('qp.local'))}));
  processJobs();
}
async function processJobs(){
  if(printing)return;
  printing=true;
  while(jobs.length){
    const j=jobs.shift();
    updateCount();
    if(!j.local)await stateRef.child('printQueue/'+j.key).remove().catch(()=>{});
    printJob(j);
    await new Promise(r=>setTimeout(r,900));
  }
  printing=false;
}

/* ===== instant issue: button + Space ===== */
async function issue(){
  if(issuing||document.body.classList.contains('auth-locked'))return;
  if(!STATE||!STATE.session||!STATE.session.prefix)return toast(t('k.notReady'));
  issuing=true;$('btnTake').disabled=true;
  try{
    const x=await takeTicket();
    if(!x)throw new Error('no ticket');
    lastIssued={label:x.label,time:x.time,session:STATE.session.prefix};
    try{localStorage.setItem('qsLastIssued',JSON.stringify(lastIssued));}catch(e){}
    renderQuick();flash();beep();
    enqueueLocal({label:x.label,no:x.no,time:x.time,session:lastIssued.session,reprint:false,copies:1});
    toast(t('qp.issued',{l:x.label}));
  }catch(e){werr(e);}
  issuing=false;$('btnTake').disabled=false;
}
function reprintLast(){
  if(document.body.classList.contains('auth-locked'))return;
  if(!lastIssued||!ticketsArr().some(x=>x.label===lastIssued.label))return toast(t('qp.noLast'));
  enqueueLocal({label:lastIssued.label,time:lastIssued.time,session:lastIssued.session,reprint:true,copies:1});
  beep();
}
document.addEventListener('keydown',e=>{
  if(e.code!=='Space'&&e.key!==' ')return;
  if(e.repeat||document.body.classList.contains('auth-locked'))return;
  const el=e.target;
  if(el&&(/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)||el.isContentEditable))return;
  if(document.querySelector('.scrim.on'))return;
  e.preventDefault();
  issue();
});
document.addEventListener('keyup',e=>{
  if(e.code!=='Space'&&e.key!==' ')return;
  if(document.body.classList.contains('auth-locked'))return;
  const el=e.target;
  if(el&&/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))return;
  e.preventDefault();
});

/* ===== print rendering ===== */
function freeHTML(j){
  let h='<div class="f-wrap">';
  if(j.image)h+='<img class="f-img" src="'+j.image+'">';
  if(j.text)h+='<div class="f-text">'+esc(j.text).replace(/\n/g,'<br>')+'</div>';
  return h+'</div>';
}
function listHTML(j){
  const cols=4,items=j.items||[];
  let rows='';
  for(let i=0;i<items.length;i+=cols){
    rows+='<tr>'+items.slice(i,i+cols).map(x=>{
      if(typeof x==='string')return '<td>'+esc(x)+'</td>';
      return '<td>'+esc(x.l)+(x.t?'<div class="wt">'+esc(x.t)+'</div>':'')+'</td>';
    }).join('')+'</tr>';
  }
  return '<div class="f-wrap"><div class="f-title">等候名單 Waiting List</div>'
    +'<div class="f-sub">時段 Session '+esc(j.session||'')+' ・ 共 '+items.length+' 位 Total<br>列印時間 Print Time：'+nowLabel()+'</div>'
    +'<table class="w-table">'+rows+'</table></div>';
}
function printJob(j){
  const pa=$('printArea');
  const isFree=(j.type==='free'||j.type==='waitlist');
  pa.className=isFree?'f-free':((STATE&&STATE.settings.paper==='58')?'p58':'');
  pa.innerHTML=isFree?((j.type==='waitlist')?listHTML(j):freeHTML(j)):ticketHTML(j);
  const copies=Math.max(1,j.copies||1);
  setTimeout(()=>{
    for(let i=0;i<copies;i++)window.print();
    log(t('pr.sent',{x:j.label||t('pr.free'),n:copies}));
  },250);
}

/* ===== wiring ===== */
$('btnTake').onclick=issue;
$('btnReprintLast').onclick=reprintLast;
$('btnBeep').onclick=()=>{beepOn=!beepOn;try{localStorage.setItem('qsBeep',beepOn?'1':'0');}catch(e){}renderBeep();if(beepOn)beep();};
$('btnTest').onclick=()=>printJob({type:'free',text:'TEST 測試列印\n'+nowLabel(),copies:1});
$('btnClearQueue').onclick=async()=>{
  if(!confirm(t('pr.clearQ')))return;
  try{await stateRef.child('printQueue').remove();jobs.length=0;updateCount();log(t('pr.cleared'));}catch(e){werr(e);}
};
document.addEventListener('langchange',()=>{I18N.apply();updateCount();renderQuick();renderBeep();});
renderBeep();renderQuick();updateCount();
log(t('pr.ready'));
