const {chromium}=require("playwright");
const fs=require("node:fs"),http=require("node:http"),assert=require("node:assert/strict");
(async()=>{
 const reader=fs.readFileSync("invoice-reader.html","utf8");
 const server=http.createServer((req,res)=>{
   res.setHeader("Content-Type","text/html; charset=utf-8");
   res.end(req.url==="/invoice-reader.html"?reader:"<!doctype html><meta charset=utf-8><title>Reader test</title>");
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 let browser;
 try{
  browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:["--no-sandbox"]});
  const sample=await browser.newPage({viewport:{width:1000,height:200}});
  await sample.setContent('<html><body style="font:32px Arial; background:white; color:black">ALBIOTIC intram. 10 ml N24<br>10 vnt 42.95 429.50</body></html>');
  const pdf=await sample.pdf({format:"A4"});
  const png=await sample.screenshot();
  const host=await browser.newPage();
  await host.goto("http://127.0.0.1:"+server.address().port+"/");
  async function extract(pdf,data){
    return host.evaluate(({pdf,data})=>new Promise((resolve,reject)=>{
      const f=document.createElement("iframe");f.hidden=true;f.setAttribute("sandbox","allow-scripts");
      const id="test-"+String(pdf);
      let sent=false;
      const timer=setTimeout(()=>{done();reject(Error("Reader timed out"));},165000);
      const done=()=>{clearTimeout(timer);removeEventListener("message",listener);f.remove();};
      const listener=e=>{
        if(e.source!==f.contentWindow)return;
        if(e.data?.type==="invoice-reader-ready"&&!sent){sent=true;f.contentWindow.postMessage({type:"invoice-read",id,pdf,data:pdf?Uint8Array.from(data).buffer:data},"*");}
        if(e.data?.id!==id)return;
        if(e.data.type==="invoice-result"){done();resolve(e.data.text);}
        if(e.data.type==="invoice-error"){done();reject(Error(e.data.text));}
      };
      addEventListener("message",listener);f.src="/invoice-reader.html";document.body.appendChild(f);
    }),{pdf,data:pdf?[...data]:data});
  }
  const text=await extract(true,pdf);
  assert.match(text,/ALBIOTIC/i);assert.match(text,/429[.,]50/);
  const ocr=await extract(false,"data:image/png;base64,"+png.toString("base64"));
  assert.match(ocr,/ALBIOTIC/i);assert.match(ocr,/N\s*24/i);
  console.log("Actual browser: PDF.js extracted text; Tesseract recognized synthetic invoice image.");
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exit(1)});
