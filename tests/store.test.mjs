import test from 'node:test'
import assert from 'node:assert/strict'
import { today, addDays, daysBetween, uid, load, backup, restore, streak, nextInterval, rate } from '../app/store.js'
import { seed } from '../app/seed.js'

function fixture() {
  return {
    revision: 5,
    subjects: [{ id: 'subject-1', name: '测试', icon: 'book', color: '#8a88ff' }],
    cards: [{
      id: 'card-1', subjectId: 'subject-1', title: '🩺 测试',
      answer: '第一段\n第二段 <b>原样保留</b>', tags: ['内科', '标签'], category: '',
      keywords: ['第一段'], demo: false, due: '2025-12-31', created: '2025-12-31', grade: null, stage: 0
    }],
    logs: [],
    settings: {
      theme: 'dark', examDate: '2028-02-29', examName: '考试', intervals: [1, 2, 4, 8, 16, 31]
    }
  }
}

test('初始演示数据可以完整备份和恢复', () => {
  const state = seed()
  assert.ok(state.cards.length > 0)
  assert.deepEqual(restore(backup(state)), state)
})

test('本地日历跨年、月底、闰年与夏令时', () => {
  const zone = process.env.TZ
  try {
    process.env.TZ = 'Asia/Shanghai'
    assert.equal(today(new Date('2025-12-31T16:30:00Z')), '2026-01-01')
    process.env.TZ = 'America/New_York'
    assert.equal(today(new Date('2025-12-31T16:30:00Z')), '2025-12-31')
    assert.equal(addDays('2026-03-07', 2), '2026-03-09')
    assert.equal(daysBetween('2026-10-31', '2026-11-02'), 2)
    assert.equal(addDays('2028-02-28', 1), '2028-02-29')
    assert.equal(addDays('2028-03-01', -1), '2028-02-29')
    assert.equal(daysBetween('2025-01-01', '2024-12-31'), -1)
    assert.throws(() => addDays('2026-02-29', 1))
    assert.throws(() => daysBetween('2026-04-31', '2026-12-01'))
    assert.throws(() => addDays('2026-04-30', 0.5))
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})

test('熟悉或掌握均按 1/2/4/8/16/31 天推进，最后一轮重复', () => {
  const state = fixture()
  const [card] = state.cards
  const dates = ['2026-01-01', '2026-01-03', '2026-01-07', '2026-01-15', '2026-01-31', '2026-03-03', '2026-04-03']
  for (const [i, expected] of dates.entries()) {
    const grade = i % 2 ? 2 : 3
    const day = card.due
    const preview = nextInterval(state, card, grade)
    rate(state, card, grade, day)
    assert.equal(card.due, expected)
    assert.equal(preview, daysBetween(day, expected))
    assert.equal(card.stage, Math.min(i + 1, 5))
    assert.equal(card.grade, grade)
    assert.deepEqual(state.logs[i], { cardId: card.id, day, grade })
  }
})

test('自定义间隔、逾期复习、模糊退一轮、忘记重置及无效评分', () => {
  const state = fixture()
  const [card] = state.cards
  state.settings.intervals = [2, 3, 5, 10, 15, 30]
  card.stage = 4
  rate(state, card, 1, '2026-07-01')
  assert.equal(card.due, '2026-07-11')
  assert.equal(card.stage, 3)
  rate(state, card, 0, '2026-07-11')
  assert.equal(card.due, '2026-07-13')
  assert.equal(card.stage, 0)
  rate(state, card, 1, '2026-07-13')
  assert.equal(card.due, '2026-07-15')
  assert.equal(card.stage, 0)
  const before = backup(state)
  assert.throws(() => rate(state, card, 4))
  assert.throws(() => rate(state, card, 2, '2026-02-29'))
  assert.deepEqual(state, restore(before))
})

test('同日多次只计一次，今日尚未学习时保留截至昨日的连续天数', () => {
  const state = fixture()
  assert.equal(streak(state), 0)
  for (const day of ['2026-04-30', '2026-05-01', '2026-05-01', '2026-05-03']) {
    rate(state, state.cards[0], 2, day)
  }
  assert.equal(streak(state, '2026-05-01'), 2)
  assert.equal(streak(state, '2026-05-02'), 2)
  assert.equal(streak(state, '2026-05-03'), 1)
  assert.equal(streak(state, '2026-05-05'), 0)
})

test('完整还原自定义科目、卡片、日志和设置，保留已删除卡片的历史学习量', () => {
  const state = fixture()
  state.logs.push({ cardId: 'deleted', grade: 1, day: '2025-11-30' })
  rate(state, state.cards[0], 2, '2026-01-01')
  const saved = backup(state)
  const restored = restore('\uFEFF' + saved)
  assert.deepEqual(restored, state)
  restored.cards[0].answer = 'mutated'
  assert.notEqual(restored.cards[0].answer, state.cards[0].answer)
})

test('拒绝截断文件、异常版本、损坏的答案和不合法数据', () => {
  const valid = backup(fixture())
  const file = JSON.parse(valid)
  assert.throws(() => restore(valid.slice(0, -1)))
  assert.throws(() => restore(JSON.stringify({ ...file, version: 999 })))
  assert.throws(() => restore(valid.replace('第二段', '篡改')), /校验/)
  assert.throws(() => restore('{}'))
  for (const edit of [
    s => { delete s.cards[0].answer },
    s => { s.cards[0].subjectId = 'unknown' },
    s => s.cards.push(s.cards[0]),
    s => { s.cards[0].stage = -1 },
    s => { s.subjects[0].color = 'url(https://example.com)' },
    s => { s.settings.examDate = '2025-02-29' },
    s => { s.settings.intervals[1] = 1 },
    s => { s.settings.intervals = [1, 2, 4] },
    s => { s.logs.push({ day: '2026-01-01', grade: 4, cardId: 'card-1' }) }
  ]) {
    const data = fixture()
    edit(data)
    assert.throws(() => backup(data))
    assert.throws(() => restore(JSON.stringify({ ...file, data })))
  }
})

test('生成独立卡片标识，存储不可用时明确报错', async () => {
  assert.notEqual(uid(), uid())
  if (!globalThis.indexedDB) await assert.rejects(load(), /本地数据库/)
})
