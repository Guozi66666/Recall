import { today, addDays, daysBetween, streak } from './store.js'

const grades = ['忘记', '模糊', '熟悉', '掌握', '未学习']
const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const weekday = day => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7
const monthDay = day => Number(day.slice(5, 7)) + '月' + Number(day.slice(8)) + '日'
const label = (value, unit) => `<strong>${value}<small>${unit}</small></strong>`

// Keep distinct cards separate from attempts so repeated practice is visible.
function summarize(logs) {
  const days = new Map()
  for (const { day, grade, cardId } of logs) {
    if (!days.has(day)) days.set(day, { total: 0, cards: new Set(), grades: [0, 0, 0, 0] })
    const record = days.get(day)
    record.total++
    record.grades[grade]++
    record.cards.add(cardId)
  }
  return days
}

function summary(ctx, days, now) {
  const { done, total, percent } = ctx.progress()
  const current = days.get(now)
  const metrics = [
    ['layers', '今日学习', current?.total ?? 0, '次', `${current?.cards.size ?? 0} 张卡片`],
    ['check', '复习完成率', total ? percent : '—', total ? '%' : '', total ? `${done} / ${total} 张` : '今日无任务'],
    ['flame', '连续学习', streak(ctx.state), '天', `累计 ${days.size} 天`]
  ]
  return `<section class="st-box st-summary" aria-label="学习概况">
    ${metrics.map(([icon, title, value, unit, detail]) => `<div>
      <span class="st-icon">${ctx.icon(icon, 22)}</span>
      <div><span>${title}</span>${label(value, unit)}<span class="st-detail">${detail}</span></div>
    </div>`).join('')}
  </section>`
}

function activity(days, now, range, selected) {
  const series = Array.from({ length: range }, (_, i) => {
    const day = addDays(now, i + 1 - range)
    return { day, count: days.get(day)?.total ?? 0 }
  })
  const peak = Math.max(...series.map(d => d.count))
  const step = Math.max(1, Math.ceil(peak / 3))
  const total = series.reduce((sum, d) => sum + d.count, 0)
  const active = selected && series.find(d => d.day === selected)
  const caption = active ? `${monthDay(active.day)} · ${active.count} 次自评`
    : total ? `近 ${range} 天共 ${total} 次自评` : '完成自评后，这里会显示每日学习量'
  return `<section class="st-box st-chart">
    <div class="st-row">
      <h2>每日学习量</h2>
      <div class="st-switch" role="group" aria-label="统计周期">
        ${[7, 30].map(n => `<button data-st-range="${n}" aria-pressed="${n === range}">${n} 天</button>`).join('')}
      </div>
    </div>
    <p aria-live="polite">${caption}</p>
    <div class="st-plot" data-period="${range}">
      <div class="st-scale" aria-hidden="true">${[3, 2, 1, 0].map(n => `<span>${n * step}</span>`).join('')}</div>
      <div class="st-series">
        ${series.map(({ day, count }, i) => {
          const description = `${monthDay(day)}，${count} 次自评`
          const showTick = range === 7 || [0, 7, 14, 21, 29].includes(i)
          const tick = day === now ? '今天' : Number(day.slice(5, 7)) + '/' + Number(day.slice(8))
          return `<button data-st-chart="${day}" aria-pressed="${day === selected}" aria-label="${description}" title="${description}">
            <span class="st-bar${count ? '' : ' st-zero'}" style="height:${count * 100 / (3 * step)}%">${range === 7 && count ? `<b>${count}</b>` : ''}</span>
            ${showTick ? `<span class="st-tick">${tick}</span>` : ''}
          </button>`
        }).join('')}
      </div>
    </div>
  </section>`
}

function legend(counts, unit) {
  return counts.map((count, grade) => `<div class="st-key" style="--swatch:var(--g${grade})">
    <span>${grades[grade]}</span><b>${count} ${unit}</b>
  </div>`).join('')
}

function mastery(cards) {
  const counts = [0, 0, 0, 0, 0]
  for (const card of cards) counts[card.grade ?? 4]++
  const percent = cards.length ? Math.round(counts[3] * 100 / cards.length) + '%' : '—'
  let angle = 0
  const levels = [3, 2, 1, 0, 4].filter(i => counts[i])
  const segments = levels.map(i => {
    const start = angle
    angle += (counts[i] * 360) / cards.length
    return `var(--g${i}) ${start}deg ${angle}deg`
  })
  const fill = segments.length > 1 ? `conic-gradient(${segments.join(',')})` : `var(--g${levels[0] ?? 4})`
  const demoCount = cards.filter(card => card.demo).length
  const kind = !demoCount ? '卡片' : demoCount === cards.length ? '演示卡' : `（含 ${demoCount} 张演示卡）`
  return `<section class="st-box st-mastery">
    <h2>知识掌握程度</h2>
    <p>${cards.length ? `共 ${cards.length} 张${kind}，按最近自评统计` : '新建卡片后，在这里查看掌握程度'}</p>
    <div class="st-breakdown">
      <div class="st-donut" style="background:${fill}"><div><strong>${percent}</strong>掌握率</div></div>
      <div class="st-keys">${legend(counts, '张')}</div>
    </div>
  </section>`
}

