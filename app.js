const cameraInput=document.querySelector("#cameraInput");
const galleryInput=document.querySelector("#galleryInput");
const pagesEl=document.querySelector("#pages");
const emptyState=document.querySelector("#emptyState");
const pageCount=document.querySelector("#pageCount");
const makeBtn=document.querySelector("#makePdfBtn");
const statusEl=document.querySelector("#status");
const galleryAddBtn=document.querySelector("#addMoreBtn");
const settingsDialog=document.querySelector("#settingsDialog");
const resultDialog=document.querySelector("#resultDialog");
let currentPdfBlob=null,currentPdfName="Belgelerim.pdf";
const cropDialog=document.querySelector("#cropDialog");
const cropCanvas=document.querySelector("#cropCanvas");
const cropCtx=cropCanvas.getContext("2d");
const items=[];
let nextId=1,cropItem=null,cropImage=null,cropPoints=[],dragPoint=-1,cropDisplayScale=1,imageEditItem=null,imageEditMode="original",imageEditStrength=55,imageEditSource=null;
const workflowQueue=[];
let workflowBusy=false;

function addFiles(fileList){
  [...fileList].filter(f=>f.type.startsWith("image/")).forEach(file=>{
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{
      workflowQueue.push({id:nextId++,file,url,rotation:0,processedData:null,cropped:false,imageMode:"original",imageStrength:55,imageApplied:false,isNewWorkflow:true});
      startNextImageWorkflow();
    };
    img.onerror=()=>{URL.revokeObjectURL(url);statusEl.textContent="Bir fotoğraf açılamadı; başka bir görselle deneyin.";};img.src=url;
  });
}

function startNextImageWorkflow(){
  if(workflowBusy||cropDialog.hidden===false||imageEditDialog?.hidden===false)return;
  const next=workflowQueue.shift();
  if(!next)return;
  workflowBusy=true;
  openCrop(next);
}
cameraInput.addEventListener("change",e=>{addFiles(e.target.files);e.target.value="";});
galleryInput.addEventListener("change",e=>{addFiles(e.target.files);e.target.value="";});
galleryAddBtn.addEventListener("click",()=>galleryInput.click());
document.querySelector("#settingsBtn").addEventListener("click",()=>{settingsDialog.hidden=false;document.body.style.overflow="hidden";});
function closeSettings(){settingsDialog.hidden=true;document.body.style.overflow="";}
document.querySelector("#closeSettingsBtn").addEventListener("click",closeSettings);
document.querySelector("#saveSettingsBtn").addEventListener("click",closeSettings);
settingsDialog.addEventListener("click",e=>{if(e.target===settingsDialog)closeSettings();});
function closeResult(){resultDialog.hidden=true;document.body.style.overflow="";currentPdfBlob=null;}
document.querySelector("#closeResultBtn").addEventListener("click",closeResult);
resultDialog.addEventListener("click",e=>{if(e.target===resultDialog)closeResult();});

function render(){
  pagesEl.innerHTML="";emptyState.hidden=items.length>0;
  pageCount.textContent=items.length?`${items.length} sayfa seçildi`:"Henüz fotoğraf eklenmedi";
  makeBtn.disabled=items.length===0;
  items.forEach((item,index)=>{
    const card=document.createElement("article");card.className="page-card";
    const wrap=document.createElement("div");wrap.className="thumb-wrap";
    const img=document.createElement("img");img.src=item.processedData||item.url;img.alt=`Sayfa ${index+1}`;img.style.transform=`rotate(${item.rotation}deg)`;wrap.append(img);
    const meta=document.createElement("div");meta.className="page-meta";
    const name=document.createElement("div");name.className="page-name";name.textContent=`${index+1}. ${item.file.name}`;
    const controls=document.createElement("div");controls.className="page-controls";
    const up=button("↑",()=>move(index,-1));up.disabled=index===0;
    const down=button("↓",()=>move(index,1));down.disabled=index===items.length-1;
    const tune=button("☼ Görüntü",()=>openImageEdit(item));tune.className="edit-image";
    const edit=button(item.processedData?"✎ Kırp":"⌗ Kırp",()=>openCrop(item));edit.className="edit-crop";
    const rotate=button("↻",()=>{item.rotation=(item.rotation+90)%360;render();});
    const remove=button("✕",()=>{URL.revokeObjectURL(item.url);items.splice(index,1);render();});
    controls.append(up,down,tune,edit,rotate,remove);meta.append(name,controls);card.append(wrap,meta);pagesEl.append(card);
  });
}
function button(label,fn){const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);return b;}
function move(index,delta){const target=index+delta;if(target<0||target>=items.length)return;[items[index],items[target]]=[items[target],items[index]];render();}
document.querySelector("#clearBtn").addEventListener("click",()=>{items.forEach(x=>URL.revokeObjectURL(x.url));items.length=0;render();statusEl.textContent="";});
const observer=new MutationObserver(()=>{document.querySelector("#clearBtn").disabled=items.length===0;});
observer.observe(pagesEl,{childList:true});

