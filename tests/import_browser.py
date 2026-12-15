"""Local integration check for the V1.1 batch importer. No access to real browser profiles."""
from browser import Handler, ThreadingHTTPServer, Thread, TemporaryDirectory, Path, partial
from playwright.sync_api import sync_playwright
import shutil, json

SAMPLE = """科目：结构测试
资料：课堂笔记
---
问题：A <b>标题</b>
答案：第一行
第二行
挖空：第二行
来源：第 2 页
标签：简答，★★
---
问题：B
答案：需确认
核对：请核对原文
---
问题：A <b>标题</b>
答案：第一行
第二行"""

def check(browser,url):
    errors=[]
    ctx=browser.new_context(locale="zh-CN",is_mobile=True,has_touch=True,viewport={'width':390,'height':844})
    p=ctx.new_page()
    p.set_default_timeout(6500)
    p.on('pageerror',lambda error:errors.append(str(error)))
    p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') and not r.url.startswith(url) else None)
    p.goto(url)
    p.wait_for_selector('.import-open')
    p.wait_for_function('!!navigator.serviceWorker.controller')
    def click(selector): p.locator(selector).first.click()
    def load(): return p.evaluate("async()=> (await import('./store.js')).load()")
    def shot(name):
        p.wait_for_timeout(240)
        p.screenshot(path=str(Path(url_root)/('screen-'+name+'.png')))
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.imp-body,.imp,.import-dialog')].every(e=>e.scrollWidth<=e.clientWidth+1)"),name
    old=load()
    ctx.set_offline(True)
    p.reload()
    for w,h in [(320,568),(390,844),(768,1024),(1280,800)]:
        p.set_viewport_size({'width':w,'height':h})
        p.emulate_media(color_scheme='dark' if w==768 else 'light')
        shot('home'+str(w))
        click('.import-open')
        shot('start'+str(w))
        p.fill('#deck-text',SAMPLE)
        click('#preview')
        shot('list'+str(w))
        assert p.locator('.drafts article').count()==3
        assert p.locator('.drafts b').count()==0
        assert p.locator('#add-deck').text_content()=='导入 1 张'
        click('[data-list=warnings]')
        click('[data-edit="1"]')
        shot('edit'+str(w))
        p.fill('[name=answer]','已确认')
        click('#imp-save')
        click('[data-list=all]')
        assert p.locator('#add-deck').text_content()=='导入 2 张'
        if w!=1280:click('dialog [data-action=close]')
    assert old==load()
    click('#add-deck')
    click('#view-import')
    assert p.locator('.list-item').count()==2
    new=load()
    assert new['cards'][2:]==old['cards'] and new['logs']==old['logs'] and new['settings']==old['settings']
    assert new['cards'][1]['answer']=='已确认'
    assert new['cards'][0]['origin']['source']=='第 2 页'
    assert new['cards'][0]['keywords']==['第二行']
    restored=p.evaluate("async()=>{const s=await import('./store.js');return s.restore(s.backup(await s.load()))}")
    assert restored==new
    p.reload()
    assert new==load()
    click('.import-open')
    p.locator('#deck-file').set_input_files({'name':'deck.json','mimeType':'application/json','buffer':json.dumps({
       'subject':'结构测试','cards':[{'title':'B','answer':'已确认'}]}).encode()})
    p.wait_for_function("document.querySelector('#deck-text').value.length>1")
    click('#preview')
    assert p.locator('#add-deck').is_disabled()
    click('#imp-back')
    p.fill('#deck-text','问题：不完整')
    click('#preview')
    p.wait_for_selector('.imp-error')
    assert new==load()
    click('dialog [data-action=batches]')
    click('[data-undo="0"]')
    click('#confirm')
    p.wait_for_selector('dialog',state='detached')
    after=load()
    assert after['cards']==old['cards'] and after['logs']==old['logs']
    assert not errors,errors
    print('PASS: mobile/tablet/desktop, offline restart, HTML safety, edit, reimport, file, invalid input, deletion isolation')
    ctx.close()

if __name__=='__main__':
    with TemporaryDirectory() as url_root, sync_playwright() as pw:
        shutil.copytree(Path(__file__).resolve().parents[1]/'app',Path(url_root)/'Recall')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=url_root))
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
        check(browser,f'http://127.0.0.1:{server.server_port}/Recall/')
        browser.close()
        server.shutdown()
