(()=> {
"use strict";
const $=id=>document.getElementById(id);
const input=$("pdf-file"),info=$("file-info"),button=$("split-button"),status=$("status");
const rangeSetting=$("range-setting"),groupSetting=$("group-setting"),rangeInput=$("page-ranges"),groupInput=$("group-size");
const MAX_BYTES=100*1024*1024,MAX_PAGES=500;
$("year").textContent=new Date().getFullYear();
let selectedFile=null,pageCount=0;
const mode=()=>document.querySelector('input[name="mode"]:checked').value;
const formatSize=n=>n<1024*1024?(n/1024).toFixed(1)+" KB":(n/1024/1024).toFixed(2)+" MB";
const baseName=name=>name.replace(/\.pdf$/i,"").replace(/[^a-z0-9-_]+/gi,"-").slice(0,70)||"document";
const save=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)};
function updateMode(){const m=mode();rangeSetting.hidden=m!=="extract";groupSetting.hidden=m!=="groups";button.textContent=m==="extract"?"Extract pages →":m==="individual"?"Split into individual PDFs →":"Split into page groups →";status.textContent=""}
document.querySelectorAll('input[name="mode"]').forEach(el=>el.addEventListener("change",updateMode));
input.addEventListener("change",async()=>{
 selectedFile=input.files&&input.files[0];pageCount=0;button.disabled=true;info.style.display="none";status.classList.remove("error");status.textContent="";
 if(!selectedFile)return;
 if(selectedFile.size>MAX_BYTES){status.textContent="This file is larger than 100 MB. Choose a smaller PDF.";status.classList.add("error");return}
 if(selectedFile.type!=="application/pdf"&&!/\.pdf$/i.test(selectedFile.name)){status.textContent="Please choose a valid PDF file.";status.classList.add("error");return}
 if(!window.PDFLib){status.textContent="The PDF engine could not load. Check your internet connection and refresh the page.";status.classList.add("error");return}
 try{
  const doc=await PDFLib.PDFDocument.load(await selectedFile.arrayBuffer(),{ignoreEncryption:false});
  pageCount=doc.getPageCount();
  if(pageCount<1||pageCount>MAX_PAGES)throw Error("This tool supports PDFs with 1 to 500 pages.");
  info.textContent=selectedFile.name+" · "+pageCount+" pages · "+formatSize(selectedFile.size);
  info.style.display="block";button.disabled=false;status.textContent="PDF ready. Choose your split options.";
 }catch(e){selectedFile=null;status.textContent=e.message&&/encrypt/i.test(e.message)?"This PDF is password-protected. Remove its password before splitting.":(e.message||"Could not open this PDF. Make sure the file is not damaged or password-protected.");status.classList.add("error")}
});
function parseRanges(value,total){
 const raw=value.trim();if(!raw)throw Error("Enter the page numbers or ranges you want to extract.");
 const parts=raw.split(",").map(x=>x.trim());if(parts.some(x=>!x))throw Error("Check the page range format. Example: 1-3, 5, 8-10.");
 const pages=[],seen=new Set();
 for(const part of parts){
  const match=part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!match)throw Error("Invalid page range: "+part+". Use a format such as 1-3, 5, 8-10.");
  const start=Number(match[1]),end=match[2]?Number(match[2]):start;
  if(start<1||end<1||start>total||end>total)throw Error("Page numbers must be between 1 and "+total+".");
  if(end<start)throw Error("In "+part+", the ending page must be greater than or equal to the starting page.");
  for(let n=start;n<=end;n++){if(!seen.has(n)){seen.add(n);pages.push(n-1)}}
 }
 return pages;
}
async function makePdf(source,indices){
 const out=await PDFLib.PDFDocument.create();
 const copied=await out.copyPages(source,indices);
 copied.forEach(page=>out.addPage(page));
 const bytes=await out.save({useObjectStreams:true});
 return new Blob([bytes],{type:"application/pdf"});
}
button.addEventListener("click",async()=>{
 if(!selectedFile)return;
 button.disabled=true;status.classList.remove("error");
 try{
  status.textContent="Opening PDF…";
  const source=await PDFLib.PDFDocument.load(await selectedFile.arrayBuffer());
  const total=source.getPageCount(),m=mode(),name=baseName(selectedFile.name);
  if(m==="extract"){
   const pages=parseRanges(rangeInput.value,total);
   if(!pages.length)throw Error("Select at least one page.");
   status.textContent="Extracting "+pages.length+" page(s)…";
   const blob=await makePdf(source,pages);save(blob,name+"-pages.pdf");
   status.textContent="Done! "+pages.length+" page(s) saved in a new PDF. Your original is unchanged.";
  }else{
   if(!window.JSZip)throw Error("The ZIP library could not load. Check your internet connection.");
   const zip=new JSZip(),size=m==="individual"?1:Number(groupInput.value);
   if(!Number.isInteger(size)||size<1||size>total)throw Error("Enter a group size between 1 and "+total+".");
   const files=Math.ceil(total/size);
   for(let start=0,index=1;start<total;start+=size,index++){
    const end=Math.min(start+size,total),indices=Array.from({length:end-start},(_,i)=>start+i);
    status.textContent="Creating PDF "+index+" of "+files+"…";
    const blob=await makePdf(source,indices);
    const suffix=m==="individual"?"page-"+String(index).padStart(3,"0"):"pages-"+String(start+1).padStart(3,"0")+"-"+String(end).padStart(3,"0");
    zip.file(name+"-"+suffix+".pdf",blob);
   }
   status.textContent="Preparing ZIP archive…";
   const archive=await zip.generateAsync({type:"blob",compression:"DEFLATE",compressionOptions:{level:4}});
   save(archive,name+"-split-pdfs.zip");
   status.textContent="Done! "+files+" PDF file(s) created and packed into a ZIP. Your original is unchanged.";
  }
 }catch(e){console.error(e);status.textContent=e.message||"Something went wrong while splitting the PDF.";status.classList.add("error")}
 finally{button.disabled=!selectedFile}
});
updateMode();
})();