function loadImage(src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});}
async function getOrientedCanvas(item){
  const source=await loadImage(item.processedData||item.url),rotated=item.rotation%180!==0;
  const canvas=document.createElement("canvas");canvas.width=rotated?source.height:source.width;canvas.height=rotated?source.width:source.height;
  const ctx=canvas.getContext("2d");ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(item.rotation*Math.PI/180);ctx.drawImage(source,-source.width/2,-source.height/2);return canvas;
}
function detectDocumentCorners(image,displayW,displayH){
  // Hafif kenar analizi: telefon üzerinde küçük bir örnek görüntüde belge sınırlarını tahmin eder.
  const sample=document.createElement("canvas"),maxSide=420,scale=Math.min(1,maxSide/Math.max(image.width,image.height));
  sample.width=Math.max(40,Math.round(image.width*scale));sample.height=Math.max(40,Math.round(image.height*scale));
  const c=sample.getContext("2d",{willReadFrequently:true});c.drawImage(image,0,0,sample.width,sample.height);
  const {data}=c.getImageData(0,0,sample.width,sample.height),w=sample.width,h=sample.height,edges=[];
  const gray=(x,y)=>{const i=(y*w+x)*4;return .299*data[i]+.587*data[i+1]+.114*data[i+2];};
  let total=0,count=0;
  for(let y=2;y<h-2;y+=2)for(let x=2;x<w-2;x+=2){const gx=-gray(x-1,y-1)+gray(x+1,y-1)-2*gray(x-1,y)+2*gray(x+1,y)-gray(x-1,y+1)+gray(x+1,y+1);const gy=-gray(x-1,y-1)-2*gray(x,y-1)-gray(x+1,y-1)+gray(x-1,y+1)+2*gray(x,y+1)+gray(x+1,y+1);const mag=Math.hypot(gx,gy);total+=mag;count++;edges.push({x,y,mag});}
  const threshold=Math.max(75,(total/count)*2.25),strong=edges.filter(p=>p.mag>threshold);
  const candidates=strong.length>20?strong:edges.filter(p=>p.mag>Math.max(45,(total/count)*1.5));
  if(candidates.length<12)return defaultCropPoints(displayW,displayH);
  let tl=null,tr=null,br=null,bl=null;
  for(const q of candidates){const sum=q.x+q.y,diff=q.x-q.y;if(!tl||sum<tl.score)tl={...q,score:sum};if(!br||sum>br.score)br={...q,score:sum};if(!tr||diff>tr.score)tr={...q,score:diff};if(!bl||diff<bl.score)bl={...q,score:diff};}
  const sx=displayW/w,sy=displayH/h,pts=[tl,tr,br,bl].map(q=>({x:Math.max(2,Math.min(displayW-2,q.x*sx)),y:Math.max(2,Math.min(displayH-2,q.y*sy))}));
  const area=Math.abs(pts.reduce((a,p,i)=>a+p.x*pts[(i+1)%4].y-p.y*pts[(i+1)%4].x,0))/2;
  if(!Number.isFinite(area)||area<displayW*displayH*.12)return defaultCropPoints(displayW,displayH);
  return pts;
}
function defaultCropPoints(w,h){return[{x:w*.04,y:h*.04},{x:w*.96,y:h*.04},{x:w*.96,y:h*.96},{x:w*.04,y:h*.96}];}
function setCropMode(mode){
  const manual=mode==="manual";
  document.querySelector("#manualCropBtn").classList.toggle("active",manual);
  document.querySelector("#autoCropBtn").classList.toggle("active",!manual);
  document.querySelector("#cropHint").textContent=manual?"Dört köşeyi belgenin sınırlarına sürükleyerek ayarla.":"Otomatik köşe tahmini hazır. Sonuç doğru değilse elle düzelt seçeneğine geç.";
  cropCanvas.style.cursor=manual?"crosshair":"default";
}
document.querySelector("#autoCropBtn").addEventListener("click",()=>{if(!cropImage)return;cropPoints=detectDocumentCorners(cropImage,cropCanvas.width,cropCanvas.height);setCropMode("auto");drawCropPreview();});
document.querySelector("#manualCropBtn").addEventListener("click",()=>setCropMode("manual"));

