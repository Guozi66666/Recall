import { seed } from './seed.js'

const DAY = 86400000
const FIRST_DAY = Date.parse('0001-01-01T00:00:00Z')
const LAST_DAY = Date.parse('9999-12-31T00:00:00Z')
const SLOT = 'current'
const STORE = 'snapshots'
// GitHub Pages can host several projects on one origin. Keep their data separate.
const DATABASE = 'zhiyi-recall:' + new URL('.', import.meta.url).pathname

export function today(date = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  return [String(date.getFullYear()).padStart(4, '0'), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}

// Translate calendar labels to UTC only for arithmetic. A local day may last 23 or 25 hours.
function midnight(day) {
  if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && !day.startsWith('0000')) {
    const ms = Date.parse(day + 'T00:00:00Z')
    if (Number.isFinite(ms) && new Date(ms).toISOString().startsWith(day)) return ms
  }
  throw new Error('日期无效，请检查年月日')
}

export function addDays(day, count) {
  const ms = midnight(day) + DAY * count
  if (!Number.isSafeInteger(count) || ms < FIRST_DAY || ms > LAST_DAY) {
    throw new Error('复习日期超出范围')
  }
  return new Date(ms).toISOString().slice(0, 10)
}

export function daysBetween(from, to) {
  return (midnight(to) - midnight(from)) / DAY
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
}

export function streak(state, day = today()) {
  const studied = new Set(state.logs.map(log => log.day))
  let count = 0
  let cursor = studied.has(day) ? day : addDays(day, -1)
  while (studied.has(cursor)) {
    count++
    if (cursor === '0001-01-01') break
    cursor = addDays(cursor, -1)
  }
  return count
}

const isGrade = n => Number.isInteger(n) && n >= 0 && n <= 3
const isStage = n => Number.isInteger(n) && n >= 0 && n <= 5

// Stage is the interval index for the next successful recall. A fuzzy recall
// steps back before scheduling. Forgetting restarts at the shortest interval.
function schedule(state, card, grade) {
  if (!isGrade(grade) || !isStage(card.stage)) throw new Error('评分或复习轮次无效')
  const index = grade === 0 ? 0 : grade === 1 ? Math.max(0, card.stage - 1) : card.stage
  return {
    interval: state.settings.intervals[index],
    stage: grade < 2 ? index : Math.min(index + 1, 5)
  }
}

export function nextInterval(state, card, grade) {
  return schedule(state, card, grade).interval
}

export function rate(state, card, grade, day = today()) {
  const { interval, stage } = schedule(state, card, grade)
  const due = addDays(day, interval)
  Object.assign(card, { grade, stage, due })
  state.logs.push({ cardId: card.id, day, grade })
}

function check(ok, name) {
  if (!ok) throw new Error(name + '数据不完整或格式有误')
}

function fields(object, keys, label) {
  check(object && typeof object === 'object' && !Array.isArray(object)
    && Object.keys(object).length === keys.length
    && keys.every(k => Object.prototype.hasOwnProperty.call(object, k)), label)
}

const subjectFields = ['id', 'name', 'color', 'icon']
const cardFields = ['id', 'subjectId', 'title', 'answer', 'tags', 'category', 'keywords', 'demo', 'due', 'created', 'grade', 'stage']
const importedFields = [...cardFields, 'origin']
const logFields = ['cardId', 'day', 'grade']
const text = value => typeof value === 'string'
const filled = value => text(value) && value.trim().length > 0
const key = value => text(value) && /^[A-Za-z0-9-]+$/.test(value)
const list = values => Array.isArray(values) && values.every(filled)

