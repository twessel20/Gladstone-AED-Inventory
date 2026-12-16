(()=>{
'use strict';

if(window.__gfdAedScannerTuningLoaded)return;
window.__gfdAedScannerTuningLoaded=true;

const H=window.Html5Qrcode;
if(!H||!H.prototype||typeof H.prototype.start!=='function')return;

const patterns = ["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"];
function decodeZollCode128Row(row){
  let min=255,max=0;
  for(const v of row){if(v<min)min=v;if(v>max)max=v}
  if(max-min<35)return null;
  for(const frac of [.47,.38,.56,.65]){
    const threshold=min+(max-min)*frac, runs=[];
    let dark=false,n=0;
    for(const value of row){
      const b=value<threshold;
      if(b===dark)n++;
      else{runs.push(n);n=1;dark=b}
    }
    runs.push(n);
    for(let start=1;start+19<runs.length;start+=2){
      const widths=runs.slice(start,start+6),unit=widths.reduce((a,b)=>a+b,0)/11;
      if(unit<1.1||runs[start-1]<unit*5)continue;
      const score=(i,at)=>{
        const p=patterns[i];if(at+p.length>runs.length)return Infinity;
        const scale=runs.slice(at,at+p.length).reduce((a,b)=>a+b,0)/(i===106?13:11);
        if(scale<unit*.65||scale>unit*1.45)return Infinity;
        let err=0;
        for(let j=0;j<p.length;j++){
          const d=Math.abs(runs[at+j]/scale-Number(p[j]));
          if(d>1.05)return Infinity;
          err+=d;
        }
        return err;
      };
      let first=[103,104,105].sort((a,b)=>score(a,start)-score(b,start))[0];
      if(score(first,start)>2.4)continue;
      const codes=[first];
      for(let at=start+6;at+6<runs.length&&codes.length<42;at+=6){
        if(codes.length>=4&&score(106,at)<2.4&&runs[at+7]>=unit*4){
          const checksum=codes.pop();
          if(codes.reduce((sum,c,i)=>sum+c*(i||1),0)%103!==checksum)break;
          let mode=codes[0]-103,raw='',valid=true;
          for(let k=1;k<codes.length;k++){
            let c=codes[k];
            if(c===102){if(k!==1)raw+='\x1d';continue}
            if(mode===2&&c<100){raw+=String(c).padStart(2,'0');continue}
            if(c===99){mode=2;continue}
            if(c===100&&mode!==1){mode=1;continue}
            if(c===101&&mode!==0){mode=0;continue}
            if(c<96&&mode===1){raw+=String.fromCharCode(c+32);continue}
            if(c<64&&mode===0){raw+=String.fromCharCode(c+32);continue}
            valid=false;break;
          }
          if(valid&&/^01\d{14}21[A-Z0-9._-]{6,20}$/i.test(raw))return raw;
          break;
        }
        let best=-1,bestScore=Infinity;
        for(let i=0;i<103;i++){
          const value=score(i,at);
          if(value<bestScore){bestScore=value;best=i}
        }
        if(bestScore>2.4)break;
        codes.push(best);
      }
    }
  }
  return null;
}

const fallbackTimers=new WeakMap();
function stopFullResolution(scanner){
  const timer=fallbackTimers.get(scanner);
  if(timer){clearInterval(timer);fallbackTimers.delete(scanner)}
}
function readFullResolution(source,still=false){
  const sw=source.videoWidth||source.naturalWidth||source.width;
  const sh=source.videoHeight||source.naturalHeight||source.height;
  if(!sw||!sh)return null;
  const scale=Math.min(1,2048/Math.max(sw,sh));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(sw*scale);canvas.height=Math.round(sh*scale);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return null;
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  const {width:w,height:h}=canvas;
  const data=ctx.getImageData(0,0,w,h).data;
  const scan=(vertical=false)=>{
    const len=vertical?h:w,span=vertical?w:h;
    const row=new Uint8Array(len),step=still?.025:.06;
    const positions=[.5];
    for(let offset=step;offset<.49;offset+=step){positions.push(.5-offset,.5+offset)}
    for(const position of positions){
      const p=Math.min(span-1,Math.floor(span*position));
      for(let j=0;j<len;j++){
        const i=(vertical?j*w+p:p*w+j)*4;
        row[j]=(data[i]*77+data[i+1]*150+data[i+2]*29)>>8;
      }
      const found=decodeZollCode128Row(row);
      if(found)return found;
      if(still){row.reverse();const reverse=decodeZollCode128Row(row);if(reverse)return reverse}
    }
    return null;
  };
  return scan()||(still?scan(true):null);
}
async function readFullResolutionPhoto(file){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url});
    return readFullResolution(img,true);
  }finally{URL.revokeObjectURL(url)}
}
function startFullResolution(scanner,reader,success){
  stopFullResolution(scanner);
  const timer=setInterval(()=>{
    const el=document.getElementById(reader),video=el?.querySelector('video');
    if(!el?.closest('dialog')?.open){stopFullResolution(scanner);return}
    if(!video||video.readyState<2)return;
    try{const found=readFullResolution(video);if(found)success(found)}catch(e){}
  },450);
  fallbackTimers.set(scanner,timer);
}