async function openCrop(item){
  try{
    cropItem=item;cropImage=await getOrientedCanvas(item);
    const scale=Math.min((window.innerWidth-48)/cropImage.width,(window.innerHeight*.58)/cropImage.height,1);
    cropCanvas.width=Math.max(1,Math.round(cropImage.width*scale));cropCanvas.height=Math.max(1,Math.round(cropImage.height*scale));cropDisplayScale=cropImage.width/cropCanvas.width;
    cropPoints=detectDocumentCorners(cropImage,cropCanvas.width,cropCanvas.height);
    setCropMode("auto");
    drawCropPreview();cropDialog.hidden=false;document.body.style.overflow="hidden";
  }catch(err){
    console.error(err);statusEl.textContent="Fotoğraf kırpma ekranı açılamadı; bu fotoğraf atlandı.";
    if(item.isNewWorkflow)URL.revokeObjectURL(item.url);
    workflowBusy=false;startNextImageWorkflow();
  }
}
function closeCrop(){cropDialog.hidden=true;document.body.style.overflow="";cropItem=null;cropImage=null;dragPoint=-1;}
function cancelCurrentCrop(){
  const cancelledItem=cropItem;
  closeCrop();
  if(cancelledItem?.isNewWorkflow){URL.revokeObjectURL(cancelledItem.url);statusEl.textContent="Bu fotoğraf atlandı.";}
  workflowBusy=false;
  startNextImageWorkflow();
}
document.querySelector("#closeCropBtn").addEventListener("click",cancelCurrentCrop);
document.querySelector("#cancelCropBtn").addEventListener("click",cancelCurrentCrop);
cropDialog.addEventListener("click",e=>{if(e.target===cropDialog)cancelCurrentCrop();});

function drawCropPreview(){
  if(!cropImage)return;
  cropCtx.clearRect(0,0,cropCanvas.width,cropCanvas.height);cropCtx.drawImage(cropImage,0,0,cropCanvas.width,cropCanvas.height);
  cropCtx.save();cropCtx.fillStyle="rgba(0,0,0,.46)";cropCtx.beginPath();cropCtx.rect(0,0,cropCanvas.width,cropCanvas.height);
  cropCtx.moveTo(cropPoints[0].x,cropPoints[0].y);for(let i=1;i<4;i++)cropCtx.lineTo(cropPoints[i].x,cropPoints[i].y);cropCtx.closePath();cropCtx.fill("evenodd");cropCtx.restore();
  cropCtx.beginPath();cropCtx.moveTo(cropPoints[0].x,cropPoints[0].y);for(let i=1;i<4;i++)cropCtx.lineTo(cropPoints[i].x,cropPoints[i].y);
  cropCtx.closePath();cropCtx.strokeStyle="#25d5a0";cropCtx.lineWidth=3;cropCtx.stroke();
  cropPoints.forEach((p,i)=>{cropCtx.beginPath();cropCtx.arc(p.x,p.y,11,0,Math.PI*2);cropCtx.fillStyle="#fff";cropCtx.fill();cropCtx.lineWidth=4;cropCtx.strokeStyle="#087e68";cropCtx.stroke();cropCtx.fillStyle="#17324d";cropCtx.font="bold 11px sans-serif";cropCtx.textAlign="center";cropCtx.textBaseline="middle";cropCtx.fillText(String(i+1),p.x,p.y);});
}
function pointerPos(e){const r=cropCanvas.getBoundingClientRect();return{x:(e.clientX-r.left)*cropCanvas.width/r.width,y:(e.clientY-r.top)*cropCanvas.height/r.height};}
cropCanvas.addEventListener("pointerdown",e=>{const p=pointerPos(e);let best=Infinity;cropPoints.forEach((q,i)=>{const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<best&&d<38){best=d;dragPoint=i;}});if(dragPoint>=0){cropCanvas.setPointerCapture(e.pointerId);e.preventDefault();}});
cropCanvas.addEventListener("pointermove",e=>{if(dragPoint<0)return;const p=pointerPos(e);cropPoints[dragPoint]={x:Math.max(2,Math.min(cropCanvas.width-2,p.x)),y:Math.max(2,Math.min(cropCanvas.height-2,p.y))};drawCropPreview();e.preventDefault();});
cropCanvas.addEventListener("pointerup",()=>dragPoint=-1);cropCanvas.addEventListener("pointercancel",()=>dragPoint=-1);

