import { esc, icon, head, options, button, modal, toast, close, confirmAction } from './ui.js'
import { importPrompt, parseDeck } from './format.js'
import { analyze, appendBatch, batches, removeBatch } from './batches.js'
import { today } from './store.js'

const modes=[['mixed','综合制卡'],['case','反向病案'],['original','原文背诵']]
const split=text=>[...new Set(text.split(/[，,、;；\n]/).map(i=>i.trim()).filter(Boolean))]
const baseName=name=>name.replace(/\.[^.]*$/,'')
const sample=importPrompt().split('\n\n').at(-1).trim()
const maxChars=2000000

export function showBatches(ctx){
  const packs=batches(ctx.state)
  const d=modal(`${head('导入记录')}<div class="pop-body pack-list">
    ${packs.length?packs.map((pack,i)=>`<article>
      <button data-view="${i}">${icon('file-text',23)}<div><strong>${esc(pack.name)}</strong>
        <small>${pack.day} · ${pack.count} 张 · 已学习 ${pack.reviewed} 张</small></div>${icon('chevron-right',16)}</button>
      <button class="danger-text" data-undo="${i}">撤销</button></article>`).join(''):'<p>导入后可在这里查看或撤销整批卡片。</p>'}
    </div><div class="pop-foot">${button('import','批量导入','upload','primary')}</div>`)
  d.onclick=e=>{
    const target=e.target.closest('button')
    if(!target) return
    const {view,undo}=target.dataset
    if(view!=null) ctx.go('library','',packs[view].batch)
    if(undo!=null) undoBatch(ctx,packs[undo])
  }
}
function undoBatch(ctx,pack){
  confirmAction('撤销这次导入？',`将删除「${pack.name}」本批剩余的 ${pack.count} 张卡片，包括导入后对它们的修改。已发生的学习次数、科目和其他批次会保留。此操作无法撤回。`,'撤销导入',async()=>{
    if(await ctx.commit(state=>removeBatch(state,pack.batch))){
      close()
      toast('已撤销本批导入')
    }
  })
}
function success(ctx,batch){
  const pack=batches(ctx.state).find(b=>b.batch===batch)
  const d=modal(`${head('导入完成')}
    <div class="pop-body imp-done"><div>${icon('check',26)}</div>
    <h2>已添加 ${pack.count} 张卡片</h2>
    <p>${esc(pack.name)} · 已加入今日复习<br>之后可在「知识库 → 导入记录」查看或撤销。</p></div>
    <div class="pop-foot"><button class="delete danger-text" id="undo-import">撤销导入</button>
    <button class="primary" id="view-import">查看卡片 ${icon('arrow-right',16)}</button></div>`,'narrow')
  d.querySelector('#view-import').onclick=()=>ctx.go('library','',batch)
  d.querySelector('#undo-import').onclick=()=>undoBatch(ctx,pack)
}

