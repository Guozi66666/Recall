import { backup, restore, today } from './store.js'
import { icon, esc, head, button, modal, close, toast, confirmAction } from './ui.js'

const row=(action,symbol,label,hint='')=>`<button class="setting" data-action="${action}">${icon(symbol)}<div>${label}${hint?`<small>${esc(hint)}</small>`:''}</div>${icon('chevron-right',17)}</button>`
const demoExam = s=>s.examName==='期末考试（演示）'
const hasDemo=s=>s.cards.some(c=>c.demo)||demoExam(s.settings)
export function settings(ctx){
  const {theme,intervals,examName,examDate}=ctx.state.settings
  return `<div class="settings">
    <section><h2>学习偏好</h2><div class="panel">
      ${row('subjects','book-open','管理科目',ctx.state.subjects.length+' 门科目')}
      ${row('intervals','rotate-ccw','复习间隔',intervals.join('、')+' 天')}
      ${row('exam','calendar-days','考试倒计时',examDate?examName+' · '+examDate:'未设置')}
    </div></section>
    <section><h2>外观</h2><div class="panel themes">
      ${[['system','monitor','跟随系统'],['light','sun','浅色'],['dark','moon','深色']].map(([key,symbol,label])=>`<button data-action="${key}" aria-pressed="${theme===key}">${icon(symbol)}${label}</button>`).join('')}
    </div></section>
    <section><h2>数据与离线</h2><div class="panel">
      ${row('import','upload','批量导入','粘贴 AI 整理的卡片，或读取 TXT、MD、JSON 文件')}
      ${row('batches','layers','导入记录','按资料查看卡片或撤销整批导入')}
      ${row('data','database','数据管理','导出备份、恢复备份与 iCloud 云盘')}
      ${row('offline','wifi-off','安装与离线使用','检查此设备上的离线状态')}
      ${hasDemo(ctx.state)?row('demo','layers','管理演示数据','移除演示卡片、示例记录和示例考试'):''}
    </div></section>
    <p class="notice">知忆 · Recall　1.1　/　数据仅保存在此设备，演示内容仅供功能体验。</p>
  </div>`
}
function backupFile(state){
  const name='Recall-'+today()+'-'+Date.now()+'.json'
  return new File([backup(state)],name,{type:'application/json'})
}
function exportFile(state){
  const file=backupFile(state)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file)
  a.download=file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function dataPanel(ctx){
  const s=ctx.state
  const d=modal(`${head('数据管理')}<div class="pop-body">
    <div class="backup-info">${icon('database',26)}本机有 ${s.cards.length} 张卡片、${s.logs.length} 条学习记录</div>
    <p>备份包含科目、卡片、复习安排、学习记录和设置。文件未经加密，请妥善保管，不要放入代码仓库。</p>
    ${button('export','导出备份','download','primary')}
    <p>在 iPhone 或 iPad 上，可从下载列表打开备份，点“分享” → “存储到‘文件’” → “iCloud 云盘”。请定期备份，清除网站数据可能导致记录丢失。</p>
    <button id="pick" class="secondary">${icon('upload',18)}恢复备份</button>
    <input hidden type="file" accept=".json,application/json"><p>从本机或 iCloud 云盘选择知忆导出的 JSON 文件。校验成功后需再次确认。</p>
    <span role="alert" class="danger-text"></span></div>`,'narrow')
  if(navigator.share && navigator.canShare?.({files:[new File(['{}'],'Recall.json',{type:'application/json'})]})){
    const share=document.createElement('button')
    share.className='secondary'
    share.innerHTML=icon('share',18)+'存储到“文件”或分享备份'
    share.onclick=async()=>{
      try{await navigator.share({files:[backupFile(s)]})}
      catch(e){if(e.name!=='AbortError') toast('此设备不支持分享备份，请使用导出备份')}
    }
    d.querySelector('[data-action=export]').after(share)
  }
  const input=d.querySelector('input')
  d.querySelector('#pick').onclick=()=>input.click()
  input.onchange=async()=>{
    if(!input.files.length) return
    try{
      const next=restore(await input.files[0].text())
      if(!d.open) return
      confirmAction('确认恢复备份？',`备份中有 ${next.subjects.length} 门科目、${next.cards.length} 张卡片和 ${next.logs.length} 条学习记录。恢复将覆盖本机现有数据和设置，无法撤销。建议先导出现有备份。`,'覆盖并恢复',async()=>{
        if(await ctx.commit(st=>Object.assign(st,next,{revision:st.revision}))){
          ctx.go('home')
          toast('备份已完整恢复')
        }
      })
    }catch(e){
      d.querySelector('[role=alert]').textContent=e.message+'。本机数据未更改。'
      input.value=''
    }
  }
}
function editSettings(ctx,isExam){
  const s=ctx.state.settings
  const d=modal(`<form>${head(isExam?'考试倒计时':'复习间隔')}<div class="pop-body">
    ${isExam?`
      <label>考试名称<input name="examName" maxlength="60" placeholder="期末考试" value="${esc(demoExam(s)?'期末考试':s.examName)}"></label>
      <label>考试日期<input name="examDate" type="date" max="9999-12-31" required value="${s.examDate}"></label>
      ${demoExam(s)?'<p>当前为演示考试，保存后将替换为你的考试。</p>':''}
    `:`
      <p>依次设置六轮间隔天数。请输入递增的整数，范围为 1 到 3650 天。</p>
      <div class="intervals">${s.intervals.map((n,i)=>`<label>第 ${i+1} 轮<input required type="number" min="1" max="3650" inputmode="numeric" name="day" value="${n}"></label>`).join('')}</div>
      <p>熟悉或掌握按当前轮次安排，再前进一轮，到第六轮后保持。模糊退一轮再安排，忘记回到首轮。修改只影响之后的自评。</p>
    `}</div>
    <div class="pop-foot">${isExam?s.examDate?'<button type="button" class="delete danger-text">移除倒计时</button>':'':'<button type="reset" class="delete">恢复默认</button>'}
    ${button('close','取消')}<button class="primary" type="submit">保存</button></div></form>`,'narrow')
  const form=d.querySelector('form')
  const apply=async updates=>{
    if(await ctx.commit(data=>Object.assign(data.settings,updates))){
      close()
      toast('设置已保存')
    }
  }
  if(isExam && s.examDate) d.querySelector('.delete').onclick=()=>apply({examDate:'',examName:''})
  form.onreset=e=>{
    e.preventDefault()
    form.querySelectorAll('input').forEach((el,i)=>el.value=[1,2,4,8,16,31][i])
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const data=new FormData(form)
    if(isExam) return apply({examName:data.get('examName').trim().replace(/（演示）$/,'')||'考试',examDate:data.get('examDate')})
    const intervals=data.getAll('day').map(Number)
    if(intervals.some((v,i)=>v<=intervals[i-1])) return toast('请按从小到大的顺序输入六个不同的天数')
    apply({intervals})
  }
}
async function offline(){
  const d=modal(`${head('安装与离线使用')}<div class="pop-body">
    <b>正在检查离线文件…</b>
    <p>首次使用请联网，等离线文件就绪后再断网。</p>
    <strong>iPhone 和 iPad</strong><p>在 Safari 中打开正式部署网址，点“分享” → “添加到主屏幕”。若有“作为网页 App 打开”，将其开启。请从主屏幕打开一次并检查离线状态。</p>
    <strong>电脑</strong><p>在 Chrome 或 Edge 中点地址栏的安装图标，或选择菜单中的“安装”。不安装也能在同一浏览器中离线复习。</p>
    <p>网址、浏览器或主屏幕应用之间可能不共享数据。切换前导出备份，到新位置再恢复。</p></div>`,'narrow')
  let ready=false
  try{
    const registration=await navigator.serviceWorker.getRegistration()
    if(registration?.active){
      ready=await new Promise(resolve=>{
        const {port1,port2}=new MessageChannel()
        const timeout=setTimeout(()=>{port1.close();resolve(false)},6500)
        port1.onmessage=e=>{
          clearTimeout(timeout)
          port1.close()
          resolve(e.data===true)
        }
        registration.active.postMessage('check-cache',[port2])
      })
    }
  }catch{}
  d.querySelector('b').textContent=ready?'离线文件已就绪':'离线文件尚未就绪，请联网使用 HTTPS 打开并稍后重试'
}
export function settingsAction(ctx,action){
  switch(action){
    case 'system':case 'dark':case 'light':return ctx.commit(s=>s.settings.theme=action)
    case 'exam':case 'intervals':return editSettings(ctx,action==='exam')
    case 'data':return dataPanel(ctx)
    case 'export':return exportFile(ctx.state)
    case 'offline':return offline()
    case 'demo':return confirmAction('清除演示数据？','将删除所有演示卡片、这些卡片的学习记录和示例考试。个人卡片、自定义考试和科目会保留。此操作无法撤销。','清除演示数据',async()=>{
      if(await ctx.commit(s=>{
        const ids=new Set(s.cards.filter(c=>c.demo).map(c=>c.id))
        s.cards=s.cards.filter(c=>!c.demo)
        s.logs=s.logs.filter(l=>!ids.has(l.cardId))
        if(demoExam(s.settings)) Object.assign(s.settings,{examName:'',examDate:''})
      })){close();toast('已清除演示数据')}
    })
  }
}