function solveLinear(A,b){
  const n=b.length;
  for(let i=0;i<n;i++){let max=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[max][i]))max=r;[A[i],A[max]]=[A[max],A[i]];[b[i],b[max]]=[b[max],b[i]];
    const pivot=A[i][i];if(Math.abs(pivot)<1e-10)throw new Error("Köşe noktaları kesişiyor; lütfen yeniden seç.");
    for(let c=i;c<n;c++)A[i][c]/=pivot;b[i]/=pivot;
    for(let r=0;r<n;r++){if(r===i)continue;const factor=A[r][i];for(let c=i;c<n;c++)A[r][c]-=factor*A[i][c];b[r]-=factor*b[i];}
  }return b;
}
function perspectiveCrop(){
  const src=cropPoints.map(p=>({x:p.x*cropDisplayScale,y:p.y*cropDisplayScale}));
  const w=Math.round(Math.max(Math.hypot(src[1].x-src[0].x,src[1].y-src[0].y),Math.hypot(src[2].x-src[3].x,src[2].y-src[3].y)));
  const hgt=Math.round(Math.max(Math.hypot(src[3].x-src[0].x,src[3].y-src[0].y),Math.hypot(src[2].x-src[1].x,src[2].y-src[1].y)));
  if(w<40||hgt<40)throw new Error("Kırpma alanı çok küçük.");
  const scale=Math.min(1,1800/Math.max(w,hgt),Math.sqrt(3200000/(w*hgt))),ow=Math.max(1,Math.round(w*scale)),oh=Math.max(1,Math.round(hgt*scale));
  const dst=[{x:0,y:0},{x:ow-1,y:0},{x:ow-1,y:oh-1},{x:0,y:oh-1}],A=[],b=[];
  for(let i=0;i<4;i++){const{x,y}=dst[i],{x:sx,y:sy}=src[i];A.push([x,y,1,0,0,0,-sx*x,-sx*y]);b.push(sx);A.push([0,0,0,x,y,1,-sy*x,-sy*y]);b.push(sy);}
  const H=solveLinear(A,b),source=cropImage.getContext("2d").getImageData(0,0,cropImage.width,cropImage.height);
  const out=document.createElement("canvas");out.width=ow;out.height=oh;const ctx=out.getContext("2d"),result=ctx.createImageData(ow,oh);
  for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){const den=H[6]*x+H[7]*y+1,sx=(H[0]*x+H[1]*y+H[2])/den,sy=(H[3]*x+H[4]*y+H[5])/den,ix=Math.max(0,Math.min(cropImage.width-1,Math.round(sx))),iy=Math.max(0,Math.min(cropImage.height-1,Math.round(sy))),si=(iy*cropImage.width+ix)*4,di=(y*ow+x)*4;result.data[di]=source.data[si];result.data[di+1]=source.data[si+1];result.data[di+2]=source.data[si+2];result.data[di+3]=255;}
  ctx.putImageData(result,0,0);return{data:out.toDataURL("image/jpeg",.94),width:ow,height:oh};
}
document.querySelector("#applyCropBtn").addEventListener("click",()=>{
  if(!cropItem||!cropImage)return;const btn=document.querySelector("#applyCropBtn");btn.disabled=true;btn.textContent="Düzeltiliyor…";
  setTimeout(async()=>{try{
    const target=cropItem,result=perspectiveCrop();target.processedData=result.data;target.rotation=0;target.cropped=true;
    closeCrop();statusEl.textContent="Kırpma tamamlandı. Şimdi görüntüyü düzenleyebilirsin.";
    await openImageEdit(target);
  }catch(err){console.error(err);document.querySelector("#cropHint").textContent=err.message||"Kırpma sırasında hata oluştu.";}
  finally{btn.disabled=false;btn.textContent="Kırpmayı uygula";}},30);
});