function calendar(ctx, days, now, selected) {
  const month = selected.slice(0, 7)
  const start = month + '-01'
  const next = addDays(start, 31).slice(0, 7) + '-01'
  const dates = Array.from({ length: daysBetween(start, next) }, (_, i) => addDays(start, i))
  const active = dates.filter(day => days.has(day))
  const total = active.reduce((n, day) => n + days.get(day).total, 0)
  const detail = days.get(selected)
  return `<section class="st-box st-calendar">
    <div class="st-row">
      <h2>学习日历</h2>
      <div class="st-month">
        <button data-st-move="today" ${selected === now ? 'disabled' : ''}>今天</button>
        <button data-st-move="prev" aria-label="上个月" ${month === '0001-01' ? 'disabled' : ''}>${ctx.icon('chevron-left', 17)}</button>
        <b aria-live="polite">${month.slice(0, 4)} 年 ${Number(month.slice(5))} 月</b>
        <button data-st-move="next" aria-label="下个月" ${next > now ? 'disabled' : ''}>${ctx.icon('chevron-right', 17)}</button>
      </div>
    </div>
    <p>本月学习 ${active.length} 天，共 ${total} 次自评</p>
    <div class="st-monthly">
      <div>
        <div class="st-grid">
          ${weekdays.map(d => `<span>${d}</span>`).join('')}
          ${dates.map((day, i) => {
            const count = days.get(day)?.total ?? 0
            const level = [1, 3, 6, 10].filter(n => count >= n).length
            const description = `${monthDay(day)}，${day > now ? '未到' : count + ' 次自评'}`
            return `<button data-st-day="${day}" data-level="${level}" aria-pressed="${selected === day}" aria-label="${description}" title="${description}"
              ${i === 0 ? `style="grid-column:${weekday(start) + 1}"` : ''}
              ${day === now ? 'aria-current="date"' : ''} ${day > now ? 'disabled' : ''}>${i + 1}</button>`
          }).join('')}
        </div>
        <div class="st-heat-key">少${[0, 1, 2, 3, 4].map(level => `<i data-level="${level}"></i>`).join('')}多</div>
      </div>
      <div class="st-selected" aria-live="polite">
        <b>${monthDay(selected)}　周${weekdays[weekday(selected)]}</b>
        <p>${detail ? `${detail.total} 次自评，涉及 ${detail.cards.size} 张卡片` : '当天没有学习记录'}</p>
        <div class="st-keys">${legend(detail?.grades ?? [0, 0, 0, 0], '次')}</div>
      </div>
    </div>
  </section>`
}

export function stats(ctx) {
  const days = summarize(ctx.state.logs)
  const now = today()
  return `<div class="st-root">
    ${summary(ctx, days, now)}
    <div class="st-panels">
      ${activity(days, now, 7, null)}
      ${mastery(ctx.state.cards)}
    </div>
    ${calendar(ctx, days, now, now)}
  </div>`
}

export function bindStats(ctx) {
  const root = document.querySelector('.st-root')
  let range = 7
  let selected = null
  let days
  root.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const now = today()
    const { stRange, stDay, stMove, stChart } = button.dataset
    if (stRange) {
      range = Number(stRange)
      selected = null
    } else if (stDay || stChart) {
      selected = stDay || stChart
    } else if (stMove) {
      const start = (selected || now).slice(0, 7) + '-01'
      selected = stMove === 'today' ? now : stMove === 'prev' ? addDays(start, -1) : addDays(start, 31).slice(0, 7) + '-01'
    } else return
    days ??= summarize(ctx.state.logs)
    root.querySelector('.st-chart').outerHTML = activity(days, now, range, selected)
    root.querySelector('.st-calendar').outerHTML = calendar(ctx, days, now, selected || now)
    const selector = stRange ? `[data-st-range="${range}"]` : stMove ? `[data-st-move="${stMove}"]:enabled` : stChart ? `[data-st-chart="${stChart}"]` : ''
    const target = (selector && root.querySelector(selector)) || root.querySelector('.st-grid [aria-pressed="true"]')
    target?.focus({ preventScroll: true })
  })
}
