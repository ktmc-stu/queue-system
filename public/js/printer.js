/* js/printer.js — station-bound thermal printer: routed remote jobs + instant local issue (button / Space) */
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
let printing=false,issuing=false,lastIssued=null,boundId=null,beatTimer=null,beatRef=null,myDev=null;
let beepOn=true;try{beepOn=localStorage.getItem('qsBeep')!=='0';}catch(e){}
try{boundId=localStorage.getItem('qsStation')||null;}catch(e){}
try{const s=localStorage.getItem('qsLastIssued');if(s)lastIssued=JSON.parse(s);}catch(e){}
try{myDev=localStorage.getItem('qsTid');if(!myDev){myDev=Date.now().toString(36)+Math.random().toString(36).slice(2,8);localStorage.setItem('qsTid',myDev);}}catch(e){myDev='d'+Math.random().toString(36).slice(2,10);}

function log(msg){const d=document.createElement('div');d.textContent='['+new Date().toLocaleTimeString('en-GB')+'] '+msg;$('log').prepend(d);}
function updateCount(){$('countChip').textContent=t('pr.queue')+': '+jobs.length;}
function boundStation(){return boundId?stationById(boundId):null;}
function forMe(j){
  if(!boundId||!stationById(boundId))return false;
  return (j.station||defaultStationId())===boundId;
}

/* ===== station binding ===== */
function renderStation(){
  const s=boundStation();
  if(boundId&&!s){boundId=null;try{localStorage.removeItem('qsStation');}catch(e){}stopBeat();}
  const list=stationsArr();
  $('stPill').className='pill'+(s?'':' off');
  $('stDot').className='dot'+(s&&stationOnline(s)?' on':'');
  $('stPillTxt').textContent=t(s?'ps.bound':'ps.notBound');
  $('stBound').style.display=s?'block':'none';
  $('stSetup').style.display=s?'none':'block';
  if(s){
    $('stName').textContent=s.name+(s.nameZh?' '+s.nameZh:'');
    $('stToken').textContent=s.token||'—';
    const other=s.device&&s.device!==myDev&&stationOnline(s);
    $('stWarn').style.display=other?'block':'none';
  }else{
    const sel=$('stSel'),cur=sel.value;
    sel.innerHTML=list.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+(x.nameZh?' '+esc(x.nameZh):'')+' · '+esc(x.token)+'</option>').join('');
    if(cur&&stationById(cur))sel.value=cur;
    $('stNone').style.display=list.length?'none':'block';
    $('stCreate').style.display=Auth.isAdmin()?'block':'none';
    $('btnStBind').disabled=!list.length;
    if(!$('stNewToken').value)$('stNewToken').value='P'+(list.length+1);
  }
  $('qpJobs').textContent=boundId?stationJobs(boundId):0;
  $('btnTake').disabled=issuing||!boundId;
}
function bind(id){
  if(!stationById(id))return toast(t('ps.needStation'));
  boundId=id;try{localStorage.setItem('qsStation',id);}catch(e){}
  startBeat();renderStation();
  toast(t('ps.boundOk',{n:stationLabel(id)}));
}
function unbind(){
  boundId=null;try{localStorage.removeItem('qsStation');}catch(e){}
  stopBeat();renderStation();toast(t('ps.unbound'));
}
function stopBeat(){
  if(beatTimer){clearInterval(beatTimer);beatTimer=null;}
  if(beatRef){try{beatRef.onDisconnect().cancel();beatRef.update({lastSeen:0,device:null});}catch(e){}beatRef=null;}
}
function startBeat(){
  stopBeat();
  const u=Auth.user();if(!boundId||!u)return;
  beatRef=stateRef.child('stations/'+boundId);
  const beat=()=>{if(!boundId||!Auth.user())return;
    beatRef.update({lastSeen:Date.now(),uid:Auth.user().uid,email:Auth.user().email||'',device:myDev}).catch(()=>{});};
  beatRef.onDisconnect().update({lastSeen:0,device:null});
  beat();beatTimer=setInterval(beat,20000);
}

/* ===== live status + quick panel ===== */
onState(s=>{
  $('dot').classList.add('on');
  $('statusText').textContent=t('pr.online');
  $('sessChip').textContent=t('k.session')+' '+((s.session&&s.session.prefix)||'A');
  $('paperChip').textContent=t('pr.paper')+': '+((s.settings.paper==='58')?'58mm':'80mm');
  renderStation();renderQuick();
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

/* ===== routed remote intake ===== */
function enqueue(key,j){
  if(seen[key]||!forMe(j))return;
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
function enqueueLocal(j){
  jobs.push(Object.assign({key:'local-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),local:true,station:boundId},j));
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

/* ===== instant issue ===== */
async function issue(){
  if(issuing||document.body.classList.contains('auth-locked'))return;
  if(!boundId||!boundStation())return toast(t('ps.needStation'));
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
  issuing=false;renderStation();
}
function reprintLast(){
  if(document.body.classList.contains('auth-locked'))return;
  if(!boundId||!boundStation())return toast(t('ps.needStation'));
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
  e.preventDefault();issue();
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
$('btnStBind').onclick=()=>bind($('stSel').value);
$('btnStChange').onclick=()=>{if(confirm(t('ps.unbindQ')))unbind();};
$('btnStCreate').onclick=async()=>{
  if(!guardAdmin())return;
  const name=$('stNewName').value.trim(),nameZh=$('stNewZh').value.trim(),token=$('stNewToken').value.trim().toUpperCase();
  if(!name||!token)return toast(t('ps.needBoth'));
  if(stationsArr().some(s=>String(s.token||'').toUpperCase()===token))return toast(t('ps.exists'));
  try{
    const ref=await stateRef.child('stations').push({name,nameZh:nameZh||name,token,createdAt:Date.now(),lastSeen:0});
    $('stNewName').value='';$('stNewZh').value='';$('stNewToken').value='';
    bind(ref.key);toast(t('ps.added'));
  }catch(e){werr(e);}
};
$('btnTake').onclick=issue;
$('btnReprintLast').onclick=reprintLast;
$('btnBeep').onclick=()=>{beepOn=!beepOn;try{localStorage.setItem('qsBeep',beepOn?'1':'0');}catch(e){}renderBeep();if(beepOn)beep();};
$('btnTest').onclick=()=>printJob({type:'free',text:'TEST 測試列印\n'+nowLabel(),copies:1});
$('btnClearQueue').onclick=async()=>{
  if(!confirm(t('pr.clearQ')))return;
  try{
    const all=(STATE&&STATE.printQueue)||{},upd={};
    Object.entries(all).forEach(([k,j])=>{if(j&&forMe(j))upd[k]=null;});
    if(Object.keys(upd).length)await stateRef.child('printQueue').update(upd);
    for(let i=jobs.length-1;i>=0;i--)if(!jobs[i].local)jobs.splice(i,1);
    updateCount();log(t('pr.cleared'));
  }catch(e){werr(e);}
};
document.addEventListener('langchange',()=>{I18N.apply();updateCount();renderQuick();renderBeep();renderStation();});
Auth.start(()=>{if(boundId&&stationById(boundId))startBeat();renderStation();});
setInterval(()=>{renderStation();},15000);
renderBeep();renderQuick();renderStation();updateCount();
log(t('pr.ready'));