async function imageData(item){
  if(item.processedData){const img=await loadImage(item.processedData),rotated=item.rotation%180!==0,canvas=document.createElement("canvas");canvas.width=rotated?img.height:img.width;canvas.height=rotated?img.width:img.height;const ctx=canvas.getContext("2d");ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(item.rotation*Math.PI/180);ctx.drawImage(img,-img.width/2,-img.height/2);return{data:canvas.toDataURL("image/jpeg",.92),width:canvas.width,height:canvas.height};}
  const bitmap=await createImageBitmap(item.file),rotated=item.rotation%180!==0,canvas=document.createElement("canvas");canvas.width=rotated?bitmap.height:bitmap.width;canvas.height=rotated?bitmap.width:bitmap.height;const ctx=canvas.getContext("2d");ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(item.rotation*Math.PI/180);ctx.drawImage(bitmap,-bitmap.width/2,-bitmap.height/2);bitmap.close();return{data:canvas.toDataURL("image/jpeg",.92),width:canvas.width,height:canvas.height};
}

const imageEditDialog=document.querySelector("#imageEditDialog"),imagePreviewCanvas=document.querySelector("#imagePreviewCanvas"),imagePreviewCtx=imagePreviewCanvas.getContext("2d",{willReadFrequently:true});
const imageEditStrengthInput=document.querySelector("#imageEditStrength");
async function openImageEdit(item){
  if(!item.cropped||!item.processedData){statusEl.textContent="Önce belgeyi kırpıp düzeltmelisin.";return;}
  try{imageEditItem=item;imageEditSource=await imageData(item);imageEditMode=item.imageMode||"original";imageEditStrength=item.imageStrength??55;imageEditStrengthInput.value=imageEditStrength;document.querySelector("#imageEditStrengthValue").textContent=`${imageEditStrength}%`;
    const img=await loadImage(imageEditSource.data),scale=Math.min(1,1100/Math.max(img.width,img.height));imagePreviewCanvas.width=Math.max(1,Math.round(img.width*scale));imagePreviewCanvas.height=Math.max(1,Math.round(img.height*scale));
    document.querySelectorAll(".image-mode-option").forEach(b=>b.classList.toggle("active",b.dataset.mode===imageEditMode));await drawImageEditPreview();imageEditDialog.hidden=false;document.body.style.overflow="hidden";
  }catch(err){
    console.error(err);statusEl.textContent="Görüntü düzenleme ekranı açılamadı; kırpılmış orijinal kullanılacak.";
    imageEditItem=item;finishImageEdit(false);
  }
}
function finishImageEdit(applySelection){
  const target=imageEditItem;
  if(!target)return;
  if(applySelection){target.imageMode=imageEditMode;target.imageStrength=imageEditStrength;target.imageApplied=true;}
  target.isNewWorkflow=false;
  imageEditDialog.hidden=true;document.body.style.overflow="";imageEditItem=null;imageEditSource=null;
  if(!items.some(x=>x.id===target.id))items.push(target);
  render();workflowBusy=false;
  statusEl.textContent=applySelection?"Görüntü düzenlendi ve sayfalara eklendi.":"Kırpılmış orijinal görüntü sayfalara eklendi.";
  startNextImageWorkflow();
}
document.querySelector("#closeImageEditBtn").addEventListener("click",()=>finishImageEdit(false));
document.querySelector("#cancelImageEditBtn").addEventListener("click",()=>finishImageEdit(false));
imageEditDialog.addEventListener("click",e=>{if(e.target===imageEditDialog)finishImageEdit(false);});
document.querySelectorAll(".image-mode-option").forEach(btn=>btn.addEventListener("click",async()=>{imageEditMode=btn.dataset.mode;document.querySelectorAll(".image-mode-option").forEach(b=>b.classList.toggle("active",b===btn));await drawImageEditPreview();}));
imageEditStrengthInput.addEventListener("input",async()=>{imageEditStrength=Number(imageEditStrengthInput.value);document.querySelector("#imageEditStrengthValue").textContent=`${imageEditStrength}%`;await drawImageEditPreview();});
async function drawImageEditPreview(){if(!imageEditSource)return;const img=await loadImage(imageEditSource.data);imagePreviewCtx.clearRect(0,0,imagePreviewCanvas.width,imagePreviewCanvas.height);imagePreviewCtx.drawImage(img,0,0,imagePreviewCanvas.width,imagePreviewCanvas.height);if(imageEditMode==="original")return;
  const frame=imagePreviewCtx.getImageData(0,0,imagePreviewCanvas.width,imagePreviewCanvas.height),d=frame.data,w=frame.width,h=frame.height,str=imageEditStrength/100;
  if(imageEditMode==="bw"){const gray=new Uint8Array(w*h);for(let i=0,p=0;i<d.length;i+=4,p++)gray[p]=.299*d[i]+.587*d[i+1]+.114*d[i+2];const integral=new Float64Array((w+1)*(h+1));for(let y=1;y<=h;y++){let row=0;for(let x=1;x<=w;x++){row+=gray[(y-1)*w+x-1];integral[y*(w+1)+x]=integral[(y-1)*(w+1)+x]+row;}}const radius=Math.max(8,Math.round(Math.min(w,h)*.025)),bias=5+Math.round(str*13);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x1=Math.max(0,x-radius),x2=Math.min(w-1,x+radius),y1=Math.max(0,y-radius),y2=Math.min(h-1,y+radius),a=integral[y1*(w+1)+x1],b=integral[y1*(w+1)+x2+1],c=integral[(y2+1)*(w+1)+x1],e=integral[(y2+1)*(w+1)+x2+1],mean=(e-b-c+a)/((x2-x1+1)*(y2-y1+1)),v=gray[y*w+x]>mean-bias?255:0,i=(y*w+x)*4;d[i]=d[i+1]=d[i+2]=v;}}
  else{const contrast=1+(imageEditMode==="clear"?.28:.05)*str,brightness=imageEditMode==="clear"?5*str:0;for(let i=0;i<d.length;i+=4){let r=d[i],g=d[i+1],b=d[i+2];if(imageEditMode==="gray"){const y=.299*r+.587*g+.114*b;r=g=b=y;}r=(r-128)*contrast+128+brightness;g=(g-128)*contrast+128+brightness;b=(b-128)*contrast+128+brightness;d[i]=clampByte(r);d[i+1]=clampByte(g);d[i+2]=clampByte(b);}}
  imagePreviewCtx.putImageData(frame,0,0);}
