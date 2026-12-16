(()=>{
'use strict';
const text=v=>String(v??'').trim();
const esc=v=>text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function day(v){
  const d=text(v).slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return '';
  const t=new Date(d+'T12:00:00Z');
  return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===d?d:'';
}
function shown(v){
  const s=text(v);
  if(/^\d{4}-(0[1-9]|1[0-2])$/.test(s))return s.slice(5)+'/'+s.slice(0,4);
  const d=day(s);return d?d.slice(5,7)+'/'+d.slice(8,10)+'/'+d.slice(0,4):'Not documented';
}
const field=(label,v)=>text(v)?label+': '+text(v):'';
const dated=(label,v)=>text(v)?label+': '+shown(v):'';
const details=(...parts)=>parts.filter(Boolean).join(' · ');
function compileHistory(a,audit=[]){
  const rows=[],closure=window.GFDAEDLifecycleClosure.terminal(a);
  const add=(date,kind,who,detail,meta={})=>rows.push({date:day(date),kind:text(kind),who:text(who),detail:text(detail),...meta});
  for(const c of a.checks||[]){
    add(c.date,c.returnToService?.kind==='quarterly-recheck'?'Returned to service / Quarterly check':'Physical inspection',c.inspector,details(field('Result',c.auditResult),field('Status',c.status),dated('Status effective',c.statusDate),field(c.date>='2027-01-01'&&c.zollChecklist?.version?'Power cycle / green check':'Ready indicator',c.ready),field('Physical condition',c.physical),...(c.date>='2027-01-01'&&c.zollChecklist?.version?[field('Housing',c.zollChecklist.housing),field('Electrode connection / seal',c.zollChecklist.electrodes),field('Cable integrity',c.zollChecklist.cables)]:[]),field('Adult pads',c.adult),dated('Adult pads expire',c.adultExp),field('Pediatric pads',c.ped),dated('Pediatric pads expire',c.pedExp),field('Battery',c.battery),dated('Battery expires',c.batteryExp),field('Accessories',c.accessories),field('Notes',c.notes),field('Status notes',c.statusNotes),c.signature?'Inspector signature on file':''));
  }
  for(const d of a.deps||[]){
    add(d.date,'Deployment',d.by,details(field('Incident/report',d.report),field('Agency',d.agency),field('Agency report',d.agencyReport),window.GFDAEDDeploymentExport.reportNote(d),d.adultPadsUsed?'Adult pads used':'',d.pediatricPadsUsed?'Pediatric pads used':'',(d.padsUsed||d.pads)&&!d.adultPadsUsed&&!d.pediatricPadsUsed?'Pads used':'',field('Notes',d.notes)));
    if(d.rts||d.rtsDate){
      add(d.rtsDate,'Returned to service',d.rtsBy,details(field('Related incident/report',d.report),field('Adult pads',d.returnPads),dated('Adult pads expire',d.returnAdultExp),field('Pediatric pads',d.returnPedPads),dated('Pediatric pads expire',d.returnPedExp),field('Battery',d.returnBattery),dated('Battery expires',d.returnBatteryExp),d.batteryReplacementConfirmed?'Battery replacement confirmed':'',(d.internalReportReadExported||d.eventDataExtracted)?'Internal AED report read/exported':'',d.operationalTestPassed?'Operational test passed':'',field('Notes',d.returnNotes)));
    }
  }
  for(const e of a.lifecycle||[]){
    add(e.date||e.time,e.type||'Lifecycle event',e.by||e.who,details(e.notes||e.detail,field('From',details(e.fromLocation,e.fromDescriptor,e.fromGroup)),field('To',details(e.toLocation,e.toDescriptor,e.toGroup)),field('Swapped with',e.swapSerial),field('Repair facility',e.repairFacility),field('Disposition',e.disposition),field('Replacement serial',e.replacementSerial),field('Witness',e.witnessName),e.signature?'Documenter signature on file':'',e.witnessSignature?'Witness signature on file':'',e.photos?.length?e.photos.length+' photo(s) on file':''),{isTerminal:closure?.entry===e,recordedAt:e.time,explicitTerminal:window.GFDAEDLifecycleClosure.terminalType(e.type)});
  }
  if(a.endOfLifeDate&&!rows.some(r=>r.date===day(a.endOfLifeDate)&&/disposal|retired|end of life|destroyed|beyond repair/i.test(r.kind))){
    add(a.endOfLifeDate,'End of life / final disposition','',details(field('Disposition',a.endOfLifeDisposition),field('Replacement serial',a.replacementSerial)));
  }
  // The audit trail can include edits or removals not represented in current event records.
  // Keep it distinct so an audit entry never masquerades as an additional physical event.
  for(const e of audit){
    if(String(e.id)!==String(a.id))continue;
    const labels={adult:'Adult pads',ped:'Pediatric pads',battery:'Battery'};
    const changes=(Array.isArray(e.componentChanges)?e.componentChanges:[]).filter(c=>Object.hasOwn(labels,c.key))
      .map(c=>labels[c.key]+' expiration: '+(c.before?shown(c.before)+' → ':'')+(c.after?shown(c.after):'Cleared'));
    add(e.time||e.date,'Audit log: '+(e.type||'Activity'),e.who||e.by,details(e.detail||e.notes,...changes),{audit:true,recordedAt:e.time});
  }
  rows.sort((a,b)=>(a.date||'9999-12-31').localeCompare(b.date||'9999-12-31'));
  if(!closure)return {timeline:rows,review:[]};
  const timeline=[],review=[],last=rows.find(r=>r.isTerminal);
  for(const r of rows){
    if(r.isTerminal)continue;
    const sameDayLater=r.date===closure.date&&r.recordedAt&&closure.entry.time&&r.recordedAt>closure.entry.time;
    if(r.explicitTerminal||r.date&&closure.date&&r.date>closure.date||sameDayLater)review.push(r);
    else timeline.push(r);
  }
  if(last)timeline.push(last);
  return {timeline,review};
}
function compile(a,audit=[]){return compileHistory(a,audit).timeline}

function wrapRows(rows){
  const items=[];
  for(const r of rows){
    let left=r.detail;
    do{
      let i=left.length<=780?left.length:left.lastIndexOf(' ',780);if(i<=0)i=Math.min(left.length,780);
      items.push({...r,detail:left.slice(0,i),kind:left===r.detail?r.kind:r.kind+' (continued)'});
      left=left.slice(i).trimStart();
    }while(left);
  }
  const pages=[];let page=[],weight=0;
  for(const r of items){
    const count=2+Math.ceil(r.detail.length/88)+Math.ceil(r.kind.length/32);
    if(page.length&&(weight+count>29||page.length>=8)){pages.push(page);page=[];weight=0}
    page.push(r);weight+=count;
  }
  if(page.length)pages.push(page);
  return pages.length?pages:[[]];
}
const kv=(k,v)=>'<div class="kv"><b>'+esc(k)+'</b><div>'+esc(v||'Not documented')+'</div></div>';
function build(a,audit=[],certification=''){
  const history=compileHistory(a,audit),rows=history.timeline,dates=rows.map(x=>x.date).filter(Boolean),generated=new Date().toLocaleString();
  const header=()=>'<div class="report-header packet-header"><img src="Gladstone%20Fire_EMS%20Embroidered%20Patch.png" alt="Gladstone Fire EMS"><div class="report-title"><h1>Lifetime AED Report</h1><p><b>'+esc(a.location||'Unassigned')+(a.descriptor?' · '+esc(a.descriptor):'')+'</b> · Serial '+esc(a.serial||'Not documented')+'</p></div></div>';
  const footer='<div class="report-foot packet-footer">Generated '+esc(generated)+'</div>';
  const summary='<section class="packet-page">'+header()+'<div class="report-grid"><div class="report-box"><h3>Unit and recorded history</h3>'+kv('Group',a.group)+kv('Current status',a.status)+kv('First recorded activity',shown(dates[0]))+kv('Most recent recorded activity',shown(dates.at(-1)))+kv('End-of-life date',shown(a.endOfLifeDate))+kv('Final disposition',a.endOfLifeDisposition)+kv('Replacement serial',a.replacementSerial)+'</div><div class="report-box"><h3>Current component expirations</h3>'+kv('Adult pads',shown(a.adult))+kv('Pediatric pads',a.pedConfig==='N/A'?'Not equipped':shown(a.ped))+kv('Battery',shown(a.battery))+'</div></div><div class="report-box"><h3>About the dates in this report</h3><p>This report includes all available recorded history for this serial number, without a date filter. The first record is not necessarily the date the unit entered service. Historical component dates are shown only where recorded. Undated entries appear after dated entries but before the final closure. Audit log rows document changes and can refer to events also shown in the timeline. Any records after closure are shown separately, not as new lifecycle events.</p></div>'+footer+'</section>';
  const renderPages=(records,heading)=>wrapRows(records).map((page,i)=>'<section class="packet-page">'+header()+'<div class="report-box"><h3>'+esc(heading)+(i?' (continued)':'')+'</h3><table class="summary-table" style="table-layout:fixed"><thead><tr><th style="width:13%">Date</th><th style="width:23%">Event</th><th style="width:49%">Documented details</th><th style="width:15%">Documented by</th></tr></thead><tbody>'+(page.length?page.map(r=>'<tr><td>'+esc(shown(r.date))+'</td><td style="overflow-wrap:anywhere">'+esc(r.kind)+'</td><td style="overflow-wrap:anywhere">'+esc(r.detail||'—')+'</td><td style="overflow-wrap:anywhere">'+esc(r.who||'—')+'</td></tr>').join(''):'<tr><td colspan="4">No dated or undated activity records are available for this AED.</td></tr>')+'</tbody></table></div>'+footer+'</section>').join('');
  const cert=certification?'<section class="packet-page">'+header()+'<div class="report-box"><h3>Report certification</h3>'+certification+'</div>'+footer+'</section>':'';
  return '<div class="report-sheet packet-report lifetime-aed-report">'+summary+(history.review.length?renderPages(history.review,'Supplemental records after closure (not lifecycle events)'):'')+renderPages(rows,'Lifetime timeline')+cert+'</div>';
}
window.GFDAEDLifetimeReport={compile,compileHistory,build,wrapRows};
})();
