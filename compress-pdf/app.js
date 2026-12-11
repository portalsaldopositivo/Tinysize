(()=>{
const $=id=>document.getElementById(id);
const input=$("pdf-file"),button=$("compress"),status=$("status"),mode=$("compression-mode");
const MAX_BYTES=100*1024*1024,MAX_PAGES=30;
$("year").textContent=new Date().getFullYear();
if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const isEpub=file=>/\.epub$/i.test(file.name)||file.type==="application/epub+zip";
const size=n=>n<1024*1024?(n/1024).toFixed(1)+" KB":(n/1024/1024).toFixed(2)+" MB";
const save=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)};
const baseName=name=>name.replace(/\.(pdf|epub)$/i,"");

function setModeOptions(epub){
  mode.innerHTML=epub
    ? '<option value="gentle">High quality — recommended for illustrated books</option><option value="balanced">Balanced — more space savings</option>'
    : '<option value="preserve">Light cleanup — safest, keeps selectable text</option><option value="balanced">Balanced — converts pages to images</option><option value="strong">Strong — smaller file, softer text</option><option value="maximum">Maximum — smallest file, lower quality</option>';
  mode.disabled=false;
  $("compress").textContent=epub?"Optimize EPUB →":"Compress PDF →";
}
input.addEventListener("change",()=>{
  const file=input.files[0];button.disabled=!file;status.classList.remove("error");
  if(!file){status.textContent="";return}
  const epub=isEpub(file),valid=epub||file.type==="application/pdf"||/\.pdf$/i.test(file.name);
  if(!valid){button.disabled=true;status.textContent="Choose a PDF or EPUB file.";status.classList.add("error");return}
  if(file.size>MAX_BYTES){button.disabled=true;status.textContent="This file is larger than 100 MB. Please choose a smaller file.";status.classList.add("error");return}
  setModeOptions(epub);
  status.textContent=file.name+" · "+size(file.size)+(epub?" · EPUB book":" · PDF · Maximum 30 pages");
});
function canvasBlob(canvas,type,quality){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Could not process an image in this file.")),type,quality));
}
async function compressPdf(file){
  if(!window.PDFLib)throw Error("The PDF engine could not load. Check your internet connection.");
  const selected=mode.value;
  if(selected==="preserve"){
    const pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer());
    if(pdf.getPageCount()>MAX_PAGES)throw Error("This tool supports PDFs with up to 30 pages.");
    const bytes=await pdf.save({useObjectStreams:true,addDefaultPage:false,objectsPerTick:50});
    return new Blob([bytes],{type:"application/pdf"});
  }
  if(!window.pdfjsLib)throw Error("The PDF image engine could not load. Check your internet connection.");
  const source=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
  if(source.numPages>MAX_PAGES)throw Error("This tool supports PDFs with up to 30 pages.");
  const presets={balanced:{dpi:120,quality:.78,max:2200},strong:{dpi:96,quality:.68,max:1800},maximum:{dpi:80,quality:.58,max:1500}};
  const preset=presets[selected]||presets.balanced,out=await PDFLib.PDFDocument.create();
  for(let n=1;n<=source.numPages;n++){
    status.textContent="Compressing PDF page "+n+" of "+source.numPages+"…";
    const page=await source.getPage(n),base=page.getViewport({scale:1});
    const scale=Math.min(preset.dpi/72,preset.max/Math.max(base.width,base.height));
    const viewport=page.getViewport({scale}),canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));
    const ctx=canvas.getContext("2d",{alpha:false});
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
    await page.render({canvasContext:ctx,viewport}).promise;
    const jpg=await canvasBlob(canvas,"image/jpeg",preset.quality),image=await out.embedJpg(await jpg.arrayBuffer());
    const newPage=out.addPage([base.width,base.height]);
    newPage.drawImage(image,{x:0,y:0,width:base.width,height:base.height});
    canvas.width=canvas.height=1;page.cleanup();
  }
  const bytes=await out.save({useObjectStreams:true});
  return new Blob([bytes],{type:"application/pdf"});
}
async function validateEpub(zip,expectedPaths){
  const mime=zip.file("mimetype");
  if(!mime||await mime.async("string")!=="application/epub+zip")throw Error("EPUB validation failed: the required mimetype entry is missing or invalid.");
  const container=zip.file("META-INF/container.xml");
  if(!container)throw Error("EPUB validation failed: META-INF/container.xml is missing.");
  const xmlText=await container.async("text");
  const doc=new DOMParser().parseFromString(xmlText,"application/xml");
  if(doc.querySelector("parsererror"))throw Error("EPUB validation failed: container.xml could not be read.");
  const rootfile=doc.querySelector("rootfile[full-path]");
  const opfPath=rootfile&&rootfile.getAttribute("full-path");
  if(!opfPath||!zip.file(opfPath))throw Error("EPUB validation failed: the book package file could not be found.");
  for(const path of expectedPaths)if(!zip.file(path))throw Error("EPUB validation failed: a book resource is missing ("+path+").");
  return true;
}
async function optimizeEpub(file){
  if(!window.JSZip)throw Error("The EPUB engine could not load. Check your internet connection.");
  const source=await JSZip.loadAsync(file,{checkCRC32:true}),output=new JSZip();
  await validateEpub(source,["mimetype","META-INF/container.xml"]);
  const entries=[];source.forEach((path,entry)=>entries.push({path,entry}));
  const mime=source.file("mimetype");
  output.file("mimetype",await mime.async("uint8array"),{binary:true,compression:"STORE",date:mime.date});
  let optimized=0,imagesChecked=0;
  const gentle=mode.value!=="balanced";
  for(let i=0;i<entries.length;i++){
    const {path,entry}=entries[i];
    if(path==="mimetype")continue;
    status.textContent="Protecting book structure · "+(i+1)+" of "+entries.length+"…";
    if(entry.dir){output.folder(path);continue}
    let data=await entry.async("uint8array");
    if(/\.(jpe?g|png)$/i.test(path)&&data.byteLength>(gentle?180*1024:100*1024)){
      imagesChecked++;
      try{
        const bitmap=await createImageBitmap(new Blob([data]));
        const maxDimension=gentle?2600:2200;
        const ratio=Math.min(1,maxDimension/Math.max(bitmap.width,bitmap.height));
        const isPng=/\.png$/i.test(path);
        const shouldReencode=ratio<1||(!isPng&&data.byteLength>(gentle?350*1024:180*1024));
        if(shouldReencode){
          const canvas=document.createElement("canvas");
          canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
          const ctx=canvas.getContext("2d",{alpha:isPng});
          if(!isPng){ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height)}
          ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
          const smaller=await canvasBlob(canvas,isPng?"image/png":"image/jpeg",isPng?undefined:(gentle ? 0.93 : 0.88));
          if(smaller.size<data.byteLength*0.99){data=new Uint8Array(await smaller.arrayBuffer());optimized++}
          canvas.width=canvas.height=1;
        }
        bitmap.close();
      }catch(e){/* Unsupported, animated or unusual images remain byte-for-byte unchanged. */}
    }
    output.file(path,data,{binary:true,date:entry.date,comment:entry.comment,unixPermissions:entry.unixPermissions,dosPermissions:entry.dosPermissions,createFolders:false});
  }
  status.textContent="Rebuilding and checking the EPUB package…";
  const result=await output.generateAsync({type:"blob",mimeType:"application/epub+zip",compression:"DEFLATE",compressionOptions:{level:6}});
  const verified=await JSZip.loadAsync(result,{checkCRC32:true});
  const expected=entries.filter(x=>!x.entry.dir).map(x=>x.path);
  await validateEpub(verified,expected);
  const bytes=new Uint8Array(await result.slice(0,30).arrayBuffer());
  const view=new DataView(bytes.buffer);
  if(view.getUint32(0,true)!==0x04034b50)throw Error("EPUB validation failed: invalid ZIP package.");
  const nameLength=view.getUint16(26,true),firstName=new TextDecoder().decode(new Uint8Array(await result.slice(30,30+nameLength).arrayBuffer()));
  if(firstName!=="mimetype"||view.getUint16(8,true)!==0)throw Error("EPUB validation failed: mimetype must be the first uncompressed ZIP entry.");
  return {blob:result,optimized,imagesChecked};
}
button.addEventListener("click",async()=>{
  const file=input.files[0];if(!file)return;
  button.disabled=true;status.classList.remove("error");
  try{
    if(file.size>MAX_BYTES)throw Error("This file is larger than 100 MB. Please choose a smaller file.");
    if(isEpub(file)){
      const {blob,optimized,imagesChecked}=await optimizeEpub(file);
      if(blob.size>=file.size){save(file,file.name);status.textContent="The EPUB passed its integrity checks but could not be made smaller. Your original has been downloaded unchanged ("+size(file.size)+"). Images adjusted: "+optimized+" of "+imagesChecked+" checked."}
      else{save(blob,baseName(file.name)+"-tinysize.epub");status.textContent="EPUB checked successfully. "+size(file.size)+" → "+size(blob.size)+" · "+((1-blob.size/file.size)*100).toFixed(1)+"% smaller. Images adjusted: "+optimized+" of "+imagesChecked+" checked. Your original remains unchanged."}
    }else{
      const output=await compressPdf(file);
      if(output.size>=file.size){save(file,file.name);status.textContent="This PDF could not be reduced further with the selected method. Your original has been downloaded unchanged ("+size(file.size)+")."}
      else{save(output,baseName(file.name)+"-tinysize.pdf");status.textContent="Done! "+size(file.size)+" → "+size(output.size)+" · "+((1-output.size/file.size)*100).toFixed(1)+"% smaller ("+size(file.size-output.size)+" saved)."+(mode.value==="preserve"?" Text remains selectable; this light cleanup may produce only a small reduction.":" Pages are converted to images, so text will no longer be selectable. Check readability before sharing.")}
    }
  }catch(e){console.error(e);status.textContent=e.message||"Optimization failed. Try another file.";status.classList.add("error")}
  finally{button.disabled=false}
});
})();