document.querySelector("#applyImageEditBtn").addEventListener("click",()=>finishImageEdit(true));

function clampByte(v){return Math.max(0,Math.min(255,Math.round(v)));}
async function prepareImageForPdf(item){
  const source=await imageData(item),mode=item.imageApplied?(item.imageMode||"original"):"original";
  if(mode==="original")return source;
  const strength=(item.imageStrength??55)/100,canvas=document.createElement("canvas"),scale=Math.min(1,2400/Math.max(source.width,source.height),Math.sqrt(8000000/(source.width*source.height)));
  canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));const ctx=canvas.getContext("2d",{willReadFrequently:true}),img=await loadImage(source.data);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const frame=ctx.getImageData(0,0,canvas.width,canvas.height),d=frame.data,w=canvas.width,h=canvas.height;
  if(mode==="bw"){const gray=new Uint8Array(w*h);for(let i=0,p=0;i<d.length;i+=4,p++)gray[p]=.299*d[i]+.587*d[i+1]+.114*d[i+2];const integral=new Float64Array((w+1)*(h+1));for(let y=1;y<=h;y++){let row=0;for(let x=1;x<=w;x++){row+=gray[(y-1)*w+x-1];integral[y*(w+1)+x]=integral[(y-1)*(w+1)+x]+row;}}const radius=Math.max(10,Math.round(Math.min(w,h)*.018)),bias=5+Math.round(strength*13);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x1=Math.max(0,x-radius),x2=Math.min(w-1,x+radius),y1=Math.max(0,y-radius),y2=Math.min(h-1,y+radius),a=integral[y1*(w+1)+x1],b=integral[y1*(w+1)+x2+1],c=integral[(y2+1)*(w+1)+x1],e=integral[(y2+1)*(w+1)+x2+1],mean=(e-b-c+a)/((x2-x1+1)*(y2-y1+1)),v=gray[y*w+x]>mean-bias?255:0,i=(y*w+x)*4;d[i]=d[i+1]=d[i+2]=v;}}
  else{const contrast=1+(mode==="clear"?.28:.05)*strength,brightness=mode==="clear"?5*strength:0;for(let i=0;i<d.length;i+=4){let r=d[i],g=d[i+1],b=d[i+2];if(mode==="gray"){const y=.299*r+.587*g+.114*b;r=g=b=y;}r=(r-128)*contrast+128+brightness;g=(g-128)*contrast+128+brightness;b=(b-128)*contrast+128+brightness;d[i]=clampByte(r);d[i+1]=clampByte(g);d[i+2]=clampByte(b);}}
  ctx.putImageData(frame,0,0);return{data:canvas.toDataURL("image/jpeg",.96),width:canvas.width,height:canvas.height};
}