export function openImport(ctx){
  const d=modal('<form class="imp"></form>','import-dialog')
  const root=d.firstElementChild
  const $=s=>root.querySelector(s)
  let style='mixed',text='',filename=''
  let deck,subjectId,subjectName,name,flags,chosen,view,position=0
  root.onsubmit=e=>e.preventDefault()

  function error(message){
    const node=$('.imp-error')
    node.textContent=message
    node.scrollIntoView({block:'nearest'})
  }
  function paint(title,content,actions){
    root.innerHTML=`${head(title)}<div class="pop-body imp-body">${content}
      <p class="imp-error" role="alert"></p></div><div class="pop-foot">${actions}</div>`
    d.scrollTop=0
    $('.pop-head h2').tabIndex=-1
    $('.pop-head h2').focus({preventScroll:true})
  }

  function start(){
    paint('批量导入',`
      <div class="imp-step">
        <div class="imp-line"><b>1　用 AI 整理资料</b>
          <select aria-label="制卡方式" id="imp-mode">${options(modes,style)}</select></div>
        <p>复制提示词，和脱敏后的讲义或照片一起发给 GPT 或其他 AI。把回复中的卡片整段复制回来。</p>
          <div class="imp-line"><button type="button" class="secondary" id="copy-prompt">${icon('file-text',17)}复制提示词</button>
            <button class="imp-link" type="button" id="toggle-prompt" aria-expanded="false">查看提示词</button></div>
          <textarea id="prompt-text" aria-label="制卡提示词" rows="7" hidden readonly>${esc(importPrompt(style))}</textarea>
      </div>
      <div class="imp-line"><b>2　粘贴制卡结果</b><button type="button" class="imp-link" id="demo-fill">试用示例</button></div>
       <textarea rows="6" id="deck-text" aria-label="粘贴制卡结果" placeholder="科目：…&#10;资料：…&#10;---&#10;问题：…&#10;答案：…">${esc(text)}</textarea>
       <div class="imp-line"><button type="button" id="read-text" class="imp-link">${icon('folder-open',17)} 从文件读取</button><small>TXT · MD · JSON</small></div>
       <input type="file" id="deck-file" hidden accept=".txt,.md,.json,text/plain,application/json,text/markdown">
      <small class="privacy">${icon('shield-check',16)}知忆只在本机处理资料。导入只追加卡片，原有进度不变。</small>`,
      `${button('batches','导入记录','','imp-link delete')}<button id="preview" type="button" class="primary">预览卡片 ${icon('arrow-right',17)}</button>`)
    $('#imp-mode').onchange=e=>{
      style=e.target.value
      $('#prompt-text').value=importPrompt(style)
    }
    const field=$('#deck-text'),prompt=$('#prompt-text')
    field.oninput=()=>{text=field.value;filename=''}
    $('#toggle-prompt').onclick=()=>togglePrompt(prompt.hidden)
    function togglePrompt(on){
      prompt.hidden=!on
      $('#toggle-prompt').textContent=on?'收起提示词':'查看提示词'
      $('#toggle-prompt').setAttribute('aria-expanded',on)
    }
    $('#copy-prompt').onclick=async()=>{
      try{
        await navigator.clipboard.writeText(prompt.value)
        toast('提示词已复制，请和资料一起发给 GPT 或其他 AI')
      }catch{
        togglePrompt(true)
        prompt.focus()
        prompt.select()
        prompt.setSelectionRange(0,prompt.value.length)
        let copied=false
        try{copied=document.execCommand('copy')}catch{}
        toast(copied?'提示词已复制':'请长按选中的提示词，选择“复制”')
      }
    }
    $('#demo-fill').onclick=()=>{
      if(field.value.trim()&&!confirm('用示例替换输入框中的文字？')) return
      text=field.value=sample
      filename=''
      $('.imp-error').textContent=''
    }
    $('#read-text').onclick=()=>$('#deck-file').click()
    $('#deck-file').onchange=async e=>{
      const picked=e.target.files[0]
      if(!picked) return
      e.target.value=''
      if(field.value.trim()&&!confirm('用文件内容替换输入框中的文字？')) return
      try{
        if(picked.size>maxChars*3) throw new Error('文件过大，请分批导入')
        const content=new TextDecoder('utf-8',{fatal:true}).decode(await picked.arrayBuffer())
        if(!field.isConnected) return
        text=field.value=content
        filename=baseName(picked.name)
        $('.imp-error').textContent=''
        toast('已读取文件，请预览卡片')
      }catch(e){error(e instanceof TypeError?'请导入 AI 整理的 UTF-8 文字文件，或直接粘贴卡片。':e.message)}
    }
    $('#preview').onclick=()=>{
      try{
        text=$('#deck-text').value
        if(text.length>maxChars) throw new Error('内容过长，请按章节分批导入')
        deck=parseDeck(text)
        if(deck.cards.length>1500) throw new Error('一次最多导入 1500 张，请将资料分批处理。')
        subjectId=deck.subject?ctx.state.subjects.find(s=>s.name===deck.subject)?.id||'':ctx.subject||ctx.state.subjects[0]?.id||''
        subjectName=deck.subject||''
        name=deck.name || filename || '复习资料 '+today()
        chosen=new Set()
        view='all'
        position=0
        classify(true)
        preview()
      }catch(e){
        error(e.message||'读取失败，请重新选择资料')
      }
    }
  }

  function classify(initial=false){
    flags=analyze(ctx.state,subjectId,deck.cards)
    flags.forEach(({duplicate,warning},i)=>{
      if(duplicate || warning && !deck.cards[i].checked) chosen.delete(i)
      else if(initial) chosen.add(i)
    })
  }
  function preview(){
    const {subjects}=ctx.state
    const choices=[...subjects.map(s=>[s.id,s.name]),['','＋ 新建科目']]
    const count=deck.cards.length
    const pending=flags.filter((f,i)=>f.warning&&!deck.cards[i].checked).length
    const dup=flags.filter(f=>f.duplicate).length
    const tabs=[['all','全部 '+count],['warnings','待核对 '+pending],['duplicates','重复 '+dup]]
    paint('预览卡片',`
      <div class="pair">
        <label>资料名称<input id="imp-name" value="${esc(name)}" placeholder="给这批卡片命名"></label>
        <label>导入科目<select id="imp-subject">${options(choices,subjectId)}</select></label>
      </div>
      ${!subjectId?`<label>新科目名称<input id="imp-new" value="${esc(subjectName)}" maxlength="32" placeholder="输入科目名称"></label>`:''}
      <div class="imp-line imp-choices">
        <div class="imp-pills">${tabs.map(([key,label])=>`<button type="button" data-list="${key}" aria-pressed="${view===key}">${label}</button>`).join('')}</div>
        <button class="imp-link" type="button" id="imp-toggle"></button>
      </div>
      <small>点卡片查看和编辑。${pending?'标黄的卡片需逐张核对。':''}${dup?'同科目中题目和答案相同的卡片会跳过。':''}请对照原文确认医学内容。</small>
      <div class="drafts"></div>`,
      `<button type="button" class="imp-link delete" id="imp-back">上一步</button>
      <button type="button" id="add-deck" class="primary"></button>`)
    $('#imp-name').oninput=e=>name=e.target.value
    if($('#imp-new')) $('#imp-new').oninput=e=>subjectName=e.target.value
    $('#imp-subject').onchange=e=>{
      subjectId=e.target.value
      position=0
      view='all'
      classify(true)
      preview()
    }
    $('#imp-back').onclick=()=>{
      if(deck.cards.some(c=>c.checked) && !confirm('返回将放弃刚才的卡片修改，保留输入的原始资料。')) return
      start()
    }
    const visible=deck.cards.map((_,i)=>i).filter(i=>view==='all'||(view==='warnings'?
      (flags[i].warning&&!deck.cards[i].checked):flags[i].duplicate))
    const eligible=visible.filter(i=>!flags[i].duplicate&&(!flags[i].warning||deck.cards[i].checked))
    const list=$('.drafts')
    let rendered=0
    function fill(n){
      list.querySelector('.more')?.remove()
      const subset=visible.slice(rendered,rendered+n)
      rendered+=subset.length
      list.insertAdjacentHTML('beforeend',subset.map(i=>{
        const c=deck.cards[i]
        const {duplicate,warning}=flags[i]
        const pending=warning&&!c.checked
        const meta=[c.category,c.source,...c.tags].filter(Boolean).join(' · ')
        return `<article class="imp-row ${duplicate?'dup':pending?'caution':''}">
          ${pending?`<button type="button" data-edit="${i}" aria-label="核对第 ${i+1} 张">${icon('circle-alert',20)}</button>`:
            `<label><input aria-label="选择第 ${i+1} 张" type="checkbox" data-pick="${i}" ${chosen.has(i)?'checked':''} ${duplicate?'disabled':''}></label>`}
          <button class="imp-outline" type="button" data-edit="${i}"><span>
            <strong>${esc(c.title)}</strong>
            <span>${esc(c.answer)}</span>
            ${meta?`<small>${esc(meta)}</small>`:''}
            ${duplicate||pending?`<em>${esc(duplicate||warning)}</em>`:''}
          </span>${icon('chevron-right',16)}</button></article>`
      }).join('')+(rendered<visible.length?'<button type="button" class="more">显示更多</button>':''))
      if(!visible.length) list.textContent=view==='warnings'?'没有待核对的卡片':'没有重复卡片'
    }
    fill(Math.max(40,position))
    const toggle=$('#imp-toggle')
    const add=$('#add-deck')
    function update(){
      toggle.hidden=!eligible.length
      toggle.textContent=eligible.every(i=>chosen.has(i))?'取消全选':'全选'
      add.disabled=!chosen.size
      add.textContent=chosen.size?'导入 '+chosen.size+' 张':'未选择卡片'
    }
    update()
    list.onchange=e=>{
      if(e.target.dataset.pick==null) return
      const i=Number(e.target.dataset.pick)
      if(e.target.checked) chosen.add(i)
      else chosen.delete(i)
      update()
    }
    list.onclick=e=>{
      const el=e.target.closest('button')
      if(el?.classList.contains('more')) return fill(40)
      if(el?.dataset.edit==null) return
      position=rendered
      edit(Number(el.dataset.edit),$('.imp-body').scrollTop)
    }
    toggle.onclick=()=>{
      const clear=eligible.every(i=>chosen.has(i))
      eligible.forEach(i=>clear?chosen.delete(i):chosen.add(i))
      list.querySelectorAll('[data-pick]').forEach(el=>el.checked=chosen.has(Number(el.dataset.pick)))
      update()
    }
    root.querySelectorAll('[data-list]').forEach(b=>b.onclick=()=>{
      view=b.dataset.list
      position=0
      preview()
    })
    add.onclick=async()=>{
      if(!name.trim()) return error('请给这批卡片起个名字')
      const selected=deck.cards.filter((_,i)=>chosen.has(i))
      if(!selected.length) return
      let id
      add.disabled=true
      root.inert=true
      const ok=await ctx.commit(s=>{id=appendBatch(s,subjectId,subjectName,name,selected)})
      root.inert=false
      add.disabled=false
      if(ok && d.open) success(ctx,id)
    }
  }

  function edit(i,scroll){
    const c=deck.cards[i]
    const {duplicate,warning}=flags[i]
    const field=(key,label,rows=0)=>`<label>${label}${rows?
      `<textarea rows="${rows}" name="${key}">${esc(c[key])}</textarea>`:
      `<input name="${key}" value="${esc(Array.isArray(c[key])?c[key].join('，'):c[key])}">`}</label>`
    paint(`核对第 ${i+1} 张`,`
      ${duplicate||warning?`<p class="imp-warning">${esc(duplicate||warning)}</p>`:''}
      ${field('title','问题',2)}${field('answer','答案',5)}
      <div class="pair">${field('category','分类')}${field('source','来源')}</div>
      ${field('tags','标签 · 逗号分隔')}${field('keywords','挖空词 · 需出现在答案中')}`,
      `<button type="button" class="secondary" id="imp-cancel">返回</button>
      <button type="button" id="imp-save" class="primary">核对并选中</button>`)
    function back(){
      preview()
      $('.imp-body').scrollTop=scroll
    }
    $('#imp-cancel').onclick=back
    $('#imp-save').onclick=()=>{
      const next=Object.fromEntries([...new FormData(root)].map(([k,v])=>[k,v.trim()]))
      if(!next.title||!next.answer) return error('请补全问题和答案')
      next.tags=split(next.tags)
      next.keywords=split(next.keywords)
      const missing=next.keywords.find(k=>!next.answer.includes(k))
      if(missing) return error('答案中没有找到挖空词「'+missing+'」')
      const cards=deck.cards.slice()
      cards[i]=next
      if(analyze(ctx.state,subjectId,cards)[i].duplicate) return error('这张卡片重复，无需再次添加')
      Object.assign(c,next,{checked:true,warning:''})
      chosen.add(i)
      classify()
      back()
    }
  }
  start()
}
