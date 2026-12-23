"""Isolated synthetic browser test, no live farm data or external requests."""
from pathlib import Path
import json, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
record={"id":123456789,"code":"LT/TEST","name":"TEST 100 mg/ml","routes":[{"name":"IM","code":1,"species":[{"name":"Galvijas","code":2,"withdrawalPeriod":[{"num":3,"name":"paros","tissue":{"name":"Pienas","code":3}}]}]}],"documents":[{"id":"00000000-0000-0000-0000-000000000001","name":"TEST.pdf","lang":"LT"}],"extra_test_field":"<img src=x onerror=alert(1)>"}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    page=browser.new_page()
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("dialog",lambda d:d.accept())
    page.route("https://cdn.jsdelivr.net/**",lambda r:r.abort())
    def fake(r):
        if "/doc/" in r.request.url:
            r.fulfill(status=200,content_type="application/pdf",headers={"access-control-allow-origin":"*"},body=b"%PDF-1.4\n% synthetic test bytes\n%%EOF")
        else:
            body=record if "/api/med/" in r.request.url else {"data":[record],"total":1}
            r.fulfill(status=200,content_type="application/json",headers={"access-control-allow-origin":"*"},body=json.dumps(body))
    page.route("https://vetvaistai.vmvt.lt/**",fake)
    page.goto(f"http://127.0.0.1:{server.server_port}/vetas3.html")
    page.evaluate("""()=>{const d=loadM(); d.catalog.test={name:'TEST vaistas',kind:'receptinis',withdrawalRules:[]};d.batches.b1={id:'b1',med_key:'test',name:'TEST vaistas',kind:'receptinis',qty_left:10,unit:'ml',owner:VET_OWNER,serial:'TEST'};persist(STORE_M,d);renderM();switchTab('meds');document.querySelector('#prep-details').open=true;}""")
    page.locator("#prep-query").fill("TEST")
    page.locator("#prep-search").click()
    page.get_by_role("button",name="Peržiūrėti",exact=True).click()
    page.locator("#prep-accept").click()
    page.wait_for_function("loadM().catalog.test.preparationDescription?.record?.id===123456789")
    page.wait_for_function("""async()=>!!(await prepDocumentGet(prepDocumentKey(loadM().catalog.test.preparationDescription.record,loadM().catalog.test.preparationDescription.record.documents[0])))""")
    assert page.evaluate("loadM().batches.b1.qty_left")==10
    assert page.evaluate("loadM().catalog.test.withdrawalRules[0].duration")==3
    assert page.evaluate("""formatMedicationWithhold({name:'TEST',withdrawalRulesSnapshot:[{production:'Pienas',duration:3,unit:'days'}],plannedLastDoseAt:'2026-12-23T12:00:00Z'})""")=="TEST: Pienas: 3 par. po paskutinio vaisto panaudojimo"
    page.reload()
    page.evaluate("switchTab('meds')")
    page.evaluate("document.querySelector('#prep-details').open=true")
    page.get_by_text("PDF / tekstas neprisijungus",exact=True).click()
    page.get_by_role("button",name="Atidaryti išsaugotą PDF").wait_for()
    assert page.locator("#prep-stored img").count()==0
    assert not errors,errors
    browser.close()
server.shutdown()
print("PASS: browser import, unchanged stock, cached PDF bytes after reload, duration-only treatment output, no JS exceptions.")
