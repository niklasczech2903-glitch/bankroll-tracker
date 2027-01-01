/* Local text parser; intentionally conservative about uncertain fields. */
(function(root){
  const money = /(?:\d{1,3}(?:[.\s]\d{3})+|\d+)[,.]\d{2}\s*(?:€|EUR)?/gi;
  const amount = s=>{const x=String(s).replace(/[^\d.,-]/g,'');return Number((x.includes(',')?x.replace(/\./g,'').replace(',','.'):x));};
  function getMoney(line){const ms=String(line||'').match(money);return ms?.length?amount(ms[ms.length-1]):null}
  function parse(text){
    const lines=String(text||'').replace(/\r/g,'').split('\n').map(l=>l.trim().replace(/\s+/g,' ')).filter(Boolean);
    const joined=lines.join('\n'), get=(re)=>lines.findIndex(l=>re.test(l)), afterLabel=(re)=>{
      const i=get(re);if(i<0)return null;
      const tail=lines[i].replace(re,'');let m=getMoney(tail);
      if(m===null && lines[i+1] && /^[\s€\d.,]+(?:EUR)?$/i.test(lines[i+1]))m=getMoney(lines[i+1]);return m;
    };
    const f={}, warnings=[];
    if(/betano/i.test(joined))f.provider='Betano';else if(/tipico/i.test(joined))f.provider='Tipico';else if(/bwin/i.test(joined))f.provider='bwin';else if(/bet365/i.test(joined))f.provider='bet365';
    const typeIndex=get(/\b(Einzelwette|Kombiwette|Systemwette)\b/i);
    if(typeIndex>=0){const t=lines[typeIndex].match(/\b(Einzelwette|Kombiwette|Systemwette)\b/i)[1];f.type=t[0].toUpperCase()+t.slice(1).toLowerCase();const q=lines[typeIndex].match(/\b(\d{1,3}[.,]\d{2,3})\s*$/);if(q&&!/€\s*$/.test(lines[typeIndex]))f.odds=amount(q[1]);}
    f.stake=afterLabel(/^(?:Gesamt)?Einsatz\s*:?\s*/i);
    if(f.stake===null&&typeIndex>=0){const m=lines[typeIndex].match(/(\d+[.,]\d{2})\s*€/);if(m)f.stake=amount(m[1]);}
    f.fee=afterLabel(/^(?:Gebühr|Wettsteuer|Steuer)(?:\s*\d+(?:[,.]\d+)?\s*%)?\s*:?\s*/i);
    f.possiblePayout=afterLabel(/^(?:Mögliche?r?\s+(?:Gewinne?|Auszahlung)|Möglicher\s+Gewinn|Pot(?:enzielle|entielle)?\.?\s+Auszahlung|Max\.?\s+Gewinn)\s*:?\s*/i);
    f.actualPayout=afterLabel(/^(?:Tatsächliche\s+Auszahlung|Ausgezahlt|Auszahlung|Cash[ -]?out\s+Auszahlung)\s*:?\s*/i);
    const explicit=lines.filter(l=>/^(?:Status\s*:?\s*)?(Gewonnen|Verloren|Offen|Ausstehend|Annulliert|Storniert|Cash[ -]?out)(?:\s*[✓✕✔✖])?$/i.test(l));
    if(explicit.length){const s=explicit[0].toLowerCase();f.result=/verloren/.test(s)?'lost':/gewonnen/.test(s)?'won':/annulliert|storniert/.test(s)?'void':/cash/.test(s)?'cashout':'open';}
    else {f.result='open';warnings.push('Status nicht eindeutig: bitte prüfen.');}
    const dateRe=/(\d{1,2})[./](\d{1,2})[./](\d{4})(?:\s*[,|]?\s*(\d{1,2}):(\d{2}))?/;
    const eventLines=lines.map((l,i)=>({l,i,m:l.match(dateRe)})).filter(x=>x.m);
    const event=eventLines.find(x=>x.i>typeIndex&&/\s[-–—]\s/.test(x.l))||eventLines.find(x=>x.i>typeIndex);
    if(event){const [,day,month,year,h='00',min='00']=event.m;f.eventAt=year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0')+'T'+h.padStart(2,'0')+':'+min;const n=event.l.replace(dateRe,'').replace(/[,|–-]\s*$/,'').trim();if(n.length>3)f.name=n;
      if(!f.name&&event.i>0&&/\s[-–—]\s/.test(lines[event.i-1]))f.name=lines[event.i-1];}
    if(!f.name){const i=get(/\S+\s[-–—]\s\S+/);if(i>=0)f.name=lines[i].replace(dateRe,'').trim();}
    const end=event?event.i:get(/^(?:Gesamt)?Einsatz\b/i);
    if(typeIndex>=0&&end>typeIndex+1){const candidates=lines.slice(typeIndex+1,end).filter(l=>!/^\d+[.,]\d+$/.test(l)&&!/^(?:Status|Ausstehend|Offen|Einzelwette|Einsatz)\b/i.test(l));if(candidates.length){
      const first=candidates[0], q=first.match(/\b(\d{1,3}[.,]\d{2,3})\s*$/);if(q&&f.odds===undefined)f.odds=amount(q[1]);
      f.selection=first.replace(/\b\d{1,3}[.,]\d{2,3}\s*$/,'').replace(/^[^\p{L}\p{N}]+/u,'').trim();if(candidates.length>1)f.market=candidates[1];}
    }
    if(f.type==='Kombiwette'||f.type==='Systemwette')warnings.push('Mehrfachwetten: einzelne Auswahlen und Gesamtquote bitte kontrollieren.');
    for(const k of ['name','odds','stake'])if(!f[k])warnings.push(({name:'Begegnung',odds:'Quote',stake:'Einsatz'})[k]+' nicht sicher erkannt.');
    if(f.possiblePayout===null)warnings.push('Mögliche Auszahlung nicht erkannt.');
    const clean=Object.fromEntries(Object.entries(f).filter(([k,v])=>v!==null&&v!==undefined&&v!==''));
    return {fields:clean,warnings};
  }
  root.parseBetSlip=parse;
  if(typeof module!=='undefined')module.exports={parseBetSlip:parse};
})(typeof globalThis!=='undefined'?globalThis:this);
