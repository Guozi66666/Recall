import { rate, nextInterval } from './store.js'
import { grades } from './ui.js'

const modes = ['整卡背诵', '关键词挖空', '逐段背诵']

// Explicit keywords are literal text, even when they contain regular expression syntax.
// Fall back to tags, then spaced-out words or short phrases from the answer itself.
function inferWords({ answer, tags }) {
  const matches = tags.filter(t => t && answer.includes(t))
  if (matches.length) return matches

  const phrases = answer.split(/[\s，。！？；、：,.;:!?（）()【】]+/u).filter(Boolean)
  const words = []
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-CN', { granularity: 'word' }) : null
  for (const phrase of phrases) {
    if (phrase.length > 5 && segmenter) {
      for (const { segment, isWordLike } of segmenter.segment(phrase)) {
        if (isWordLike && segment.length >= 2 && !/^(包括|主要|可以|以及|具有|用于|其中|一般|常见|通常|的是|通过)$/.test(segment)) {
          words.push(segment)
        }
      }
    } else if (phrase.length > 1) words.push(phrase)
    if (words.length >= 60) break
  }

  if (!words.length) return [Array.from(phrases[0] || answer).slice(0, 4).join('')]
  return words.filter((_, i) => i % 3 === (words.length >= 3 ? 1 : 0)).slice(0, 20)
}

function cloze(card) {
  const specified = card.keywords.filter(w => w && card.answer.includes(w))
  const words = specified.length ? specified : inferWords(card)
  const escaped = [...new Set(words)].sort((a, b) => b.length - a.length)
    .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const parts = card.answer.split(new RegExp('(' + escaped.join('|') + ')', 'u'))
  return { parts, automatic: !specified.length }
}

function paragraphs(answer) {
  const lines = answer.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  if (lines.length > 1) return lines
  // Keep sentence punctuation attached to the text, including on older Safari.
  return answer.match(/[^。！？；!?;]+[。！？；!?;]*|[。！？；!?;]+/gu) || [answer]
}

