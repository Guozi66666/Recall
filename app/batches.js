import { uid, today } from './store.js'

// Punctuation and case matter in drug names. Ignore layout spaces and line endings.
const comparable = value => value.trim().normalize('NFC').replace(/\s+/gu,' ')
const signature = c => JSON.stringify([comparable(c.title),comparable(c.answer)])

export function analyze(state, subjectId, cards) {
  const existing = state.cards.filter(c=>c.subjectId===subjectId)
  const known = new Set(existing.map(signature))
  const titles = new Set(existing.map(c=>comparable(c.title)))
  const seen = new Set()
  return cards.map(c=>{
    const key=signature(c)
    const title=comparable(c.title)
    const duplicate=known.has(key)?'知识库已有':seen.has(key)?'本批重复':''
    const warning=duplicate?'':[titles.has(title)?'同题不同答案，请确认是否另存':'',c.warning].filter(Boolean).join('。')
    seen.add(key)
    titles.add(title)
    return {duplicate,warning}
  })
}

export function appendBatch(state, subjectId, subjectName, name, cards) {
  if(!cards.length) throw new Error('请至少选一张卡片')
  let subject = state.subjects.find(s=>s.id===subjectId)
  if(!subjectId){
    const label=subjectName.trim()
    if(!label || label.length>32) throw new Error('请填写新科目名称，最多 32 个字符')
    if(state.subjects.some(s=>s.name===label)) throw new Error('科目已存在，请直接选择它')
    subject={id:uid(),name:label,color:'#6761dc',icon:'book'}
    state.subjects.push(subject)
  }
  if(!subject || !name.trim()) throw new Error('请选择科目并填写资料名称')
  if(analyze(state,subject.id,cards).some(r=>r.duplicate)) throw new Error('存在重复卡片，请重新预览')
  const batch=uid()
  const day=today()
  const added=cards.map(c=>({
    id:uid(),subjectId:subject.id,title:c.title.trim(),answer:c.answer.trim(),
    category:c.category||'',tags:c.tags.slice(),keywords:c.keywords.filter(w=>c.answer.includes(w)),
    origin:{batch,name:name.trim(),source:c.source||''},
    created:day,due:day,grade:null,stage:0,demo:false
  }))
  state.cards=added.concat(state.cards)
  return batch
}

export function batches(state){
  const all=new Map()
  for(const c of state.cards){
    if(!c.origin) continue
    const {batch,name}=c.origin
    if(!all.has(batch)) all.set(batch,{batch,name,day:c.created,count:0,reviewed:0})
    const item=all.get(batch)
    item.count++
    if(c.grade!==null) item.reviewed++
  }
  return Array.from(all.values())
}

export function removeBatch(state,batch){
  if(!batch) throw new Error('请指定导入记录')
  // As with manual deletion, past review events still count towards daily activity.
  state.cards=state.cards.filter(c=>c.origin?.batch!==batch)
}