function wideBarcodeBox(viewWidth,viewHeight){
  const w=Math.max(280,Math.min(Math.floor(viewWidth*.97),760));
  const h=Math.max(130,Math.min(Math.floor(viewHeight*.46),240));
  return {width:Math.min(w,Math.max(1,viewWidth-4)),height:Math.min(h,Math.max(1,viewHeight-4))};
}

function tunedLiveConfig(config){
  const next=Object.assign({},config||{});
  next.fps=Math.max(Number(next.fps)||0,12);
  // Scan the entire camera frame: the prior short, wide crop could miss QR
  // codes and barcodes positioned outside the shaded scan box on iPhones.
  delete next.qrbox;
  next.disableFlip=true;
  delete next.aspectRatio;
  // Moderate resolution helps iPhone browser decoders keep up with frames.
  next.videoConstraints={
    facingMode:{ideal:'environment'},
    width:{ideal:1920},
    height:{ideal:1080},
    frameRate:{ideal:24,max:30}
  };
  return next;
}

const originalStart=H.prototype.start;
H.prototype.start=function(cameraIdOrConfig,config,onSuccess,onError){
  const scanner=this;
  const ctx=contexts.find(c=>c.reader===scanner.elementId);
  const msg=ctx?document.getElementById(ctx.msg):null;
  let busy=false,lastCode='',lastAt=0;
  const success=async(decoded,details)=>{
    if(busy||(decoded===lastCode&&Date.now()-lastAt<1600))return;
    busy=true;lastCode=decoded;lastAt=Date.now();
    try{
      if(msg)msg.textContent='Barcode detected. Checking inventory…';
      return await onSuccess(decoded,details);
    }finally{busy=false}
  };
  return originalStart.call(scanner,cameraIdOrConfig,tunedLiveConfig(config),success,onError).then(async result=>{
    if(ctx)startFullResolution(scanner,ctx.reader,success);
    if(msg){
      msg.textContent='Camera active. Place the entire barcode or QR code in view.';
      setTimeout(()=>{
        if(msg.isConnected&&msg.closest('dialog')?.open&&msg.textContent.startsWith('Camera active.'))
          msg.textContent='Camera is active but no code was decoded. Try Take Barcode Photo or enter the serial manually.';
      },7000);
    }
    try{
      if(typeof scanner.getRunningTrackCapabilities==='function'&&typeof scanner.applyVideoConstraints==='function'){
        const caps=scanner.getRunningTrackCapabilities()||{};
        const advanced={};
        if(Array.isArray(caps.focusMode)&&caps.focusMode.includes('continuous'))advanced.focusMode='continuous';
        if(Object.keys(advanced).length)await scanner.applyVideoConstraints({advanced:[advanced]});
      }
    }catch(e){}
    return result;
  });
};
const originalStop=H.prototype.stop;
H.prototype.stop=function(...args){stopFullResolution(this);return originalStop.apply(this,args)};
const originalClear=H.prototype.clear;
H.prototype.clear=function(...args){stopFullResolution(this);return originalClear.apply(this,args)};