export function review(ctx, cards) {
  const { esc, icon, badge, close, commit, toast } = ctx
  if (!cards.length) return toast('暂无可复习的卡片')
  const ids = cards.map(c => c.id)
  const counts = grades.map(() => 0)
  let state = ctx.state
  let index = 0
  let mode = 0
  let saving = false
  let earliest
  let answers = []

  const dialog = ctx.modal('<div class="rv-root"></div>', 'recall-review')
  const root = dialog.querySelector('.rv-root')
  dialog.setAttribute('aria-labelledby', 'rv-title')
  const find = selector => root.querySelector(selector)
  const currentCard = () => state.cards.find(c => c.id === ids[index])
  const focus = el => el.focus({ preventScroll: true })
  const exit = `<button class="icon-btn rv-exit" data-rv="exit" aria-label="退出复习">${icon('x')}</button>`

  function makeAnswer(card) {
    answers = []
    if (mode === 0) {
      answers.push(card.answer)
      return `<button class="rv-covered" data-rv="all" data-index="0">
        ${icon('book', 31)}<span>试着在心里回忆答案</span>
      </button>`
    }
    if (mode === 1) {
      const { parts, automatic } = cloze(card)
      const text = parts.map((part, i) => {
        if (i % 2 === 0) return esc(part)
        const n = answers.push(part)
        return `<button class="rv-gap" data-rv="one" data-index="${n - 1}"
          aria-label="揭晓第 ${n} 个空" style="--gap:${Math.min(7, Math.max(2, Array.from(part).length))}em">${n}</button>`
      }).join('')
      return `<div class="rv-hint">${automatic ? '自动挖空 · ' : ''}点按空白处逐个揭晓</div><div class="rv-copy rv-cloze">${text}</div>`
    }
    answers = paragraphs(card.answer)
    return answers.map((_, i) => `<button class="rv-paragraph" data-rv="one" data-index="${i}">
      <span>第 ${i + 1} 段</span><span>点击揭晓 ${icon('chevron-right', 15)}</span>
    </button>`).join('')
  }

  function showCard() {
    const card = currentCard()
    if (!card) {
      close()
      return toast('卡片已不存在，请重新开始复习')
    }
    const subject = state.subjects.find(s => s.id === card.subjectId)
    root.innerHTML = `
      <div class="rv-head">
        <div class="rv-line">
          <strong>卡片复习</strong><span class="rv-position">${index + 1} / ${ids.length}</span>${exit}
        </div>
        <div class="rv-track"><div style="width:${100 * (index + 1) / ids.length}%"></div></div>
        <div role="group" aria-label="背诵模式" class="rv-modes">
          ${modes.map((name, i) => `<button data-rv="mode" data-mode="${i}" aria-pressed="${i === mode}">${name}</button>`).join('')}
        </div>
      </div>
      <div class="rv-content" tabindex="0" role="region" aria-label="复习内容">
        <div class="rv-meta">
          ${badge(subject)}<span>${esc(subject.name)}${card.category ? ' · ' + esc(card.category) : ''}</span>
          ${card.demo ? '<span class="rv-demo">演示</span>' : ''}
        </div>
        <h2 id="rv-title" tabindex="-1">${esc(card.title)}</h2>
        <div class="rv-answer">${makeAnswer(card)}</div>
      </div>
      <div class="rv-footer"></div>`
    actions()
    focus(find('#rv-title'))
  }

  function actions() {
    const footer = find('.rv-footer')
    const hidden = find('[data-index]')
    if (hidden) {
      const step = mode === 2 && answers.length > 1
      footer.innerHTML = `<div class="rv-controls">
        ${step ? '<button class="secondary" data-rv="all">全部揭晓</button>' : ''}
        <button class="primary" data-rv="${step ? 'next' : 'all'}">
          ${icon('eye', 19)} ${step ? '揭晓下一段' : mode === 1 ? '全部揭晓' : '揭晓答案'}
          <kbd>空格</kbd>
        </button>
      </div>`
      return
    }
    footer.innerHTML = `
      <div class="rv-instruction">
        <strong>自我评估 <small>按 1 – 4 选择</small></strong>
        <button data-rv="reset">${icon('rotate', 15)} 重新背诵</button>
      </div>
      <div class="rv-ratings">
        ${grades.map((name, i) => `<button class="rv-grade rv-g${i}" data-rv="grade" data-grade="${i}">
          <strong>${name}</strong>
          <span>${nextInterval(state, currentCard(), i)} 天后复习</span>
        </button>`).join('')}
      </div>`
  }

  function reveal(node, all) {
    if (!node) return
    const index = Number(node.dataset.index)
    const part = document.createElement(mode === 1 ? 'mark' : 'div')
    part.className = mode === 1 ? 'rv-keyword' : 'rv-copy'
    part.textContent = answers[index]
    part.tabIndex = -1
    node.replaceWith(part)
    if (all) return part
    if (!find('[data-index]')) actions()
    showAnswer(part)
  }

  function showAnswer(part) {
    focus(part)
    const content = find('.rv-content')
    const position = part.getBoundingClientRect()
    const bounds = content.getBoundingClientRect()
    if (position.bottom > bounds.bottom || position.top < bounds.top) {
      content.scrollTop += position.top - bounds.top - 14
    }
  }

  function revealRemaining() {
    const hidden = [...root.querySelectorAll('[data-index]')]
    if (!hidden.length) return
    const [first] = hidden.map(node => reveal(node, true))
    actions()
    showAnswer(first)
  }

  async function grade(value) {
    if (saving || find('[data-index]') || !find('.rv-ratings')) return
    saving = true
    root.setAttribute('aria-busy', 'true')
    let updated
    let due
    try {
      const ok = await commit(data => {
        const card = data.cards.find(c => c.id === ids[index])
        rate(data, card, value)
        due = card.due
        updated = data
      })
      if (!ok || !dialog.open || !dialog.isConnected) return
      state = updated
      if (!earliest || due < earliest) earliest = due
      counts[value]++
      index++
      if (index === ids.length) finish()
      else showCard()
    } finally {
      saving = false
      root.removeAttribute('aria-busy')
    }
  }

  function finish() {
    const [year, month, day] = earliest.split('-').map(Number)
    root.innerHTML = `<div class="rv-summary">
      ${exit}
      <div class="rv-done">${icon('check', 36)}</div>
      <h2 id="rv-title" tabindex="-1">本轮复习完成</h2>
      <p>已保存 ${ids.length} 张卡片的复习记录</p>
      <div class="rv-ratings">${counts.map((n, i) => `<div class="rv-grade rv-g${i}">
        <strong>${n}</strong><span>${grades[i]}</span>
      </div>`).join('')}</div>
      <p>本轮卡片最早将在 ${year} 年 ${month} 月 ${day} 日复习</p>
      <button class="primary" data-rv="exit">完成 ${icon('check', 18)}</button>
    </div>`
    focus(find('#rv-title'))
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('[data-rv]')
    if (!button || saving) return
    switch (button.dataset.rv) {
      case 'exit': close(); break
      case 'mode':
        if (mode === Number(button.dataset.mode)) break
        mode = Number(button.dataset.mode)
        showCard()
        if (!event.detail) focus(find('[aria-pressed="true"]'))
        break
      case 'reset': showCard(); break
      case 'next': reveal(find('[data-index]')); break
      case 'one': reveal(button); break
      case 'all': revealRemaining(); break
      case 'grade': grade(Number(button.dataset.grade)); break
    }
  })
  root.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    if (event.key === ' ' && !event.target.closest('button') && find('[data-index]')) {
      event.preventDefault()
      if (event.repeat || saving) return
      if (mode === 2) reveal(find('[data-index]'))
      else revealRemaining()
    }
    if (/^[1-4]$/.test(event.key) && !event.repeat) grade(Number(event.key) - 1)
  })
  showCard()
}
