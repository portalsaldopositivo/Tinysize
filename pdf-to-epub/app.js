(()=> {
"use strict";
const $=id=>document.getElementById(id),input=$("source-pdf"),button=$("convert"),status=$("status"),quality=$("image-quality");
const MAX_BYTES=100*1024*1024,MAX_PAGES=40;
$("year").textContent=new Date().getFullYear();
if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const safeName=s=>s.replace(/\.pdf$/i,"").replace(/[<>:"/\\|?*\x00-\x1F]/g,"").trim().slice(0,100)||"My eBook";
const pad=n=>String(n).padStart(3,"0");
const mode=()=>document.querySelector('input[name="format"]:checked').value;
const size=n=>n<1024*1024?(n/1024).toFixed(1)+" KB":(n/1024/1024).toFixed(2)+" MB";
const save=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)};
input.addEventListener("change",()=>{
 const f=input.files[0];button.disabled=!f;status.classList.remove("error");
 $("quality-wrap").hidden=mode()!=="fixed";
 if(!f){status.textContent="";return}
 if(!(f.type==="application/pdf"||/\.pdf$/i.test(f.name))){button.disabled=true;status.textContent="Please choose a PDF file.";status.classList.add("error");return}
 if(f.size>MAX_BYTES){button.disabled=true;status.textContent="This PDF is larger than 100 MB.";status.classList.add("error");return}
 status.textContent=f.name+" · "+size(f.size)+" · PDF";
});
document.querySelectorAll('input[name="format"]').forEach(el=>el.addEventListener("change",()=>{$("quality-wrap").hidden=mode()!=="fixed"}));
function addNav(zip,title,count){
 const links=Array.from({length:count},(_,i)=>'<li><a href="page-'+pad(i+1)+'.xhtml">Page '+(i+1)+'</a></li>').join("");
 zip.file("OEBPS/nav.xhtml",'<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><title>'+esc(title)+' contents</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol>'+links+'</ol></nav></body></html>');
}
function addPackage(zip,title,count,kind){
 const manifest=['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>','<item id="css" href="styles/book.css" media-type="text/css"/>'];
 const spine=[];
 for(let i=1;i<=count;i++){
  manifest.push('<item id="p'+i+'" href="page-'+pad(i)+'.xhtml" media-type="application/xhtml+xml"/>');
  spine.push('<itemref idref="p'+i+'"/>');
  if(kind==="fixed")manifest.push('<item id="img'+i+'" href="images/page-'+pad(i)+'.jpg" media-type="image/jpeg"/>');
 }
 const layout=kind==="fixed"?'<meta property="rendition:layout">pre-paginated</meta><meta property="rendition:orientation">auto</meta><meta property="rendition:spread">auto</meta>':"";
 const opf='<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="en" prefix="rendition: http://www.idpf.org/vocab/rendition/#"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="pub-id">urn:tinysize:'+crypto.randomUUID()+'</dc:identifier><dc:title>'+esc(title)+'</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">'+new Date().toISOString().replace(/\.\d{3}Z$/,"Z")+'</meta>'+layout+'</metadata><manifest>'+manifest.join("")+'</manifest><spine>'+spine.join("")+'</spine></package>';
 zip.file("OEBPS/content.opf",opf);
}
function xhtmlPage(title,body,viewport){
 return '<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" lang="en" xml:lang="en"><head><title>'+esc(title)+'</title><link rel="stylesheet" type="text/css" href="styles/book.css"/>'+(viewport?'<meta name="viewport" content="width='+viewport.width+',height='+viewport.height+'"/>':"")+'</head><body>'+body+'</body></html>';
}
async function fixedPage(pdf,pageNo,zip,title){
 const page=await pdf.getPage(pageNo),base=page.getViewport({scale:1}),max=1800;
 const scale=Math.min(1800/Math.max(base.width,base.height),2);
 const viewport=page.getViewport({scale}),canvas=document.createElement("canvas");
 canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));
 const ctx=canvas.getContext("2d",{alpha:false});ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
 await page.render({canvasContext:ctx,viewport}).promise;
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Could not render PDF page "+pageNo)),"image/jpeg",quality.value==="high"?.91:.82));
 zip.file("OEBPS/images/page-"+pad(pageNo)+".jpg",blob,{binary:true,compression:"STORE"});
 const body='<main class="fixed-page"><img src="images/page-'+pad(pageNo)+'.jpg" alt="Page '+pageNo+'"/></main>';
 zip.file("OEBPS/page-"+pad(pageNo)+".xhtml",xhtmlPage(title+" — Page "+pageNo,body,{width:Math.round(base.width),height:Math.round(base.height)}));
 canvas.width=canvas.height=1;page.cleanup();
}
function extractText(items){
 const lines=[];let line="";
 for(const item of items){
  const str=(item.str||"").replace(/\s+/g," ").trim();if(str)line+=(line?" ":"")+str;
  if(item.hasEOL&&line){lines.push(line);line=""}
 }
 if(line)lines.push(line);
 return lines;
}
async function reflowPage(pdf,pageNo,zip,title){
 const page=await pdf.getPage(pageNo),content=await page.getTextContent(),lines=extractText(content.items);
 const body='<article class="text-page"><h1>'+esc(title)+'</h1><h2>Page '+pageNo+'</h2>'+(lines.length?lines.map(line=>'<p>'+esc(line)+'</p>').join(""):'<p class="empty">No selectable text was found on this page. It may contain only an image or scanned text.</p>')+'</article>';
 zip.file("OEBPS/page-"+pad(pageNo)+".xhtml",xhtmlPage(title+" — Page "+pageNo,body));
 page.cleanup();
}
async function convert(file){
 if(!window.pdfjsLib||!window.JSZip)throw Error("The PDF or EPUB engine could not load. Check your internet connection.");
 const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
 if(pdf.numPages>MAX_PAGES)throw Error("This tool supports up to 40 pages per PDF to protect your device's memory.");
 if(pdf.numPages<1)throw Error("The PDF has no readable pages.");
 const kind=mode(),title=safeName(file.name),zip=new JSZip();
 zip.file("mimetype","application/epub+zip",{compression:"STORE"});
 zip.file("META-INF/container.xml",'<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
 zip.file("OEBPS/styles/book.css",kind==="fixed"?"html,body{margin:0;padding:0;width:100%;height:100%;background:#fff}.fixed-page{width:100%;height:100%;display:flex;align-items:center;justify-content:center}.fixed-page img{display:block;width:100%;height:100%;object-fit:contain}":"body{font-family:serif;line-height:1.55;margin:5%;color:#222}h1{font-size:1.5em}h2{font-size:.9em;color:#777;font-weight:normal}p{margin:.7em 0;text-align:left}.empty{font-style:italic;color:#777}");
 addNav(zip,title,pdf.numPages);
 for(let i=1;i<=pdf.numPages;i++){
  status.textContent=(kind==="fixed"?"Rendering illustrated page ":"Extracting text from page ")+i+" of "+pdf.numPages+"…";
  if(kind==="fixed")await fixedPage(pdf,i,zip,title);else await reflowPage(pdf,i,zip,title);
 }
 addPackage(zip,title,pdf.numPages,kind);
 status.textContent="Building EPUB file…";
 const blob=await zip.generateAsync({type:"blob",mimeType:"application/epub+zip",compression:"DEFLATE",compressionOptions:{level:5},streamFiles:true},meta=>{if(meta.percent%20<1)status.textContent="Building EPUB file… "+Math.round(meta.percent)+"%"});
 const check=await JSZip.loadAsync(blob,{checkCRC32:true});
 if(await check.file("mimetype").async("string")!=="application/epub+zip"||!check.file("META-INF/container.xml")||!check.file("OEBPS/content.opf")||!check.file("OEBPS/nav.xhtml"))throw Error("The generated EPUB did not pass its package check.");
 const opf=await check.file("OEBPS/content.opf").async("string");
 if(!opf.includes('id="p'+pdf.numPages+'"'))throw Error("The EPUB package is missing a page entry.");
 const bytes=new Uint8Array(await blob.slice(0,30).arrayBuffer()),view=new DataView(bytes.buffer),nameLen=view.getUint16(26,true),firstName=new TextDecoder().decode(new Uint8Array(await blob.slice(30,30+nameLen).arrayBuffer()));
 if(firstName!=="mimetype"||view.getUint16(8,true)!==0)throw Error("The EPUB ZIP header is not valid.");
 return {blob,pages:pdf.numPages,kind};
}
button.addEventListener("click",async()=>{
 const file=input.files[0];if(!file)return;
 button.disabled=true;status.classList.remove("error");
 try{
  if(file.size>MAX_BYTES)throw Error("This PDF is larger than 100 MB.");
  const result=await convert(file),name=safeName(file.name)+".epub";
  save(result.blob,name);
  status.textContent="EPUB created and package-checked · "+result.pages+" pages · "+size(result.blob.size)+". "+(result.kind==="fixed"?"Fixed-layout pages preserve the PDF's visual appearance; page text is not selectable.":"Reflowable text was extracted; proofread the reading order and check any scanned pages. Images and original page design were not carried over.");
 }catch(e){console.error(e);status.textContent=e.message||"Conversion failed. Please try another PDF.";status.classList.add("error")}
 finally{button.disabled=false}
});
})();