function scannerConstructorConfig(){
  try{
    if(typeof window.aedScannerConfig==='function')return window.aedScannerConfig();
  }catch(e){}
  if(typeof window.Html5QrcodeSupportedFormats==='undefined')return {};
  const F=window.Html5QrcodeSupportedFormats;
  return {formatsToSupport:[F.CODE_128,F.QR_CODE,F.CODE_39,F.CODE_93,F.CODABAR,F.EAN_13,F.EAN_8,F.UPC_A,F.UPC_E,F.ITF,F.DATA_MATRIX,F.AZTEC,F.PDF_417].filter(v=>v!==undefined)};
}

async function scanStillImage(context,file){
  if(!file)return;
  const msg=document.getElementById(context.msg);
  const dlg=document.getElementById(context.dialog);
  let scanner=null;
  try{
    if(msg)msg.textContent='Reading barcode from photo…';
    if(typeof context.stop==='function')await context.stop();
    let decoded=await readFullResolutionPhoto(file).catch(()=>null);
    if(!decoded){
      scanner=new H(context.reader,scannerConstructorConfig());
      decoded=await scanner.scanFile(file,true);
    }
    let matched=false;
    if(typeof context.handle==='function')matched=!!context.handle(decoded);
    if(!matched&&msg)msg.textContent='Barcode read, but no matching AED serial was found.';
    if(matched&&dlg?.open)dlg.close();
  }catch(e){
    if(msg)msg.textContent='Could not read that photo. Fill the barcode across most of the frame, keep it sharp, and avoid glare.';
  }finally{
    if(scanner){try{scanner.clear()}catch(e){}}
  }
}

function addPhotoFallback(context){
  const dlg=document.getElementById(context.dialog);
  const reader=document.getElementById(context.reader);
  if(!dlg||!reader||dlg.querySelector('[data-photo-scan="'+context.reader+'"]'))return;

  const wrap=document.createElement('div');
  wrap.style.cssText='display:flex;justify-content:center;margin:10px 0 2px;';
  const input=document.createElement('input');
  input.type='file';
  input.accept='image/*';
  input.setAttribute('capture','environment');
  input.style.display='none';
  input.dataset.photoScan=context.reader;
  const button=document.createElement('button');
  button.type='button';
  button.textContent='Take Barcode Photo';
  button.className='primary';
  button.style.minHeight='44px';
  button.onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files&&input.files[0];
    input.value='';
    await scanStillImage(context,file);
  };
  wrap.appendChild(button);
  wrap.appendChild(input);
  reader.insertAdjacentElement('afterend',wrap);
}

const contexts=[
  {
    dialog:'scanDlg',reader:'serialReader',msg:'scanMsg',
    stop:()=>typeof window.stopSerialScanner==='function'?window.stopSerialScanner():Promise.resolve(),
    handle:raw=>typeof window.openAedBySerial==='function'?window.openAedBySerial(raw,document.getElementById('scanDlg')?.dataset.allowAdd==='1'):false
  },
  {
    dialog:'addScanDlg',reader:'addSerialReader',msg:'addScanMsg',
    stop:()=>typeof window.stopAddSerialScanner==='function'?window.stopAddSerialScanner():Promise.resolve(),
    handle:raw=>typeof window.useAddSerial==='function'?window.useAddSerial(raw):false
  },
  {
    dialog:'deployScanDlg',reader:'deploySerialReader',msg:'deployScanMsg',
    stop:()=>typeof window.stopDeploySerialScanner==='function'?window.stopDeploySerialScanner():Promise.resolve(),
    handle:raw=>typeof window.openDeploymentBySerial==='function'?window.openDeploymentBySerial(raw):false
  },
  {
    dialog:'eventScanDlg',reader:'eventSerialReader',msg:'eventScanMsg',
    stop:()=>typeof window.stopLifecycleScanner==='function'?window.stopLifecycleScanner():Promise.resolve(),
    handle:raw=>typeof window.selectLifecycleAedByValue==='function'?window.selectLifecycleAedByValue(raw):false
  }
];

contexts.forEach(addPhotoFallback);
})();