function validate(state) {
  fields(state, ['revision', 'subjects', 'cards', 'logs', 'settings'], '学习')
  const { revision, settings, subjects, cards, logs } = state
  check(Number.isSafeInteger(revision) && revision >= 0, '版本')
  check([subjects, cards, logs].every(Array.isArray), '列表')
  fields(settings, ['theme', 'examName', 'examDate', 'intervals'], '设置')
  const { theme, examName, examDate, intervals } = settings
  check(['light', 'dark', 'system'].includes(theme) && text(examName), '设置')
  if (examDate !== '') midnight(examDate)
  check(Array.isArray(intervals) && intervals.length === 6 && intervals.every((days, i) =>
    Number.isInteger(days) && days > (intervals[i - 1] ?? 0) && days <= 3650), '复习间隔')

  const subjectIds = new Set()
  for (const subject of subjects) {
    fields(subject, subjectFields, '科目')
    check(key(subject.id) && !subjectIds.has(subject.id) && filled(subject.name) && key(subject.icon)
      && text(subject.color) && /^#[\da-f]{6}$/i.test(subject.color), '科目')
    subjectIds.add(subject.id)
  }

  // Many cards and past reviews share a day. Parse each unique date only once.
  const days = new Set()
  const cardIds = new Set()
  for (const card of cards) {
    const imported=card != null && Object.hasOwn(card,'origin')
    fields(card, imported ? importedFields : cardFields, '卡片')
    if(imported){
      fields(card.origin,['batch','name','source'],'资料来源')
      const {batch,name,source}=card.origin
      check(!card.demo && key(batch) && filled(name) && text(source),'资料来源')
    }
    check(key(card.id) && !cardIds.has(card.id) && subjectIds.has(card.subjectId)
      && filled(card.title) && filled(card.answer) && text(card.category)
      && list(card.tags) && list(card.keywords) && typeof card.demo === 'boolean'
      && (card.grade === null || isGrade(card.grade)) && isStage(card.stage), '卡片')
    days.add(card.due)
    days.add(card.created)
    cardIds.add(card.id)
  }
  for (const log of logs) {
    // A deleted card's past reviews still count toward daily activity.
    fields(log, logFields, '学习记录')
    check(key(log.cardId) && isGrade(log.grade), '学习记录')
    days.add(log.day)
  }
  for (const day of days) midnight(day)
  return state
}

// FNV-1a helps detect accidental edits or file corruption. It is not encryption.
function checksum(data) {
  const json = JSON.stringify(data)
  let hash = 2166136261
  for (let i = 0; i < json.length; i++) {
    hash = Math.imul(hash ^ json.charCodeAt(i), 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function backup(state) {
  validate(state)
  return JSON.stringify({
    format: 'zhiyi-recall',
    version: 1,
    exportedAt: new Date().toISOString(),
    checksum: checksum(state),
    data: state
  }, null, 2)
}

export function restore(text) {
  let file
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('无法读取文件，请选择知忆导出的 JSON 备份')
  }
  fields(file, ['format', 'version', 'exportedAt', 'checksum', 'data'], '备份')
  if (file.format !== 'zhiyi-recall' || file.version !== 1) {
    throw new Error('不支持此备份格式或版本，请检查文件或更新知忆')
  }
  const state = validate(file.data)
  if (file.checksum !== checksum(state)) throw new Error('备份校验失败，文件可能已损坏或被修改')
  return state
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('无法使用本地数据库，请允许网站存储数据'))
      return
    }
    const request = indexedDB.open(DATABASE, 1)
    let cancelled = false
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onblocked = () => {
      cancelled = true
      reject(new Error('请关闭其他知忆页面后重试'))
    }
    request.onerror = () => reject(new Error('无法打开本地数据库，请检查浏览器存储权限和可用空间'))
    request.onsuccess = () => {
      const db = request.result
      if (cancelled) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

// Read, compare the revision and write in one transaction. Concurrent tabs cannot
// overwrite a newer snapshot. Never acknowledge a write before oncomplete.
async function transact(incoming) {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const read = store.get(SLOT)
      let result
      let failure
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(failure || new Error(
        tx.error?.name === 'QuotaExceededError'
          ? '设备存储空间不足，请释放空间后重试'
          : '本地数据库读写失败，请检查可用空间或浏览器权限'
      ))
      read.onsuccess = () => {
        try {
          const current = read.result
          if (!incoming) {
            result = validate(current === undefined ? seed() : current)
            if (current === undefined) store.put(result, SLOT)
          } else {
            if (current?.revision !== incoming.revision) {
              const error = new Error('本地记录已变更，请刷新页面后重试')
              error.name = 'ConflictError'
              throw error
            }
            result = incoming.revision + 1
            store.put({ ...incoming, revision: result }, SLOT)
          }
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
    })
  } finally {
    db.close()
  }
}

export function load() {
  return transact()
}

export async function save(state) {
  validate(state)
  // Capture the exact edit before opening the asynchronous transaction.
  const snapshot = globalThis.structuredClone ? structuredClone(state) : JSON.parse(JSON.stringify(state))
  state.revision = await transact(snapshot)
}
