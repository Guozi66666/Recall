import { uid, today } from './store.js'
import { badge, head, esc, icon, button, options, grades, modal, close, toast, confirmAction } from './ui.js'

function submitBar(label,extra=''){
  return `<div class="pop-foot">${extra}${button('close','取消')}<button class="primary" type="submit">${label}</button></div>`
}
function split(text){
  return [...new Set(text.split(/[,，、;；\n]/).map(x=>x.trim()).filter(Boolean))]
}
function bindForm(html,save,cls){
  const d=modal(`<form>${html}</form>`,cls)
  d.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    const data=Object.fromEntries([...new FormData(e.target)].map(([key,value])=>[key,value.trim()]))
    save(data)
  }
  return d
}
export function openEditor(ctx,c){
  const {subjects,cards}=ctx.state
  if(!subjects.length) return subjectEditor(ctx,null,true)
  const categories=[...new Set(cards.map(c=>c.category).filter(Boolean))]
  const duplicate=c?.demo
  const edit=c && !duplicate
  bindForm(`${head(edit?'编辑卡片':duplicate?'另存为个人卡片':'新建卡片')}
    <div class="pop-body">
      <label>标题<input name="title" required maxlength="300" placeholder="输入问题或知识点名称" value="${esc(c?.title)}" autofocus></label>
      <div class="pair">
        <label>科目<select name="subjectId">${options(subjects.map(s=>[s.id,s.name]),c?.subjectId||ctx.subject)}</select></label>
        <label>分类<input name="category" maxlength="60" list="categories" value="${esc(c?.category)}" placeholder="如 解表剂">
          <datalist id="categories">${categories.map(k=>`<option value="${esc(k)}"></option>`).join('')}</datalist></label>
      </div>
      <label>答案<textarea required name="answer" rows="6" placeholder="粘贴或输入正文，换行即可分段背诵">${esc(c?.answer)}</textarea></label>
      <label>挖空关键词<input name="keywords" value="${esc(c?.keywords.join('，'))}" placeholder="从答案中选词，用逗号分隔，留空自动提取"></label>
      <label>标签<input name="tags" value="${esc(c?.tags.join('，'))}" placeholder="多个标签用逗号分隔"></label>
    </div>${submitBar(edit?'保存修改':'保存卡片')}`,async data=>{
      if(!data.title||!data.answer) return toast('请填写标题和答案')
      data.keywords=split(data.keywords)
      const missing=data.keywords.find(k=>!data.answer.includes(k))
      if(missing) return toast('请核对关键词，答案中未找到「'+missing.slice(0,20)+'」')
      data.tags=split(data.tags)
      if(await ctx.commit(state=>{
        if(edit) Object.assign(state.cards.find(item=>item.id===c.id),data)
        else state.cards.unshift({...data,id:uid(),grade:null,stage:0,created:today(),due:today(),demo:false})
      })){
        close()
        toast(edit?'修改已保存':'已保存到知识库，加入今日复习')
      }
    },'editor')
}
export function details(ctx,c){
  const s=ctx.state.subjects.find(s=>s.id===c.subjectId)
  const d=modal(`${head('卡片详情')}
    <div class="pop-body detail">
      <div class="subject-caption">${badge(s)}${esc([s.name,c.category,c.demo?'演示':''].filter(Boolean).join(' · '))}</div>
      <h2>${esc(c.title)}</h2>
      <div class="answer">${esc(c.answer)}</div>
      ${c.origin?`<p class="source-note">${icon('file-text',16)} ${esc([c.origin.name,c.origin.source].filter(Boolean).join(' · '))}</p>`:''}
      ${c.tags.length?`<div class="tags">${c.tags.map(t=>`<span># ${esc(t)}</span>`).join('')}</div>`:''}
      <p>${grades[c.grade]||'未学习'}　·　${c.due<=today()?'今日待复习':'下次复习 '+c.due}</p>
    </div>
    <div class="pop-foot">
      <button class="icon-btn danger-text delete" aria-label="删除卡片" title="删除卡片">${icon('trash2')}</button>
      ${button('edit',c.demo?'另存为':'编辑','pencil','secondary',c.id)}
      ${button('practice','背诵','play','primary',c.id)}</div>`)
  d.querySelector('.delete').onclick=()=>confirmAction('删除卡片？',`将永久删除「${c.title}」${c.demo?'及其演示记录':'，保留历史学习统计'}。`,'删除',async()=>{
    if(await ctx.commit(state=>{
      state.cards=state.cards.filter(x=>x.id!==c.id)
      if(c.demo) state.logs=state.logs.filter(l=>l.cardId!==c.id)
    })){close(); toast('卡片已删除')}
  })
}
export function manageSubjects(ctx){
  modal(`${head('管理科目')}<div class="subject-list">
    ${ctx.state.subjects.map(s=>`<button class="list-item" data-action="edit-subject" data-id="${s.id}">${badge(s)}<span>${esc(s.name)}</span><small>${ctx.state.cards.filter(c=>c.subjectId===s.id).length} 张</small>${icon('chevron-right',18)}</button>`).join('')}
  </div><div class="pop-foot">${button('add-subject','添加科目','plus','primary')}</div>`,'narrow')
}
const colors=['#ee8850','#21ac88','#6eac45','#9a76e6','#ec6984','#538bef','#6761dc','#bf8646']
const symbols=['flame','flask-conical','leaf','activity','heart-pulse','pill','book','brain','microscope','stethoscope','dna','graduation-cap']
export function subjectEditor(ctx,s,resume=false){
  const count=s?ctx.state.cards.filter(c=>c.subjectId===s.id).length:0
  const choices=(key,items,selected,content)=>`<div class="choices ${key}">${items.map(i=>`<label><input type="radio" aria-label="${i}" name="${key}" value="${i}" ${i===selected?'checked':''}><span>${content(i)}</span></label>`).join('')}</div>`
  const d=bindForm(`${head(s?'编辑科目':'添加科目')}<div class="pop-body">
      <label>科目名称<input required maxlength="32" name="name" value="${esc(s?.name)}" placeholder="请输入名称" autofocus></label>
      颜色${choices('color',colors,s?.color||colors[6],color=>`<i style="background:${color}"></i>`)}
      图标${choices('icon',symbols,s?.icon||'book',symbol=>icon(symbol))}
      ${count?`<p>科目中有 ${count} 张卡片，移出或删除全部卡片后可删除科目。</p>`:''}
    </div>
    ${submitBar('保存',s&&!count?'<button class="danger-text delete" type="button">删除科目</button>':'')}`,async data=>{
      if(!data.name) return toast('请填写科目名称')
      if(ctx.state.subjects.some(item=>item.id!==s?.id && item.name===data.name)) return toast('此科目名称已存在')
      if(await ctx.commit(state=>{
        if(s) Object.assign(state.subjects.find(item=>item.id===s.id),data)
        else state.subjects.push({id:uid(),...data})
      })){
        if(resume) openEditor(ctx)
        else {close();toast('科目已保存')}
      }
    },'narrow')
  if(s&&!count) d.querySelector('.delete').onclick=()=>confirmAction('删除科目？','删除「'+s.name+'」后无法撤销。','删除',async()=>{
    if(await ctx.commit(state=>{state.subjects=state.subjects.filter(item=>item.id!==s.id)})) manageSubjects(ctx)
  })
}
