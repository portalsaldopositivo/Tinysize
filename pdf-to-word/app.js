(()=>{
const $=id=>document.getElementById(id),input=$("pdf-file"),button=$("convert"),status=$("status");
$("year").textContent=new Date().getFullYear();
if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
input.addEventListener("change",()=>{button.disabled=!input.files.length;status.textContent=input.files.length?input.files[0].name:"";status.classList.remove("error")});
function save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function makeLine(items){const sorted=items.sort((a,b)=>a.x-b.x);let text="";for(let i=0;i<sorted.length;i++){const item=sorted[i],prev=sorted[i-1];if(prev){const gap=item.x-(prev.x+prev.width);text+=(gap>Math.max(8,prev.fontSize*.45)?"   ":" ")}text+=item.str}return {text:text.trim(),fontSize:sorted.reduce((n,x)=>n+x.fontSize,0)/sorted.length,x:sorted[0]?.x||0}}
async function readPage(page){const content=await page.getTextContent(),items=content.items.filter(x=>x.str&&x.str.trim()).map(x=>({str:x.str,x:x.transform[4],y:x.transform[5],width:x.width||0,fontSize:Math.abs(x.transform[0])||Math.abs(x.transform[3])||11}));if(!items.length)return [];
items.sort((a,b)=>b.y-a.y||a.x-b.x);const lines=[];for(const item of items){let line=lines.find(l=>Math.abs(l.y-item.y)<=Math.max(2,item.fontSize*.22));if(!line)lines.push(line={y:item.y,items:[]});line.items.push(item)}return lines.map(l=>makeLine(l.items)).filter(l=>l.text)}
async function ocrPage(page,worker){const viewport=page.getViewport({scale:2}),canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const ctx=canvas.getContext("2d");await page.render({canvasContext:ctx,viewport}).promise;const result=await worker.recognize(canvas);canvas.width=canvas.height=1;return (result.data.text||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(text=>({text,fontSize:11,x:0}))}
function buildParagraphs(docx,lines,pageIndex,medianSize){const out=[];if(pageIndex)out.push(new docx.Paragraph({children:[],pageBreakBefore:true}));for(const line of lines){const text=line.text.trim();if(!text)continue;const heading=line.fontSize>medianSize*1.28&&text.length<110;out.push(new docx.Paragraph({spacing:{after:heading?140:90,line:276},indent:{firstLine:line.x>18?Math.min(500,Math.round(line.x*12)):0},children:[new docx.TextRun({text,bold:heading,size:heading?Math.min(32,Math.round(line.fontSize*2)):22})]}))}return out}
button.addEventListener("click",async()=>{const file=input.files[0];if(!file)return;button.disabled=true;status.classList.remove("error");let worker=null;try{
async function loadLibrary(globalName,urls){
if(window[globalName])return;
for(const url of urls){try{await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=url;s.async=true;s.onload=resolve;s.onerror=()=>{s.remove();reject(new Error("Could not load "+url))};document.head.appendChild(s)});if(window[globalName])return}catch(e){console.warn(e)}}
throw Error("Could not load "+globalName+". Please check your connection and try again.");
}
async function ensureLibraries(){
await loadLibrary("pdfjsLib",["https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js","https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js","https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js"]);
if(!window.docx)await loadLibrary("docx",["https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js","https://unpkg.com/docx@8.5.0/build/index.umd.js","https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.min.js","https://cdnjs.cloudflare.com/ajax/libs/docx/8.5.0/docx.umd.min.js"]);
pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}
await ensureLibraries();
const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise,pages=[];
let needsOcr=false;
for(let p=1;p<=pdf.numPages;p++){status.textContent="Reading page "+p+" of "+pdf.numPages+"…";const page=await pdf.getPage(p);let lines=await readPage(page);if(!lines.length){needsOcr=true;pages.push({page,lines:null})}else pages.push({page,lines})}
if(needsOcr){if(!window.Tesseract)await loadLibrary("Tesseract",["https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js","https://unpkg.com/tesseract.js@5/dist/tesseract.min.js"]);status.textContent="Preparing OCR for scanned pages…";worker=await Tesseract.createWorker("eng+por",1,{logger:m=>{if(m.status==="recognizing text")status.textContent="Recognizing scanned text… "+Math.round((m.progress||0)*100)+"%"}})}
const all=[];for(let i=0;i<pages.length;i++){const entry=pages[i];if(!entry.lines){status.textContent="Recognizing scanned page "+(i+1)+" of "+pdf.numPages+"…";entry.lines=await ocrPage(entry.page,worker)}if(entry.lines.length)all.push(...buildParagraphs(docx,entry.lines,i,entry.lines.map(x=>x.fontSize).sort((a,b)=>a-b)[Math.floor(entry.lines.length/2)]||11))}
if(!all.length)throw Error("No readable text was found. The PDF may be blank, protected or too unclear for OCR.");
const doc=new docx.Document({sections:[{properties:{page:{margin:{top:900,right:900,bottom:900,left:900}}},children:all}]});
const blob=await docx.Packer.toBlob(doc);save(blob,file.name.replace(/\.pdf$/i,"")+".docx");status.textContent=needsOcr?"Done — Word file created using OCR. Check names, numbers and formatting carefully.":"Done — Word file downloaded. Text order and basic headings were preserved; review the layout.";
}catch(e){console.error(e);status.textContent=e.message||"Conversion failed. Try another PDF.";status.classList.add("error")}finally{if(worker)try{await worker.terminate()}catch{}button.disabled=false}});
})();