makeBtn.addEventListener("click",async()=>{
  if(!window.jspdf?.jsPDF){statusEl.textContent="PDF kütüphanesi yüklenemedi. İnternet bağlantısını kontrol edip sayfayı yenileyin.";return;}
  makeBtn.disabled=true;statusEl.textContent="PDF hazırlanıyor…";
  try{
    const size=document.querySelector("#pageSize").value,fit=document.querySelector("#fitMode").value;
    const doc=new window.jspdf.jsPDF({orientation:"portrait",unit:"mm",format:size,compress:true}),pageW=doc.internal.pageSize.getWidth(),pageH=doc.internal.pageSize.getHeight();
    for(let i=0;i<items.length;i++){
      if(i)doc.addPage(size,"portrait");
      const image=await prepareImageForPdf(items[i]),ratio=image.width/image.height;let w=pageW,h=pageH;
      if(fit==="contain"){if(ratio>pageW/pageH)h=pageW/ratio;else w=pageH*ratio;}else{if(ratio>pageW/pageH){h=pageH;w=pageH*ratio;}else{w=pageW;h=pageW/ratio;}}
      const x=(pageW-w)/2,y=(pageH-h)/2;
      if(fit==="cover"){doc.saveGraphicsState();doc.rect(0,0,pageW,pageH);doc.clip();doc.addImage(image.data,"JPEG",x,y,w,h,undefined,"FAST");doc.restoreGraphicsState();}
      else doc.addImage(image.data,"JPEG",x,y,w,h,undefined,"FAST");
    }
    const rawName=document.querySelector("#fileName").value.trim()||"Belgelerim";
    currentPdfName=rawName.replace(/[\\/:*?"<>|]/g,"_")+".pdf";
    currentPdfBlob=doc.output("blob");
    statusEl.textContent="PDF hazır. Kaydetmek veya paylaşmak için seçim yap.";
    document.querySelector("#shareHint").textContent=("canShare"in navigator&&typeof File!=="undefined")?"Paylaşım destekleniyorsa PDF doğrudan seçtiğin uygulamaya gönderilir.":"Bu tarayıcı dosya paylaşımını desteklemiyor; PDF'yi kaydedebilirsin.";
    document.querySelector("#sharePdfBtn").disabled=!("canShare"in navigator&&typeof File!=="undefined");
    resultDialog.hidden=false;document.body.style.overflow="hidden";
  }catch(err){console.error(err);statusEl.textContent="PDF oluşturulurken bir hata oluştu. Daha küçük görsellerle tekrar deneyin.";}
  finally{makeBtn.disabled=items.length===0;}
});
document.querySelector("#savePdfBtn").addEventListener("click",()=>{
  if(!currentPdfBlob)return;
  const url=URL.createObjectURL(currentPdfBlob),a=document.createElement("a");a.href=url;a.download=currentPdfName;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);closeResult();statusEl.textContent="PDF kaydedilmek üzere indirildi.";
});
document.querySelector("#sharePdfBtn").addEventListener("click",async()=>{
  if(!currentPdfBlob)return;
  try{const file=new File([currentPdfBlob],currentPdfName,{type:"application/pdf"});
    if(!navigator.canShare||!navigator.canShare({files:[file]}))throw new Error("Dosya paylaşımı desteklenmiyor.");
    await navigator.share({files:[file],title:currentPdfName});closeResult();statusEl.textContent="Paylaşım menüsü açıldı.";
  }catch(err){if(err.name!=="AbortError"){console.error(err);document.querySelector("#shareHint").textContent="Bu cihaz veya tarayıcı PDF dosyasını doğrudan paylaşmayı desteklemiyor. PDF'yi kaydet seçeneğini kullanabilirsin.";}}
});
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
render();
