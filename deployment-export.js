(()=>{
'use strict';
const choices={advised:'Shock advised',notAdvised:'No shock advised',analyzedUnknown:'Analyzed, advice unknown',notAnalyzed:'Not analyzed',unknown:'Analysis outcome not documented'};
function normalize(value){return Object.hasOwn(choices,value)?value:'unknown'}
function needsExport(d){return d.shock===true||['advised','notAdvised','analyzedUnknown'].includes(normalize(d.analysisOutcome))}
function analysisLabel(d){return choices[normalize(d.analysisOutcome)]}
function outcomeLabel(d){
  switch(normalize(d.analysisOutcome)){
    case 'advised':
      return d.shock===true?'Analyzed · Shock delivered':d.shock===false?'Analyzed · Shock advised, not delivered':'Analyzed · Shock advised, delivery not documented';
    case 'notAdvised':
      return d.shock===true?'Analyzed · Shock advice and delivery entries conflict':'Analyzed · No shock advised';
    case 'analyzedUnknown':
      return d.shock===true?'Analyzed · Shock delivered, advice not documented':'Analyzed · Shock advice not documented';
    case 'notAnalyzed':
      return d.shock===true?'Shock delivered · Analysis entry conflicts':'Not analyzed';
    default:
      return d.shock===true?'Shock delivered · Analysis outcome not documented':d.shock===false?'No shock delivered · Analysis outcome not documented':'Analysis outcome not documented';
  }
}
function padsLabel(d){
  if(d.padsUse==='yes'||d.adultPadsUsed||d.pediatricPadsUsed||d.padsUsed||d.pads)return 'Pads used';
  if(d.padsUse==='no')return 'Pads not used';
  return 'Pad use not documented';
}
function status(d){
  if(d.exportReview?.onFile===true)return 'AED export on file';
  if(needsExport(d))return 'AED export pending';
  if(normalize(d.analysisOutcome)==='notAnalyzed')return 'AED export not required';
  return 'Export requirement not established';
}
function validateOutcome(shock,analysis){
  if(shock===true&&['notAnalyzed','notAdvised'].includes(analysis))return 'A shock was delivered. Select Shock advised if confirmed, or Unknown if the AED outcome is not documented.';
  return '';
}
function restrictedUrl(raw){
  if(!raw)return '';
  if(raw.length>2048)return null;
  try{
    const u=new URL(raw);
    if(u.protocol!=='https:'||u.username||u.password||u.hash||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)||!u.hostname.includes('.'))return null;
    if(/\/(?:sharing|share|download)(?:\/|$)|\/:\w:\//i.test(u.pathname))return null;
    for(const key of u.searchParams.keys())if(/token|secret|signature|credential|sharing|access.?key|sas|auth|^e$|^sig$/i.test(key))return null;
    return u.href;
  }catch(_){return null}
}
function reportNote(d){
  return [outcomeLabel(d),d.padsUse==='no'?padsLabel(d):d.padsUse==='yes'&&!d.adultPadsUsed&&!d.pediatricPadsUsed?'Pads used (type not recorded)':'',needsExport(d)?status(d):''].filter(Boolean).join(' · ');
}
window.GFDAEDDeploymentExport={normalize,needsExport,analysisLabel,outcomeLabel,padsLabel,status,validateOutcome,restrictedUrl,reportNote};
})();
