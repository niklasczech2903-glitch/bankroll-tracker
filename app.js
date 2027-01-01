'use strict';
const KEY='bankroll_tracker_v1', $=id=>document.getElementById(id);
const RESULTS={open:'Offen',won:'Gewonnen',lost:'Verloren',cashout:'Cash-out',void:'Annulliert'};
let db={starting:0,monthly:0,bets:[]},period='all',filter='all',editing=null,page='dashboard',ocrBusy=false,previewUrl=null,toastTimer,worker=null,ocrSource=null,lastUndo=null,batch=null,refreshingBatch=false;
try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&Array.isArray(saved.bets))db={...db,...saved};}catch{}
const num=v=>{let s=String(v??'').trim();if(!s)return null;if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');let n=Number(s);return Number.isFinite(n)?n:NaN;};
const eur=n=>Number(n).toLocaleString('de-DE',{style:'currency',currency:'EUR'}), signed=n=>(n>0?'+':'')+eur(n);
const fmt=n=>n===null||n===undefined?'':String(n).replace('.',',');
const stamp=v=>Number(v)||Date.now();
const dateKey=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
const dayKey=t=>{const d=new Date(t);return dateKey(t)+'-'+String(d.getDate()).padStart(2,'0')};
const dateLabel=t=>new Date(t).toLocaleDateString('de-DE');
const statusOf=b=>RESULTS[b.result]||'Offen';
const settled=b=>b.result!=='open';
function payout(b){if(b.result==='lost')return 0;if(b.result==='void')return b.actualPayout??b.stake;if(b.result==='cashout')return b.actualPayout??0;if(b.result==='won')return b.actualPayout??b.possiblePayout??(b.stake*b.odds-(b.fee??0));return 0;}
function pnl(b){return settled(b)?Math.round((payout(b)-b.stake)*100)/100:0;}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db));return true;}catch{alert('Lokales Speichern fehlgeschlagen. Bitte Browser-Einstellungen prüfen und ein Backup erstellen.');return false;}}
function toast(msg,undo=false){$('toastMessage').textContent=msg;$('toastUndo').classList.toggle('hidden',!undo||!lastUndo);$('toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),undo?7500:2900);}
function commitBets(next,description){
 const previous=db.bets;db.bets=next;
 if(!save()){db.bets=previous;return false;}
 lastUndo={before:previous,after:next,description};return true;
}
function renderUndo(){$('undoBtn').classList.toggle('hidden',!lastUndo);$('undoCalendarBtn').classList.toggle('hidden',!lastUndo);if(!lastUndo)$('toastUndo').classList.add('hidden');}
function undoLast(){
 if(!lastUndo||db.bets!==lastUndo.after){lastUndo=null;renderUndo();return;}
 const current=db.bets,previous=lastUndo.before;
 db.bets=previous;if(!save()){db.bets=current;return;}
 lastUndo=null;const scroll=window.scrollY;render();window.scrollTo(0,scroll);toast('Letzte Änderung rückgängig gemacht');
}
$('undoBtn').onclick=undoLast;$('undoCalendarBtn').onclick=undoLast;$('toastUndo').onclick=undoLast;
function setText(id,value,amount){const el=$(id);el.textContent=value;if(amount!==undefined){el.classList.toggle('good',amount>0);el.classList.toggle('bad',amount<0);}}
function matchPeriod(t){const d=new Date(t),now=new Date();if(period==='year')return d.getFullYear()===now.getFullYear();if(period==='month')return dateKey(t)===dateKey(now);if(period==='week')return t>=Date.now()-7*86400000;return true;}
function selectedSettled(){return db.bets.filter(b=>settled(b)&&matchPeriod(stamp(b.settledAt||b.createdAt))).sort((a,b)=>stamp(a.settledAt||a.createdAt)-stamp(b.settledAt||b.createdAt));}
function sum(items,fn){return items.reduce((v,b)=>v+fn(b),0);}
function showPage(next){if(!$(next))return;page=next;document.querySelectorAll('.page').forEach(el=>el.classList.toggle('hidden',el.id!==next));document.querySelectorAll('.nav [data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===(next==='calendar'?'dashboard':next)));window.scrollTo(0,0);if(next==='dashboard')renderChart(selectedSettled());if(next==='calendar')renderCalendar();}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
document.querySelectorAll('[data-period]').forEach(b=>b.addEventListener('click',()=>{period=b.dataset.period;document.querySelectorAll('[data-period]').forEach(x=>x.classList.toggle('active',x.dataset.period===period));render();}));
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x.dataset.filter===filter));renderList();}));
$('search').addEventListener('input',renderList);
function entry(b,full){const row=document.createElement('div');row.className='entry';const left=document.createElement('div');left.className='entry-main';const n=document.createElement('div');n.className='entry-name';n.textContent=b.name;left.append(n);
const meta=document.createElement('div');meta.className='entry-meta';meta.textContent=[b.provider,b.selection,b.market].filter(Boolean).join(' · ');if(meta.textContent)left.append(meta);
const info=document.createElement('div');info.className='entry-meta';info.textContent=[dateLabel(stamp(b.createdAt)),eur(b.stake),'Quote '+Number(b.odds).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:3})].join(' · ');left.append(info);
const side=document.createElement('div');side.className='entry-side';const result=document.createElement('strong');result.textContent=settled(b)?signed(pnl(b)):'–';if(settled(b))result.className=pnl(b)>0?'good':pnl(b)<0?'bad':'';side.append(result);
const label=document.createElement(full?'button':'span');label.className='status '+b.result+(full?' quick-status':'');label.textContent=statusOf(b)+(full?' ⌄':'');if(full){label.type='button';label.setAttribute('aria-label','Ergebnis ändern: '+statusOf(b)+' – '+b.name);label.setAttribute('aria-haspopup','dialog');label.addEventListener('click',()=>openQuickStatus(b.id));}side.append(label);
if(full){const actions=document.createElement('div');actions.className='entry-actions';const edit=document.createElement('button');edit.type='button';edit.textContent='Bearbeiten';edit.addEventListener('click',()=>editBet(b));const del=document.createElement('button');del.type='button';del.className='delete';del.textContent='Löschen';del.addEventListener('click',()=>{if(confirm('Diesen Eintrag löschen?')&&commitBets(db.bets.filter(x=>x.id!==b.id),'Eintrag gelöscht')){const scroll=window.scrollY;render();window.scrollTo(0,scroll);toast('Eintrag gelöscht',true);}});actions.append(edit,del);side.append(actions);}
row.append(left,side);return row;}
function fillEntries(el,items,full){el.replaceChildren();if(!items.length){const e=document.createElement('div');e.className='empty';e.textContent='Keine Einträge vorhanden.';el.append(e);return;}items.forEach(b=>el.append(entry(b,full)));}
function renderList(){const term=$('search').value.toLowerCase().trim();const items=db.bets.filter(b=>(filter==='all'||b.result===filter)&&(!term||[b.name,b.provider,b.market,b.selection].some(x=>String(x||'').toLowerCase().includes(term)))).sort((a,b)=>stamp(b.createdAt)-stamp(a.createdAt));$('listCount').textContent=items.length+' Einträge';fillEntries($('entries'),items,true);}
function render(){const all=db.bets.filter(settled),items=selectedSettled(),open=db.bets.filter(b=>!settled(b)),pl=sum(items,pnl),monthLoss=Math.max(0,-sum(all.filter(b=>dateKey(stamp(b.settledAt||b.createdAt))===dateKey(Date.now())),pnl));setText('pl',signed(pl),pl);setText('balance',eur(db.starting+sum(all,pnl)));setText('periodLabel',({all:'Gesamt',year:'Dieses Jahr',month:'Dieser Monat',week:'Letzte 7 Tage'})[period]);setText('totalStake',eur(sum(items,b=>b.stake)));setText('openStake',eur(sum(open,b=>b.stake)));setText('openCount',open.length+' offene Einträge · gesamt');setText('settledCount',String(items.length));setText('monthLoss',eur(monthLoss),-monthLoss);
setText('limitText',db.monthly>0?eur(monthLoss)+' von '+eur(db.monthly):'Kein Limit festgelegt');$('limitBar').style.width=(db.monthly?Math.min(100,monthLoss/db.monthly*100):0)+'%';$('limitBar').classList.toggle('over',db.monthly>0&&monthLoss>=db.monthly);setText('limitMessage',db.monthly>0&&monthLoss>=db.monthly?'Verlustlimit erreicht. Eine Pause kann sinnvoll sein.':db.monthly>0?'Noch '+eur(Math.max(0,db.monthly-monthLoss))+' bis zum gesetzten Limit.':'Du kannst in den Einstellungen ein persönliches Verlustlimit festlegen.');
fillEntries($('recent'),db.bets.slice().sort((a,b)=>stamp(b.createdAt)-stamp(a.createdAt)).slice(0,4),false);
setText('statCount',items.length);setText('statStake',items.length?eur(sum(items,b=>b.stake)/items.length):'–');setText('statWins',items.filter(b=>b.result==='won').length);setText('statLosses',items.filter(b=>b.result==='lost').length);
const stakeSum=sum(items,b=>b.stake),won=items.filter(b=>b.result==='won').length;const percent=n=>n.toLocaleString('de-DE',{maximumFractionDigits:1})+' %';setText('statRoi',stakeSum?percent(100*pl/stakeSum):'–',pl);setText('statHit',items.length?percent(100*won/items.length):'–');setText('statOdds',items.length?(sum(items,b=>b.odds)/items.length).toLocaleString('de-DE',{maximumFractionDigits:2}):'–');let run=0,peak=0,dd=0;for(const b of items){run+=pnl(b);peak=Math.max(peak,run);dd=Math.max(dd,peak-run);}setText('statDD',eur(dd));$('oddsBreakdown').replaceChildren();for(const [label,min,max] of [['1,01–1,49',1,1.5],['1,50–1,99',1.5,2],['2,00–2,99',2,3],['3,00+',3,Infinity]]){const subset=items.filter(b=>b.odds>=min&&b.odds<max),net=sum(subset,pnl),row=document.createElement('div'),left=document.createElement('div'),detail=document.createElement('div'),value=document.createElement('strong');row.className='month-row';left.textContent=label;detail.className='sub';detail.textContent=subset.length+' Einträge';left.append(detail);value.textContent=signed(net);value.className=net>0?'good':net<0?'bad':'';row.append(left,value);$('oddsBreakdown').append(row);}
const monthGroups={};all.forEach(b=>{const k=dateKey(stamp(b.settledAt||b.createdAt));(monthGroups[k]??=[]).push(b);});$('months').replaceChildren();const groups=Object.keys(monthGroups).sort().reverse();for(const k of groups){const group=monthGroups[k], net=sum(group,pnl), row=document.createElement('div');row.className='month-row';const a=document.createElement('div'), t=document.createElement('div'),detail=document.createElement('div');t.textContent=new Date(k+'-01T12:00:00').toLocaleDateString('de-DE',{month:'long',year:'numeric'});detail.className='sub';detail.textContent=group.length+' abgeschlossene Einträge';a.append(t,detail);const b=document.createElement('strong');b.textContent=signed(net);b.className=net>0?'good':net<0?'bad':'';row.append(a,b);$('months').append(row);}if(!groups.length)$('months').textContent='Noch keine abgeschlossenen Einträge.';$('riskStatus').textContent=db.monthly>0?('Monatlicher Verlust: '+eur(monthLoss)+' / '+eur(db.monthly)):'Es wurde kein Verlustlimit festgelegt.';$('riskStatus').className=db.monthly>0&&monthLoss>=db.monthly?'alert':'sub';
let backup;try{backup=localStorage.getItem('bankroll_backup_at');}catch{}setText('backupStatus',db.bets.length+' lokal gespeicherte Einträge · Letztes Backup: '+(backup?new Date(Number(backup)).toLocaleString('de-DE'):'nicht registriert'));renderList();renderUndo();if(page==='dashboard')renderChart(items);if(page==='calendar')renderCalendar();}
function renderChart(items){const canvas=$('chart'),rect=canvas.getBoundingClientRect();if(!rect.width)return;const dpr=Math.min(devicePixelRatio||1,3),w=rect.width,h=175;canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);const c=canvas.getContext('2d');c.scale(dpr,dpr);let total=0;const values=[0,...items.map(b=>total+=pnl(b))],lo=Math.min(...values),hi=Math.max(...values),span=hi-lo||1,left=52,right=w-12,top=12,bottom=h-23;
const y=v=>hi===lo?(top+bottom)/2:bottom-(v-lo)/span*(bottom-top),x=i=>left+(right-left)*i/Math.max(values.length-1,1);
c.font='11px -apple-system, sans-serif';c.textBaseline='middle';c.fillStyle='#a1b0ae';c.strokeStyle='#344542';c.lineWidth=1;
for(let i=0;i<4;i++){const value=hi-(hi-lo)*i/3,yy=hi===lo?y(hi):top+(bottom-top)*i/3;if(hi===lo&&i>0)continue;c.beginPath();c.moveTo(left,yy);c.lineTo(right,yy);c.stroke();c.fillText(value.toLocaleString('de-DE',{maximumFractionDigits:0})+' €',0,yy);}
if(hi!==lo){c.setLineDash([4,4]);c.beginPath();c.moveTo(left,y(0));c.lineTo(right,y(0));c.stroke();c.setLineDash([]);}
const color=total<0?'#ff8c91':'#79e0b1';c.strokeStyle=color;c.lineWidth=2.7;c.lineCap='round';c.lineJoin='round';if(values.length>1){c.beginPath();c.moveTo(x(0),y(0));for(let i=1;i<values.length;i++)c.lineTo(x(i),y(values[i]));c.stroke();}
c.fillStyle=color;c.beginPath();c.arc(x(values.length-1),y(total),4,0,Math.PI*2);c.fill();c.fillStyle='#a1b0ae';c.textBaseline='alphabetic';if(items.length){c.fillText(dateLabel(stamp(items[0].settledAt||items[0].createdAt)),left,h-4);const end=dateLabel(stamp(items.at(-1).settledAt||items.at(-1).createdAt));if(items.length>1&&w>230)c.fillText(end,right-c.measureText(end).width,h-4);}setText('chartLabel',items.length+' Einträge');setText('chartCaption',items.length?'Kumuliertes Ergebnis im Zeitraum: '+signed(total):'Noch keine abgeschlossenen Einträge im Zeitraum.');}
window.addEventListener('resize',()=>{if(page==='dashboard')renderChart(selectedSettled());});
let calMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1,12),calSelected=dayKey(Date.now());
function calDateFor(b){return settled(b)?stamp(b.settledAt||b.createdAt):stamp(b.createdAt);}
function roundedSum(items){return Math.round(sum(items,pnl)*100)/100;}
function calDayItems(key){return db.bets.filter(b=>dayKey(calDateFor(b))===key).sort((a,b)=>calDateFor(b)-calDateFor(a));}
function calCompact(v){const sign=v>0?'+':v<0?'−':'';const a=Math.abs(v);if(a>=1000)return sign+(a/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+'k';return sign+a.toLocaleString('de-DE',{minimumFractionDigits:0,maximumFractionDigits:2});}
function renderCalendar(){
 const year=calMonth.getFullYear(),month=calMonth.getMonth(),key=dateKey(calMonth);
 const monthItems=db.bets.filter(b=>dateKey(calDateFor(b))===key);
 const completed=monthItems.filter(settled),net=roundedSum(completed);
 setText('calMonth',calMonth.toLocaleDateString('de-DE',{month:'long',year:'numeric'}));
 setText('calTotal',signed(net),net);setText('calCount',completed.length+' abgerechnet');
 const grid=$('calGrid');grid.replaceChildren();
 const offset=(new Date(year,month,1).getDay()+6)%7,days=new Date(year,month+1,0).getDate();
 const group={};for(const b of monthItems){const k=dayKey(calDateFor(b));(group[k]??=[]).push(b);}
 for(let i=0;i<offset;i++){const blank=document.createElement('span');blank.className='cal-cell blank';blank.setAttribute('aria-hidden','true');grid.append(blank);}
 for(let d=1;d<=days;d++){
  const day=dayKey(new Date(year,month,d,12)),entries=group[day]||[],finished=entries.filter(settled),pending=entries.filter(b=>!settled(b)).length,total=roundedSum(finished);
  const el=document.createElement('button');el.type='button';el.className='cal-cell '+(finished.length?(total>0?'positive':total<0?'negative':'neutral'):pending?'pending':'');
  if(day===calSelected)el.classList.add('selected');if(day===dayKey(Date.now()))el.classList.add('today');
  el.setAttribute('aria-label',dateLabel(new Date(day+'T12:00:00'))+' · '+signed(total)+' · '+pending+' offen');
  el.setAttribute('aria-pressed',String(day===calSelected));el.dataset.day=day;
  const date=document.createElement('span');date.className='cal-date';date.textContent=String(d);el.append(date);
  if(finished.length){const amount=document.createElement('span');amount.className='cal-amount';amount.textContent=calCompact(total);el.append(amount);}
  if(pending){const dot=document.createElement('span');dot.className='cal-open-dot';dot.title=pending+' offen';el.append(dot);}
  el.addEventListener('click',()=>{calSelected=day;renderCalendar();});grid.append(el);
 }
 const items=calDayItems(calSelected),dayTotal=roundedSum(items.filter(settled)),open=items.filter(b=>!settled(b)).length;
 setText('calDayTitle',new Date(calSelected+'T12:00:00').toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'}));
 setText('calDayTotal',signed(dayTotal),dayTotal);setText('calDayCount',items.length+' Einträge · '+open+' offen');
 fillEntries($('calEntries'),items,true);
}
function stepCalendar(n){calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()+n,1,12);calSelected=dateKey(calMonth)+'-01';renderCalendar();}
$('calPrev').onclick=()=>stepCalendar(-1);$('calNext').onclick=()=>stepCalendar(1);$('calToday').onclick=()=>{const d=new Date();calMonth=new Date(d.getFullYear(),d.getMonth(),1,12);calSelected=dayKey(d);renderCalendar();};

const fieldIds=['provider','type','name','selection','market','odds','stake','fee','possiblePayout','actualPayout','result','eventAt'];
const numeric=['odds','stake','fee','possiblePayout','actualPayout'];
function syncStatus(){const res=$('result').value;$('actualWrap').classList.toggle('hidden',!['won','cashout','void'].includes(res));$('actualPayout').required=res==='cashout';$('settledDateWrap').classList.toggle('hidden',res==='open');$('settledDate').required=res!=='open';if(res!=='open'&&!$('settledDate').value)$('settledDate').value=dayKey(Date.now());}
$('result').addEventListener('change',syncStatus);
function clearScan(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview').classList.add('hidden');$('preview').removeAttribute('src');$('screenshot').value='';$('ocrDetails').classList.add('hidden');$('ocrText').value='';$('ocrMessage').textContent='';$('ocrProgress').classList.add('hidden');ocrSource=null;}
function resetForm(){editing=null;$('betForm').reset();$('createdDate').value=dayKey(Date.now());$('settledDate').value=dayKey(Date.now());$('formCaption').textContent='Manuell bearbeitbar';$('formTitle').textContent='Wette erfassen';$('saveBet').textContent='Eintrag speichern';$('cancelEdit').classList.add('hidden');$('scanBox').classList.remove('hidden');$('formMessage').textContent='';syncStatus();clearScan();}
function editBet(b){if(ocrBusy){toast('Bitte Texterkennung abwarten.');return;}if(batch&&!confirm('Laufenden Mehrfach-Import verwerfen?'))return;if(batch)endBatch();resetForm();editing=b.id;$('formTitle').textContent='Eintrag bearbeiten';$('saveBet').textContent='Änderungen speichern';$('cancelEdit').classList.remove('hidden');$('scanBox').classList.add('hidden');fieldIds.forEach(k=>{if(k==='result')$(k).value=RESULTS[b.result]?b.result:'open';else $(k).value=numeric.includes(k)?fmt(b[k]):b[k]??'';});$('createdDate').value=dayKey(stamp(b.createdAt));$('settledDate').value=b.settledAt?dayKey(stamp(b.settledAt)):dayKey(Date.now());syncStatus();showPage('add');}
$('cancelEdit').onclick=()=>{resetForm();showPage('bets');};
function formValues(){
 const f={};for(const k of fieldIds){const v=$(k).value.trim();f[k]=numeric.includes(k)?num(v):v;}
 if(!f.name||!Number.isFinite(f.odds)||f.odds<=1||!Number.isFinite(f.stake)||f.stake<=0||numeric.slice(2).some(k=>f[k]!==null&&(!Number.isFinite(f[k])||f[k]<0))){setText('formMessage','Bitte Bezeichnung, gültige Quote und positiven Einsatz eingeben. Optionale Beträge müssen nichtnegativ sein.');return null;}
 if(!Object.hasOwn(RESULTS,f.result)){setText('formMessage','Bitte einen gültigen Status auswählen.');return null;}
 if(f.result==='cashout'&&f.actualPayout===null){setText('formMessage','Bitte die tatsächliche Cash-out-Auszahlung eingeben.');return null;}
 const old=editing?db.bets.find(x=>x.id===editing):null;
 const createdAt=old&&dayKey(stamp(old.createdAt))===$('createdDate').value?old.createdAt:new Date($('createdDate').value+'T12:00:00').getTime();
 if(!Number.isFinite(createdAt)){setText('formMessage','Bitte ein gültiges Erfassungsdatum wählen.');return null;}
 let settledAt=null;if(f.result!=='open'){const value=$('settledDate').value;settledAt=old?.settledAt&&dayKey(stamp(old.settledAt))===value?old.settledAt:new Date(value+'T12:00:00').getTime();if(!Number.isFinite(settledAt)){setText('formMessage','Bitte ein gültiges Abrechnungsdatum wählen.');return null;}}
 return {...f,createdAt,settledAt};
}
function similarBet(b,f){return b.name.toLowerCase()===f.name.toLowerCase()&&b.odds===f.odds&&b.stake===f.stake&&(b.selection||'')===f.selection&&(b.market||'')===f.market&&((b.eventAt&&f.eventAt&&b.eventAt===f.eventAt)||dayKey(stamp(b.createdAt))===dayKey(f.createdAt));}
function makeBet(f,old=null){return {...old,...f,id:old?.id??(String(Date.now())+'_'+Math.random().toString(36).slice(2)),settledAt:f.settledAt};}
$('betForm').addEventListener('submit',e=>{
 e.preventDefault();if(ocrBusy){toast('Bitte Texterkennung abwarten.');return;}
 const f=formValues();if(!f)return;
 if(batch){confirmBatchItem(f);return;}
 const old=editing?db.bets.find(x=>x.id===editing):null;
 if(!old&&db.bets.some(b=>similarBet(b,f))&&!confirm('Ein sehr ähnlicher Eintrag ist vorhanden. Trotzdem speichern?'))return;
 const b=makeBet(f,old),message=old?'Eintrag aktualisiert':'Eintrag gespeichert';
 if(!commitBets(old?db.bets.map(x=>x.id===old.id?b:x):[...db.bets,b],message))return;
 resetForm();render();showPage('bets');toast(message,true);
});
$('starting').value=fmt(db.starting);$('monthly').value=fmt(db.monthly);
$('saveSettings').onclick=()=>{const s=num($('starting').value)??0,m=num($('monthly').value)??0;if(!Number.isFinite(s)||s<0||!Number.isFinite(m)||m<0){alert('Bitte nichtnegative Beträge eingeben.');return;}db.starting=s;db.monthly=m;save();render();toast('Einstellungen gespeichert');};
function download(content,type,name){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
$('exportJson').onclick=()=>{download(JSON.stringify(db,null,2),'application/json','bankroll-backup.json');try{localStorage.setItem('bankroll_backup_at',String(Date.now()));}catch{}render();};
$('exportCsv').onclick=()=>{const rows=[['Datum','Anbieter','Wettart','Begegnung','Auswahl','Wettmarkt','Quote','Einsatz','Gebühr','Mögliche Auszahlung','Tatsächliche Auszahlung','Status','Profit/Loss','Spieltermin'],...db.bets.map(b=>[dateLabel(stamp(b.createdAt)),b.provider,b.type,b.name,b.selection,b.market,fmt(b.odds),fmt(b.stake),fmt(b.fee),fmt(b.possiblePayout),fmt(b.actualPayout),statusOf(b),settled(b)?fmt(pnl(b)):'',b.eventAt])];const cell=v=>{let s=String(v??'');if(/^[=+@-]/.test(s)&&Number.isNaN(Number(s.replace(',','.'))))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};download('\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n'),'text/csv;charset=utf-8','wetten-verlauf.csv');};
$('importBtn').onclick=()=>{if(ocrBusy||batch){toast('Bitte den Screenshot-Import zuerst abschließen oder abbrechen.');return;}$('importFile').click();};
$('importFile').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const data=JSON.parse(await file.text());if(!Array.isArray(data.bets)||!Number.isFinite(data.starting)||data.starting<0||!Number.isFinite(data.monthly)||data.monthly<0||!data.bets.every(b=>b&&typeof b.name==='string'&&Number.isFinite(b.odds)&&b.odds>1&&Number.isFinite(b.stake)&&b.stake>0&&Object.hasOwn(RESULTS,b.result)))throw Error('Ungültiges Backup');if(confirm('Alle aktuellen Daten durch dieses Backup ersetzen?')){const oldDb=db;db={...data,bets:data.bets.map((b,i)=>({...b,id:String(b.id??('import_'+Date.now()+'_'+i)),createdAt:stamp(b.createdAt)}))};if(!save()){db=oldDb;return;}lastUndo=null;$('starting').value=fmt(db.starting);$('monthly').value=fmt(db.monthly);render();toast('Backup geladen');}}catch{alert('Backup konnte nicht gelesen werden.');}finally{e.target.value='';}};
function loadOCR(){return new Promise((resolve,reject)=>{if(window.Tesseract){resolve(window.Tesseract);return;}const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';script.async=true;script.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(Error('Bibliothek fehlt'));script.onerror=()=>{script.remove();reject(Error('OCR-Bibliothek konnte nicht geladen werden'));};document.head.append(script);});}
function applyOCR(text){const parsed=window.parseBetSlip(text);for(const k of fieldIds)$(k).value=k==='result'?'open':'';for(const [k,v] of Object.entries(parsed.fields))if($(k)&&fieldIds.includes(k))$(k).value=numeric.includes(k)?fmt(v):v;syncStatus();const required=['name','odds','stake'];const recognized=required.filter(k=>parsed.fields[k]!==undefined).length;setText('ocrMessage',recognized===3?'Erkennung abgeschlossen. Bitte alle Angaben überprüfen.':'Screenshot teilweise erkannt. Bitte fehlende Angaben ergänzen.');setText('formMessage',parsed.warnings.join(' '));}
function previewFile(file){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(file);$('preview').src=previewUrl;$('preview').classList.remove('hidden');}
let ocrProgressIndex=0,ocrProgressCount=1;
async function recognizeFile(file){
 try{const T=await loadOCR();if(!worker){worker=await T.createWorker(['deu','eng'],1,{logger:m=>{
  const progress=typeof m.progress==='number'?m.progress:0;const actual=m.status==='recognizing text'?progress:0;
  $('ocrBar').style.width=Math.round((ocrProgressIndex+actual)/ocrProgressCount*100)+'%';
  setText('ocrMessage','Screenshot '+(ocrProgressIndex+1)+' von '+ocrProgressCount+' · '+(m.status==='recognizing text'?'Text wird erkannt … '+Math.round(progress*100)+' %':'OCR wird vorbereitet …'));
 }});}
 const r=await worker.recognize(file),text=r?.data?.text?.trim()||'';
 return {file,text,error:!text};
 }catch(err){console.error(err);if(worker){try{await worker.terminate();}catch{}worker=null;}return {file,text:'',error:true};}
}
function endBatch(){
 batch=null;refreshingBatch=false;$('batchPanel').classList.add('hidden');$('chooseScreenshot').disabled=false;$('saveBet').disabled=false;$('saveBet').textContent='Eintrag speichern';$('formTitle').textContent='Wette erfassen';
}
function readDraft(){const fields={};for(const k of [...fieldIds,'createdDate','settledDate'])fields[k]=$(k).value;return {fields,message:$('formMessage').textContent,text:$('ocrText').value};}
function storeBatchDraft(){if(batch&&!refreshingBatch){const item=batch.items[batch.index];item.draft=readDraft();}}
function updateBatchUi(){
 if(!batch)return;
 const items=batch.items,idx=batch.index,item=items[idx],verified=items.filter(x=>x.verified&&!x.skipped).length,skipped=items.filter(x=>x.skipped).length;
 setText('batchIndex','Screenshot '+(idx+1)+' von '+items.length);setText('formCaption',(idx+1)+' / '+items.length+' Screenshots');setText('batchCounts',verified+' geprüft · '+skipped+' übersprungen');
 $('batchChecklist').replaceChildren();items.forEach((v,i)=>{const chip=document.createElement('button');chip.type='button';chip.className='batch-item'+(v.verified&&!v.skipped?' checked':'')+(v.skipped?' skipped':'')+(i===idx?' current':'');chip.textContent=(i+1)+(v.skipped?' ×':v.verified?' ✓':'');chip.setAttribute('aria-label','Screenshot '+(i+1)+(v.skipped?', übersprungen':v.verified?', geprüft':', noch nicht geprüft'));chip.setAttribute('aria-pressed',String(i===idx));chip.addEventListener('click',()=>showBatchItem(i));$('batchChecklist').append(chip);});
 $('batchPrev').disabled=idx===0;$('batchNext').disabled=idx===items.length-1;
 setText('batchSkip',item.skipped?'Einbeziehen':'Überspringen');$('saveBet').disabled=item.skipped||ocrBusy;$('saveBet').textContent=item.verified?'Prüfung bestätigen':'Eintrag als geprüft markieren';
 const ready=verified+skipped===items.length&&verified>0;
 $('batchSave').disabled=!ready;
 setText('batchSave',verified+' geprüfte Einträge speichern');
 setText('batchHelp',ready?'Alle ausgewählten Screenshots geprüft. Gemeinsam speichern.':item.skipped?'Dieser Screenshot wird nicht gespeichert.':item.verified?'Geprüft. Änderungen am Formular müssen erneut bestätigt werden.':'Angaben unten kontrollieren und als geprüft markieren.');
}
function showBatchItem(index){
 if(!batch||index<0||index>=batch.items.length)return;
 if(batch.displayed)storeBatchDraft();
 batch.index=index;batch.displayed=true;refreshingBatch=true;
 const item=batch.items[index];previewFile(item.file);$('ocrDetails').classList.remove('hidden');$('ocrText').value=item.text||'';$('createdDate').value=dayKey(Date.now());$('settledDate').value=dayKey(Date.now());
 if(item.draft){for(const [k,v] of Object.entries(item.draft.fields))$(k).value=v;$('ocrText').value=item.draft.text;setText('formMessage',item.draft.message);syncStatus();}
 else if(item.text){applyOCR(item.text);}
 else{for(const k of fieldIds)$(k).value=k==='result'?'open':'';syncStatus();setText('formMessage','Kein Text erkannt. Angaben manuell erfassen oder diesen Screenshot überspringen.');}
 setText('ocrMessage',item.error?'Screenshot nicht automatisch erkannt. Manuell prüfen.':'Screenshot bereit zur Prüfung.');
 refreshingBatch=false;updateBatchUi();
}
function invalidateBatchItem(){
 if(!batch||refreshingBatch)return;const item=batch.items[batch.index];
 if(item.verified){item.verified=null;updateBatchUi();}
}
$('betForm').addEventListener('input',invalidateBatchItem);
$('betForm').addEventListener('change',invalidateBatchItem);
function confirmBatchItem(f){
 if(!batch||batch.items[batch.index].skipped)return;
 const item=batch.items[batch.index];item.verified={...f};setText('formMessage','Eintrag geprüft.');storeBatchDraft();
 const next=batch.items.findIndex((x,i)=>i>batch.index&&!x.verified&&!x.skipped);
 const start=batch.items.findIndex(x=>!x.verified&&!x.skipped);
 if(next>=0)showBatchItem(next);else if(start>=0)showBatchItem(start);else{updateBatchUi();$('batchPanel').scrollIntoView({block:'nearest',behavior:'smooth'});}
 toast('Screenshot als geprüft markiert');
}
$('batchPrev').onclick=()=>showBatchItem(batch.index-1);$('batchNext').onclick=()=>showBatchItem(batch.index+1);
$('batchSkip').onclick=()=>{if(!batch)return;storeBatchDraft();const item=batch.items[batch.index];item.skipped=!item.skipped;if(item.skipped)item.verified=null;updateBatchUi();};
$('batchCancel').onclick=()=>{if(batch&&confirm('Mehrfach-Import verwerfen? Noch nicht gespeicherte Entwürfe gehen verloren.')){endBatch();resetForm();}};
$('batchSave').onclick=()=>{
 if(!batch||ocrBusy)return;storeBatchDraft();
 if(batch.items.some(x=>!x.skipped&&!x.verified))return;
 const drafts=batch.items.filter(x=>x.verified&&!x.skipped).map(x=>x.verified);if(!drafts.length)return;
 let dup=0;const checked=[...db.bets];
 for(const f of drafts){if(checked.some(x=>similarBet(x,f)))dup++;checked.push(f);}
 if(dup&&!confirm(dup+' sehr ähnliche Einträge erkannt (auch innerhalb des Imports). Alle geprüften Einträge trotzdem speichern?'))return;
 const result=drafts.map(f=>makeBet(f));
 if(!commitBets([...db.bets,...result],result.length+' Einträge importiert'))return;
 endBatch();resetForm();render();showPage('bets');toast(result.length+' Einträge gespeichert',true);
};
$('chooseScreenshot').onclick=()=>$('screenshot').click();
$('parseAgain').onclick=()=>{applyOCR($('ocrText').value);invalidateBatchItem();};
$('screenshot').addEventListener('change',async e=>{
 const files=Array.from(e.target.files||[]);if(!files.length||ocrBusy||batch)return;
 if(files.length>20){e.target.value='';toast('Bitte maximal 20 Screenshots pro Import auswählen.');return;}
 if($('name').value.trim()&&!confirm('Aktuell eingegebene Angaben durch die Screenshot-Erkennung ersetzen?')){e.target.value='';return;}
 ocrBusy=true;$('chooseScreenshot').disabled=true;$('saveBet').disabled=true;$('ocrDetails').classList.add('hidden');$('ocrText').value='';$('formMessage').textContent='';$('ocrProgress').classList.remove('hidden');$('ocrBar').style.width='0%';
 ocrProgressCount=files.length;const results=[];
 try{
 for(let i=0;i<files.length;i++){ocrProgressIndex=i;previewFile(files[i]);setText('ocrMessage','Screenshot '+(i+1)+' von '+files.length+' wird erkannt …');results.push(await recognizeFile(files[i]));$('ocrBar').style.width=Math.round((i+1)/files.length*100)+'%';}
 if(results.length===1){const item=results[0];$('ocrDetails').classList.remove('hidden');$('ocrText').value=item.text;$('createdDate').value=dayKey(Date.now());$('settledDate').value=dayKey(Date.now());
 if(item.text)applyOCR(item.text);else{for(const k of fieldIds)$(k).value=k==='result'?'open':'';syncStatus();setText('ocrMessage','Texterkennung nicht verfügbar. Internetverbindung prüfen oder Angaben manuell erfassen.');}}
 else{batch={items:results.map(x=>({...x,verified:null,skipped:false,draft:null})),index:0,displayed:false};$('batchPanel').classList.remove('hidden');$('formTitle').textContent='Mehrfach-Import';showBatchItem(0);}
 }finally{ocrBusy=false;$('chooseScreenshot').disabled=!!batch;$('saveBet').disabled=false;$('ocrProgress').classList.add('hidden');e.target.value='';if(batch)updateBatchUi();}
});
// Quick status: use the same local dataset and exact payout calculation.
let quickId=null;
const quickDialog=$('quickDialog');
function openQuickStatus(id){
 const b=db.bets.find(x=>x.id===id);if(!b)return;
 quickId=id;
 $('quickName').textContent=[b.name,b.selection,b.market].filter(Boolean).join(' · ');
 $('quickOptions').classList.remove('hidden');
 $('quickCashoutForm').classList.add('hidden');
 $('quickPayout').value='';
 $('quickError').textContent='';
 document.querySelectorAll('[data-quick]').forEach(btn=>{const selected=btn.dataset.quick===b.result;btn.classList.toggle('selected',selected);btn.setAttribute('aria-pressed',String(selected));});
 quickDialog.showModal();
}
function closeQuickStatus(){quickId=null;if(quickDialog.open)quickDialog.close();}
function updateQuickStatus(next,cashPayout=null){
 const b=db.bets.find(x=>x.id===quickId);
 if(!b||!Object.hasOwn(RESULTS,next))return false;
 if(next==='cashout'&&(!Number.isFinite(cashPayout)||cashPayout<0))return false;
 if(b.result===next&&next!=='cashout'){closeQuickStatus();return true;}
 const replacement={...b,result:next,actualPayout:next==='cashout'?cashPayout:null,settledAt:next==='open'?null:(b.result!=='open'&&b.settledAt?b.settledAt:Date.now())};
 if(!commitBets(db.bets.map(x=>x.id===b.id?replacement:x),'Ergebnis geändert'))return false;
 const scroll=window.scrollY;
 closeQuickStatus();
 render();
 window.scrollTo(0,scroll);
 toast('Ergebnis: '+RESULTS[next],true);
 return true;
}
document.querySelectorAll('[data-quick]').forEach(btn=>btn.addEventListener('click',()=>{
 const next=btn.dataset.quick;
 const b=db.bets.find(x=>x.id===quickId);if(!b)return;
 if(next==='cashout'){
  $('quickOptions').classList.add('hidden');$('quickCashoutForm').classList.remove('hidden');$('quickError').textContent='';
  $('quickPayout').value=b.result==='cashout'?fmt(b.actualPayout):'';$('quickPayout').focus();
 }else updateQuickStatus(next);
}));
$('quickClose').onclick=closeQuickStatus;
$('quickBack').onclick=()=>{$('quickCashoutForm').classList.add('hidden');$('quickOptions').classList.remove('hidden');$('quickError').textContent='';};
$('quickCashoutForm').addEventListener('submit',e=>{e.preventDefault();const n=num($('quickPayout').value);if(n===null||!Number.isFinite(n)||n<0){$('quickError').textContent='Bitte einen gültigen Auszahlungsbetrag eingeben.';return;}updateQuickStatus('cashout',n);});
quickDialog.addEventListener('cancel',e=>{e.preventDefault();closeQuickStatus();});
quickDialog.addEventListener('click',e=>{if(e.target===quickDialog){const r=quickDialog.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)closeQuickStatus();}});
resetForm();render();
if('serviceWorker' in navigator&&location.protocol==='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(console.error));
