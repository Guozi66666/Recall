"""Run with python3 tests/browser.py (Playwright + Chromium). Uses only disposable local browser profiles."""
from pathlib import Path
from datetime import date,timedelta
from tempfile import TemporaryDirectory
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from functools import partial
import shutil, json

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

def check(browser, url, directory):
    errors=[]
    ctx=browser.new_context(viewport={'width': 390, 'height':844}, has_touch=True, is_mobile=True,
                            locale='zh-CN',timezone_id='Asia/Shanghai',accept_downloads=True)
    p=ctx.new_page()
    p.set_default_timeout(5000)
    p.on('pageerror',lambda e: errors.append(e))
    p.on('request',lambda r: errors.append(r.url) if r.url.startswith('http') and not r.url.startswith(url) else None)
    p.on('console',lambda m: print('console:',m.text) if m.type=='error' else None)
    def state():
        return p.evaluate("async()=> (await import('./store.js')).load()")
    def click(s): p.locator(s).first.click()
    def act(key): click('[data-action="'+key+'"]:visible')
    def page(key): click('button[data-page="'+key+'"]:visible')
    def fill(key,value): p.locator('[name="'+key+'"]').fill(value)
    def closed(): p.wait_for_selector('dialog',state='detached')
    def reload():
        p.reload()
        p.wait_for_selector('.hero')
    def no_overflow():
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.viewport_size
        assert p.evaluate('[...document.querySelectorAll("dialog")].every(d=>d.scrollWidth<=d.clientWidth+1)'),p.viewport_size
    def finish():
        click('.rv-summary .primary')
        closed()
    p.goto(url)
    p.wait_for_selector('.hero')
    p.wait_for_function("!!navigator.serviceWorker.controller")
    assert len(state()['cards'])==12
    assert p.locator('.list-item').count()==8
    for width,height in [(320,568),(375,667),(390,844),(428,926),(540,740),(600,810),(768,1024),(834,1194),(1024,768),(1280,800),(1440,960)]:
        p.set_viewport_size({'width':width,'height':height})
        for section in ['library','errors','stats','settings','home']:
            page(section)
            no_overflow()
        click('.create')
        no_overflow()
        act('close')
        click('.start')
        no_overflow()
        click('[data-rv=all]')
        no_overflow()
        click('.rv-exit')
    print('PASS 11 viewport widths × navigation + editor + review')
    p.set_viewport_size({'width':390,'height':844})
    page('stats')
    click('[data-st-range="30"]')
    assert p.locator('[data-st-chart]').count()==30
    click('[data-st-move=prev]')
    click('[data-st-move=today]')
    page('settings')
    act('offline')
    p.get_by_text('离线文件已就绪').wait_for()
    act('close')
    ctx.set_offline(True)
    reload()
    print('PASS offline cache after first visit, statistics')
    page('settings')
    act('subjects')
    act('add-subject')
    fill('name','我的笔记')
    click('[type=submit]')
    closed()
    act('exam')
    fill('examName','模拟测试')
    fill('examDate','2030-10-01')
    click('[type=submit]')
    closed()
    act('dark')
    p.wait_for_selector('html[data-theme=dark]')
    act('intervals')
    p.locator('[name=day]').last.fill('42')
    click('[type=submit]')
    closed()
    click('.create')
    title='我的问题 <i>测试</i>'
    fill('title',title)
    fill('category','核心概念')
    p.locator('[name=subjectId]').select_option(label='我的笔记')
    fill('answer','这里有一个关键词。\n下一段是β受体。')
    fill('tags','考点、重点')
    fill('keywords','关键词,β受体')
    click('[type=submit]')
    closed()
    act('demo')
    click('#confirm')
    closed()
    data=state()
    assert len(data['cards'])==1 and not data['logs'] and len(data['subjects'])==7
    assert data['settings']['examDate']=='2030-10-01' and data['settings']['intervals'][-1]==42
    reload()
    assert data==state()
    print('PASS offline CRUD, custom subject and preferences, demo cleanup, exact reload')
    click('.search-btn')
    p.locator('[type=search]').fill('β受体 重点')
    click('.matches button.list-item')
    assert p.locator('.detail h2').text_content()==title
    act('edit')
    fill('title','编辑后的标题')
    click('[type=submit]')
    closed()
    click('.start')
    assert 'β受体' not in p.locator('.rv-answer').text_content()
    click('[data-mode="1"]')
    assert p.locator('.rv-gap').count()==2
    click('.rv-gap')
    assert p.locator('mark').text_content()=='关键词'
    click('[data-mode="2"]')
    click('[data-rv=next]')
    assert p.locator('.rv-paragraph').count()==1
    click('[data-rv=all]')
    click('[data-grade="0"]')
    finish()
    reload()
    day=date.fromisoformat(state()['logs'][0]['day'])
    assert state()['cards'][0]['due']==str(day+timedelta(days=1))
    for grade,interval in [(1,1),(2,1),(3,2)]:
        page('errors')
        assert p.locator('.list-item').count()==1
        act('practice-list')
        click('[data-rv=all]')
        click('[data-grade="'+str(grade)+'"]')
        finish()
        assert state()['cards'][0]['due']==str(day+timedelta(days=interval))
    assert not p.locator('.list-item').count()
    assert p.locator('.count').text_content()=='0'
    print('PASS full text and tag search, editing, hidden answer, cloze, paragraphs, grades, dates and error book')
    before=state()
    page('settings')
    act('data')
    dest=Path(directory)/'private-synthetic.json'
    with p.expect_download() as info:
        act('export')
    info.value.save_as(dest)
    assert json.loads(dest.read_text())['data']==before
    act('close')
    page('library')
    click('.list-item')
    click('.delete')
    click('#confirm')
    closed()
    assert not state()['cards']
    page('settings')
    act('data')
    corrupted=Path(directory)/'corrupted.json'
    corrupted.write_text(dest.read_text().replace('测试','损坏'))
    p.locator('[type=file]').set_input_files(corrupted)
    p.locator('[role=alert]').wait_for()
    assert not state()['cards']
    p.locator('[type=file]').set_input_files(dest)
    click('#confirm')
    closed()
    reload()
    after=state()
    assert before['revision']<after['revision']
    before['revision']=after['revision']
    assert before==after
    assert not errors,errors
    print('PASS offline real download, corrupt file rejection, restored data equality, no external requests')
    p.close()
    p=ctx.new_page()
    p.goto(url)
    p.wait_for_selector('.hero')
    assert state()==after
    assert p.locator('html').get_attribute('data-theme')=='dark'
    page('library')
    click('.list-item')
    act('edit')
    fill('title','长标题'+('卡片标题'*70))
    click('[type=submit]')
    closed()
    no_overflow()
    click('.list-item')
    no_overflow()
    act('practice')
    no_overflow()
    print('PASS offline new tab restart, theme and long titles')
    ctx.close()

if __name__=='__main__':
    with TemporaryDirectory() as directory, sync_playwright() as pw:
        shutil.copytree(Path(__file__).resolve().parents[1]/'app',Path(directory)/'recall')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=directory))
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
        check(browser,f'http://127.0.0.1:{server.server_port}/recall/',directory)
        browser.close()
        server.shutdown()
