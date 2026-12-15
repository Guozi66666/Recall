import { today, load, save, streak, daysBetween } from './store.js'
import { icon, badge, esc, button, tool, options, grades, modal, close, toast } from './ui.js'
import { stats, bindStats } from './stats.js'
import { review } from './review.js'
import { openEditor, subjectEditor, manageSubjects, details } from './editors.js'
import { settings, settingsAction } from './settings.js'
import { openImport, showBatches } from './import.js'

const pages = {
  home:['首页','house'], library:['知识库','book-open'], errors:['错题本','bookmark'],
  stats:['学习统计','chart-column'], settings:['设置','settings']
}
const $ = selector=>document.querySelector(selector)
const media = matchMedia('(prefers-color-scheme: dark)')
let state, saving=false, page='home', subject='', filter='', category='', batch='', limit=60, lastDay
const ctx = {get state(){return state},get subject(){return subject},esc,icon,badge,modal,close,toast,commit,render,progress,go}
function due(){
  const day=today()
  return state.cards.filter(c=>c.due<=day).sort((a,b)=>a.due.localeCompare(b.due))
}
function progress(remaining=due().length){
  const day=today()
  const done=new Set(state.logs.filter(l=>l.day===day).map(l=>l.cardId)).size
  const total=done+remaining
  return {done,total,percent:total ? Math.round(done*100/total) : 0}
}
function syncTheme(){
  const choice=state.settings.theme
  const theme=choice==='system'?(media.matches?'dark':'light'):choice
  document.documentElement.dataset.theme=theme
  $('meta[name="theme-color"]').content=theme==='dark'?'#16171e':'#f7f8fc'
}
async function commit(mutator){
  if(saving) return false
  saving=true
  try{
    const updated=globalThis.structuredClone?structuredClone(state):JSON.parse(JSON.stringify(state))
    mutator(updated)
    await save(updated)
    state=updated
  }catch(e){
    toast(e.message || '保存失败，请检查可用空间')
    return false
  }finally{ saving=false }
  render()
  return true
}
const navItem = key => `<button data-page="${key}" ${page===key?'aria-current="page"':''}>${icon(pages[key][1],21)}${pages[key][0]}</button>`
function sidebar(){
  const entries=Object.keys(pages)
  const scroll=$('aside .subjects')?.scrollTop || 0
  $('aside').innerHTML=`
    <button class="brand" data-page="home"><img src="./logo.svg" width="39" alt="">知忆<span>· Recall</span></button>
    <nav aria-label="页面">${entries.slice(0,-1).map(navItem).join('')}</nav>
    <div class="subject-head"><button data-action="subjects" title="管理科目">我的科目</button>${tool('add-subject','plus','添加科目')}</div>
    <div class="subjects">
      ${state.subjects.map(s=>`<button data-subject="${s.id}" class="${subject===s.id?'current':''}"><i style="background:${s.color}"></i><span>${esc(s.name)}</span></button>`).join('')}
    </div>
    <div class="aside-end">${navItem('settings')}
    <button class="local" data-action="data">${icon('cloud-check',18)}数据已保存在本机</button></div>`
  $('aside .subjects').scrollTop=scroll
  $('.tabs').innerHTML=entries.map(navItem).join('')
}
function header(){
  const date = new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date()).replace('星期','  星期')
  const sub = state.subjects.find(s=>s.id===subject)
  const title=page==='home'?'今日学习':sub && page==='library'?esc(sub.name):pages[page][0]
  return `<header><div class="heading"><h1>${title}</h1>${page==='home'?`<div class="date">${date}${state.cards.some(c=>c.demo)?'<button class="demo-note" data-action="demo">含演示数据</button>':''}</div>`:''}</div>
    <div class="top-actions"><button class="search-btn" data-action="search" aria-label="全局搜索">${icon('search',18)}<span>搜索知识点…</span><kbd>${/Mac|iPad|iPhone/.test(navigator.platform)?'⌘':'Ctrl'} K</kbd></button>
    <button type="button" data-action="import" class="secondary import-open" aria-label="批量导入">${icon('upload',17)}<span>导入</span></button>
    <button type="button" data-action="new" class="primary create" aria-label="新建卡片">${icon('plus',18)}<span>新建卡片</span></button></div></header>`
}
function home(){
  const {examName,examDate}=state.settings
  const days=examDate?daysBetween(today(),examDate):null
  const todo=due().length
  const streakDays=streak(state)
  const {done,total,percent}=progress(todo)
  return `
    <section class="hero">
      <div class="art" aria-hidden="true"></div>
      <div class="hero-content">
        <div class="eyebrow">${icon(todo?'layers':'check',21)}${todo?'今日待复习':total?'今日复习已完成':'今日暂无复习'}</div>
        <div class="amount ${(todo||done)>999?'huge':''}"><b>${todo||done}</b> 张 <span>${todo?`${icon('clock',16)}预计 ${Math.ceil(todo*.5)} 分钟`:total?'已完成':'从第一张卡片开始'}</span></div>
        <button class="primary start" data-action="${todo?'start':state.cards.length?'browse':'new'}">${todo?'开始复习':state.cards.length?'浏览知识库':'新建卡片'}${icon('arrow-right')}</button>
      </div>
    </section>
    <div class="metrics">
      <button class="panel metric" data-page="stats"><div>今日进度<strong class="${total>99?"long":""}">${done}<small> / ${total} 张</small></strong></div>
      <div class="ring"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28"/><circle cx="32" cy="32" r="28" pathLength="100" stroke-dasharray="${percent} 100"/></svg><b>${percent}%</b></div></button>
      <button class="panel metric" data-page="stats"><div>连续打卡<strong class="${streakDays>999?"long":""}">${streakDays}<small> 天</small></strong></div><img src="./flame.svg" alt=""></button>
      <button class="panel metric" data-action="exam" title="${esc(examName)} ${examDate}"><div><span class="exam-label">考试倒计时${icon('pencil',13)}</span>
        <strong class="${days>999?"long":""}">${days===null?'<em>设置日期</em>':days===0?'<em>今天考试</em>':days<0?'<em>考试已过</em>':days+'<small> 天</small>'}</strong></div><img src="./calendar.svg" alt=""></button>
    </div>
    ${collection()}`
}
function select(key,list,value,symbol){
  return `<label class="filter">${symbol?icon(symbol,16):''}<span>${esc(list.find(a=>a[0]===value)?.[1]||list[0][1])}</span>${icon('chevron-down',15)}<select data-filter="${key}" aria-label="${list[0][1]}">${options(list,value)}</select></label>`
}
const subjectOf = c=>state.subjects.find(s=>s.id===c.subjectId)
function listItems(cards,isHome=false){
  return cards.map(c=>{
    const s=subjectOf(c)
    const status=isHome ? c.grade===null?'新卡片':'待复习' : c.grade===null?'未学习':grades[c.grade]
    return `<button class="list-item" data-action="${isHome?'practice':'details'}" data-id="${c.id}">
      ${badge(s)}
      <div class="item-info"><div class="item-title"><span>${esc(c.title)}</span>${c.demo?'<small>演示</small>':''}</div>
      <div class="item-meta">${esc([s.name,c.category,...(isHome?[]:c.tags.map(t=>'#'+t))].filter(Boolean).join('  ·  '))}</div></div>
      <span class="status ${isHome?(c.grade===null?'fresh':'pending'):'grade'+c.grade}">${status}</span>${icon('chevron-right',18)}
    </button>`
  }).join('')
}
function filteredCards(){
  const base=page==='home'?due():page==='errors'?state.cards.filter(c=>c.grade!==null && c.grade<3):state.cards
  let list=base.filter(c=>(!subject||c.subjectId===subject)&&(!batch||c.origin?.batch===batch))
  const categories=[...new Set(list.map(c=>c.category).filter(Boolean))]
  if(!categories.includes(category)) category=''
  if(category) list=list.filter(c=>c.category===category)
  if(filter) list=list.filter(c=>filter==='due'?c.due<=today():String(c.grade)===filter)
  return {list,categories}
}
function collection(){
  const isHome=page==='home', wrong=page==='errors'
  const {list,categories}=filteredCards()
  const subjects=[['','全部科目'],...state.subjects.map(s=>[s.id,s.name])]
  const gradesList=[['','全部状态'],['due','到期复习'],...grades.map((g,i)=>[String(i),g]),['null','未学习']]
  const actions=page==='library' ? button('subjects','管理科目','settings2')+button('batches','导入记录','layers') : ''
  const pack=batch && state.cards.find(c=>c.origin?.batch===batch)?.origin
  return `
    ${!isHome?`<div class="toolbar">${actions}${wrong?'<span>自评为掌握后自动移出</span>':''}${list.length?button('practice-list','背诵所选范围','play','secondary tinted'):''}</div>`:''}
    ${pack?`<button class="pack-filter" data-action="clear-filter">${icon('file-text',17)}${esc(pack.name)}${icon('x',16)}</button>`:''}
    <div class="section-head">
      <h2>${isHome?'复习清单':wrong?'未掌握':'知识卡片'}<span class="count">${list.length}</span></h2>
      <div class="filters">
        ${!isHome && categories.length?select('category',[['','全部分类'],...categories.map(c=>[c,c])],category):''}
        ${!isHome?select('status',wrong?gradesList.slice(0,5):gradesList,filter):''}
        ${select('subject',subjects,subject,'list-filter')}
      </div>
    </div>
    ${list.length?`<section class="panel card-list">${listItems(list.slice(0,limit),isHome)}${list.length>limit?button('more','加载更多','chevron-down','more'):''}</section>`:
      `<div class="panel empty">${icon('book-open',32)}${subject||category||filter?'此范围内没有卡片':wrong?'还没有未掌握的卡片':isHome?'今天没有待复习的卡片':'创建一张知识卡片开始学习吧'}
      ${subject||category||filter?button('clear-filter','清除筛选'):button('new','新建卡片','plus')}</div>`}`
}
function render(){
  lastDay=today()
  if(subject && !state.subjects.some(s=>s.id===subject)) subject=''
  if(batch && !state.cards.some(c=>c.origin?.batch===batch)) batch=''
  syncTheme()
  sidebar()
  const body = page==='home'?home():page==='stats'?stats(ctx):page==='settings'?settings(ctx):collection()
  const demo=state.cards.some(c=>c.demo)
  $('main').innerHTML=`<div class="wrap">${header()}${body}
    ${demo && page!=='settings'?`<div class="notice">包含演示卡片与示例记录 <button data-action="demo">管理演示数据</button></div>`:''}</div>`
  if(page==='stats') bindStats(ctx)
}
function go(key,id='',batchId=''){
  close()
  page=key
  subject=id
  batch=batchId
  filter=category=''
  limit=60
  render()
  window.scrollTo(0,0)
}
function search(){
  const d=modal(`<div class="search-field">${icon('search',22)}<input type="search" autofocus aria-label="搜索知识库" placeholder="搜索方剂、药物、穴位或知识点">${tool('close','x','关闭')}</div><div class="matches"></div>`,'finder')
  d.setAttribute('aria-label','全局搜索')
  const input=d.querySelector('input')
  const results=d.querySelector('.matches')
  const index=state.cards.map(c=>[subjectOf(c).name,c.title,c.category,c.answer,...c.tags,...c.keywords,c.origin?.name,c.origin?.source].join(' ').toLocaleLowerCase())
  let max=40
  function update(){
    const tokens=input.value.trim().toLocaleLowerCase().split(/\s+/)
    const matches=state.cards.filter((_,i)=>tokens.every(t=>index[i].includes(t)))
    results.innerHTML=`<div class="matches-head">${tokens[0]?'匹配结果':'全部卡片'} · ${matches.length}</div>${matches.length?listItems(matches.slice(0,max)):'<div class="empty">没有找到相关卡片</div>'}${matches.length>max?'<button class="more">显示更多</button>':''}`
    const more=results.querySelector('.more')
    if(more) more.onclick=()=>{max+=40;update()}
  }
  input.oninput=()=>{max=40;results.scrollTop=0;update()}
  input.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')results.querySelector('.list-item')?.click()}
  update()
}
document.addEventListener('change',e=>{
  const el=e.target
  const key=el.dataset.filter
  if(!key) return
  if(key==='subject'){ subject=el.value;category='' }
  if(key==='status') filter=el.value
  if(key==='category') category=el.value
  limit=60
  render()
})
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-action],[data-subject],[data-page]')
  if(!target || saving) return
  const {action,id,page:key,subject:sid}=target.dataset
  const card=state.cards.find(c=>c.id===id)
  if(key) return go(key)
  if(sid) return go('library',sid)
  switch(action){
    case 'close':return close()
    case 'search':return search()
    case 'import':return openImport(ctx)
    case 'batches':return showBatches(ctx)
    case 'browse': return go('library')
    case 'start':return review(ctx,due())
    case 'practice':return review(ctx,[card])
    case 'practice-list':return review(ctx,filteredCards().list)
    case 'details':return details(ctx,card)
    case 'new':case 'edit':return openEditor(ctx,card)
    case 'add-subject':return subjectEditor(ctx)
    case 'subjects':return manageSubjects(ctx)
    case 'edit-subject':return subjectEditor(ctx,state.subjects.find(s=>s.id===id))
    case 'more':limit+=60;return render()
    case 'clear-filter':return go(page)
    default:return settingsAction(ctx,action)
  }
})
document.addEventListener('keydown',e=>{
  if(state && !e.isComposing && (e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='k'){
    e.preventDefault()
    if(!$('dialog')) search()
  }
})
function rollover(){ if(state && lastDay!==today() && !document.hidden) render() }
document.addEventListener('visibilitychange',rollover)
setInterval(rollover,30000)
media.addEventListener('change',()=>state && syncTheme())
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{})
load().then(data=>{state=data;render()}).catch(e=>{
  $('main').innerHTML=`<div class="empty">无法载入知忆。请使用普通浏览窗口并检查网站存储权限。<br>${esc(e.message)}<button class="secondary">重新载入</button></div>`
  $('main button').onclick=()=>location.reload()
  console.error(e)
})
