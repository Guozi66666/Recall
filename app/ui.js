import { icon } from './icons.js'
export { icon }
export const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
export const badge = subject => `<span class="badge" style="--tone:${subject.color}">${icon(subject.icon,23)}</span>`
export const button = (action,text,symbol,cls='secondary',id='') => `<button type="button" data-action="${action}" data-id="${id}" class="${cls}">${symbol?icon(symbol,18):''}${text}</button>`
export const tool = (action,symbol,label,id='') => `<button type="button" class="icon-btn" data-action="${action}" data-id="${id}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`
export const head = title => `<div class="pop-head"><h2 id="dialog-title">${title}</h2>${tool('close','x','关闭')}</div>`
export const grades = ['忘记','模糊','熟悉','掌握']
export const options = (list,value) => list.map(([id,title])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(title)}</option>`).join('')
export function close(){
  const d=document.querySelector('dialog')
  d?.close()
  d?.remove()
}
export function modal(html,cls=''){
  close()
  const d=document.createElement('dialog')
  d.className=cls
  d.innerHTML=html
  d.setAttribute('aria-labelledby','dialog-title')
  document.body.appendChild(d)
  let outside=false
  d.addEventListener('pointerdown',e=>outside=e.target===d)
  d.addEventListener('click',e=>{
    if(outside && e.target===d && !d.querySelector('form')) close()
  })
  d.addEventListener('close',()=>d.remove())
  d.showModal()
  return d
}
export function toast(message){
  document.querySelector('.toast')?.remove()
  const el=document.createElement('div')
  el.setAttribute('role','status')
  el.className='toast'
  el.textContent=message
  const target=document.querySelector('dialog[open]')||document.body
  target.appendChild(el)
  setTimeout(()=>el.remove(),3400)
}
export function confirmAction(title,message,label,run,danger=true){
  const d=modal(`${head(title)}<p class="pop-body">${esc(message)}</p>
    <div class="pop-foot">${button('close','取消')}<button id="confirm" class="primary ${danger?'danger':''}">${label}</button></div>`,'narrow')
  d.querySelector('#confirm').onclick=run
}
