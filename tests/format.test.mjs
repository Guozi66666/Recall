import test from 'node:test'
import assert from 'node:assert/strict'
import {importPrompt,parseDeck,warnings} from '../app/format.js'

const first = '问题：彩虹的第一种颜色？\n答案：红色'
const second = '问题：分两行背诵\n答案：\n甲：上半句\n乙：下半句'
const header = '科目：课堂练习\n资料：试卷 A'
const sample = header+'\n---\n'+first+'\n分类：颜色\n标签：选择，★★★，选择\n挖空：红色\n来源：第 1 页\n核对：\n---\n'+second

test('手机粘贴保留段落、星标、关键词、页码，不需要课表或额外设置',()=>{
  const actual=parseDeck('\uFEFF'+sample.replace(/\n/g,'\r\n'))
  assert.deepEqual(actual,{subject:'课堂练习',name:'试卷 A',cards:[
    {title:'彩虹的第一种颜色？',answer:'红色',category:'颜色',tags:['选择','★★★'],keywords:['红色'],source:'第 1 页',warning:''},
    {title:'分两行背诵',answer:'甲：上半句\n乙：下半句',category:'',tags:[],keywords:[],source:'',warning:''}
  ]})
})
test('中文、半角、列表符、加粗与标题别名；同一批重复卡留给预览处理',()=>{
  const deck=parseDeck('- **题目**: 三种颜色\n- **答案：**红、黄、蓝\n关键词:红,黄、蓝\n来源：笔记本\n'+first+'\n'+first)
  assert.equal(deck.cards.length,3)
  assert.deepEqual(deck.cards[0].keywords,['红','黄','蓝'])
  assert.equal(deck.cards[0].answer,'红、黄、蓝')
  assert.deepEqual(deck.cards[1],deck.cards[2])
})
test('可完整复制多个代码块，忽略代码块之外的说明',()=>{
  const deck=parseDeck('整理好了\n```text\n'+sample+'\n```\n再来一张\n~~~\n'+first+'\n~~~\n完成')
  assert.equal(deck.cards.length,3)
  assert.equal(deck.cards[2].answer,'红色')
})
test('核对栏保留，不在答案中的挖空词不生效且显示提示',()=>{
  const card = parseDeck(first+'\n核对：扫描页面缺行\n挖空：红色，绿色').cards[0]
  assert.deepEqual(card.keywords,['红色'])
  assert.match(card.warning,/扫描页面缺行/)
  assert.match(card.warning,/绿色/)
  assert.equal(card.answer,'红色')
  assert.equal(parseDeck(first+'\n核对：无').cards[0].warning,'')
})
test('本地提示只标记，不改动原文',()=>{
  const word='原文缺字□'
  assert.match(warnings('□ / 待核对'),/原文/)
  assert.equal(warnings('普通问句？'), '')
  const card = parseDeck('问题：测试\n答案：'+word).cards[0]
  assert.equal(card.answer,word)
  assert.match(card.warning,/原文/)
})
test('中英文 JSON 支持卡片数组、分段答案和数字页码，不导入标识、排期、状态或任意对象字段',()=>{
  const json = {subject:'示例',name:'练习册',cards:[
    {question:'问1',answer:['第 1 行','第 2 行'],page:4,grade:3,stage:5,id:'id',keywords:['第 1 行']},
    {问题:'问2',回答:'答2',分类:'章节',标签:['a','b'],核对:'字迹'}
  ]}
  const deck=parseDeck('```json\n'+JSON.stringify(json)+'\n```')
  assert.equal(deck.subject,'示例')
  assert.equal(deck.name,'练习册')
  assert.deepEqual(deck.cards[0],{title:'问1',answer:'第 1 行\n第 2 行',keywords:['第 1 行'],tags:[],category:'',source:'第 4 页',warning:''})
  assert.equal(deck.cards[1].warning,'字迹')
  assert.deepEqual(parseDeck(JSON.stringify(json.cards)).cards,deck.cards)
  assert.deepEqual(parseDeck(JSON.stringify({科目:'示例',资料:'练习册',卡片:json.cards})),deck)
  assert.deepEqual(parseDeck(JSON.stringify(json.cards[1])).cards,[deck.cards[1]])
})
test('残缺的卡片、代码块或 JSON 给出明确错误，不接受部分导入',()=>{
  assert.throws(()=>parseDeck(''),/没有找到/)
  assert.throws(()=>parseDeck('只有一段普通文本'),/问题/)
  assert.throws(()=>parseDeck(first+'\n---\n问题：尾题'),/第 2 张卡片缺少答案/)
  assert.throws(()=>parseDeck(first+'\n答案：第二个答案'),/重复/)
  assert.throws(()=>parseDeck('答案：没有题目'),/缺少问题/)
  assert.throws(()=>parseDeck('```text\n'+first),/完整/)
  assert.throws(()=>parseDeck('[{"question":"甲"}'),/JSON/)
  assert.throws(()=>parseDeck('{"cards":[{"title":"A","answer":{}}]}'),/答案/)
  assert.throws(()=>parseDeck('{"cards":[null]}'),/第 1 张/)
  assert.throws(()=>parseDeck('{"cards":[]}'),/没有找到/)
  assert.throws(()=>parseDeck(sample+'\n科目：另一科\n'+first),/分批/)
})
test('备份必须走恢复入口；外来文本仅作普通字符串',()=>{
  assert.throws(()=>parseDeck('{"format":"zhiyi-recall","data":{}}'),/备份/)
  assert.throws(()=>parseDeck('{"logs":[],"settings":{},"cards":[]}'),/备份/)
  const card=parseDeck('{"question":"<b>标题</b>","answer":"<img src=x onerror=alert(1)>","__proto__":{"polluted":true}}').cards[0]
  assert.equal(card.answer,'<img src=x onerror=alert(1)>')
  assert.equal(card.polluted,undefined)
})
test('三类复制提示词均有导入格式示例',()=>{
  assert.match(importPrompt('case'),/只制作反向病案/)
  assert.match(importPrompt('original'),/按原文逐字/)
  assert.match(importPrompt(),/对比卡/)
  for(const mode of ['mixed','original','case']) {
    const prompt=importPrompt(mode)
    const demo=prompt.slice(prompt.lastIndexOf('科目：'))
    assert.equal(parseDeck(demo).cards[0].keywords.length,4)
  }
})
