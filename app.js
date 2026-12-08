const cameraInput=document.querySelector("#cameraInput");
const galleryInput=document.querySelector("#galleryInput");
const pagesEl=document.querySelector("#pages");
const emptyState=document.querySelector("#emptyState");
const pageCount=document.querySelector("#pageCount");
const makeBtn=document.querySelector("#makePdfBtn");
const statusEl=document.querySelector("#status");
const items=[];
let nextId=1;

function addFiles(fileList){
  const files=[...fileList].filter(f=>f.type.startsWith("image/"));
  files.forEach(file=>{
    const url=URL.createObjectURL(file);
    const img=new Image();
    img.onload=()=>{items.push({id:nextId++,file,url,rotation:0});render();};
    img.onerror=()=>URL.revokeObjectURL(url);
    img.src=url;
  });
}
cameraInput.addEventListener("change",e=>{addFiles(e.target.files);e.target.value="";});
galleryInput.addEventListener("change",e=>{addFiles(e.target.files);e.target.value="";});

function render(){
  pagesEl.innerHTML="";
  emptyState.hidden=items.length>0;
  pageCount.textContent=items.length?`${items.length} sayfa seçildi`:"Henüz fotoğraf eklenmedi";
  makeBtn.disabled=items.length===0;
  items.forEach((item,index)=>{
    const card=document.createElement("article");card.className="page-card";
    const wrap=document.createElement("div");wrap.className="thumb-wrap";
    const img=document.createElement("img");img.src=item.url;img.alt=`Sayfa ${index+1}`;img.style.transform=`rotate(${item.rotation}deg)`;
    wrap.append(img);
    const meta=document.createElement("div");meta.className="page-meta";
    const name=document.createElement("div");name.className="page-name";name.textContent=`${index+1}. ${item.file.name}`;
    const controls=document.createElement("div");controls.className="page-controls";
    const up=button("↑",()=>move(index,-1));up.disabled=index===0;
    const down=button("↓",()=>move(index,1));down.disabled=index===items.length-1;
    const rotate=button("↻",()=>{item.rotation=(item.rotation+90)%360;render();});
    const remove=button("✕",()=>{URL.revokeObjectURL(item.url);items.splice(index,1);render();});
    controls.append(up,down,rotate,remove);meta.append(name,controls);card.append(wrap,meta);pagesEl.append(card);
  });
}
function button(label,fn){const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",fn);return b;}
function move(index,delta){const target=index+delta;if(target<0||target>=items.length)return;[items[index],items[target]]=[items[target],items[index]];render();}
document.querySelector("#clearBtn").addEventListener("click",()=>{items.forEach(x=>URL.revokeObjectURL(x.url));items.length=0;render();statusEl.textContent="";});
document.querySelector("#clearBtn").disabled=true;
const observer=new MutationObserver(()=>{document.querySelector("#clearBtn").disabled=items.length===0;});
observer.observe(pagesEl,{childList:true});

async function imageData(item){
  const bitmap=await createImageBitmap(item.file);
  const rotated=item.rotation%180!==0;
  const canvas=document.createElement("canvas");
  canvas.width=rotated?bitmap.height:bitmap.width;canvas.height=rotated?bitmap.width:bitmap.height;
  const ctx=canvas.getContext("2d");
  ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(item.rotation*Math.PI/180);
  ctx.drawImage(bitmap,-bitmap.width/2,-bitmap.height/2);
  bitmap.close();
  return {data:canvas.toDataURL("image/jpeg",0.92),width:canvas.width,height:canvas.height};
}
makeBtn.addEventListener("click",async()=>{
  if(!window.jspdf?.jsPDF){statusEl.textContent="PDF kütüphanesi yüklenemedi. İnternet bağlantısını kontrol edip sayfayı yenileyin.";return;}
  makeBtn.disabled=true;statusEl.textContent="PDF hazırlanıyor…";
  try{
    const size=document.querySelector("#pageSize").value;
    const fit=document.querySelector("#fitMode").value;
    const doc=new window.jspdf.jsPDF({orientation:"portrait",unit:"mm",format:size,compress:true});
    const pageW=doc.internal.pageSize.getWidth(),pageH=doc.internal.pageSize.getHeight();
    for(let i=0;i<items.length;i++){
      if(i)doc.addPage(size,"portrait");
      const image=await imageData(items[i]);
      const ratio=image.width/image.height;
      let w=pageW,h=pageH;
      if(fit==="contain"){if(ratio>pageW/pageH){h=pageW/ratio;}else{w=pageH*ratio;}}
      else{if(ratio>pageW/pageH){h=pageH;w=pageH*ratio;}else{w=pageW;h=pageW/ratio;}}
      const x=(pageW-w)/2,y=(pageH-h)/2;
      if(fit==="cover"){doc.saveGraphicsState();doc.rect(0,0,pageW,pageH);doc.clip();doc.addImage(image.data,"JPEG",x,y,w,h,undefined,"FAST");doc.restoreGraphicsState();}
      else{doc.addImage(image.data,"JPEG",x,y,w,h,undefined,"FAST");}
    }
    const rawName=document.querySelector("#fileName").value.trim()||"Belgelerim";
    const safeName=rawName.replace(/[\\/:*?"<>|]/g,"_");
    doc.save(`${safeName}.pdf`);
    statusEl.textContent="PDF oluşturuldu. İndirme klasörünü kontrol edebilirsin.";
  }catch(err){console.error(err);statusEl.textContent="PDF oluşturulurken bir hata oluştu. Daha küçük görsellerle tekrar deneyin.";}
  finally{makeBtn.disabled=items.length===0;}
});

if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));}
render();
