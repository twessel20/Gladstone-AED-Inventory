(()=>{
'use strict';
const terminalType=type=>/^(Destroyed|Final Disposal)$/i.test(String(type||'').trim());
function day(value){
  const d=String(value||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return '';
  const t=new Date(d+'T12:00:00Z');
  return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===d?d:'';
}
function terminal(a){
  return (a?.lifecycle||[]).map((entry,index)=>({entry,index,date:day(entry.date||entry.time)}))
    .filter(x=>terminalType(x.entry.type))
    .sort((x,y)=>(x.date||'9999-12-31').localeCompare(y.date||'9999-12-31')||x.index-y.index)[0]||null;
}
function latestOperationalDay(a){
  return [...(a?.lifecycle||[]).map(e=>day(e.date||e.time)),
    ...(a?.checks||[]).map(c=>day(c.date)),
    ...(a?.deps||[]).flatMap(d=>[day(d.date),d.rts?day(d.rtsDate):''])]
    .filter(Boolean).sort().at(-1)||'';
}
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
window.GFDAEDLifecycleClosure={terminalType,terminal,day,latestOperationalDay,localDay};
})();
