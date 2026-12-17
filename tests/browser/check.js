// Intentionally independent of the sitemap and Worker route table.
'use strict'
const sections = ['', 'legal-guides/', 'practice-areas/', 'privacy/',
  'guide-contract-disputes', 'guide-criminal-complaint', 'guide-divorce', 'guide-police',
  'guide-rent', 'guide-victim', 'guide-visa-overstay', 'guide-workplace']
const homes = {en:'/', ko:'/ko/', ja:'/ja/'}
const pages = [...sections.flatMap(path => Object.values(homes).map(home => home + path)), '/recovery/']
const heights = {320:640, 390:844, 768:1024, 1366:850, 1440:900}
const homeEdges = [740,741,880,881,1040,1041]
const frame = document.querySelector('iframe')
const result = document.getElementById('result')
const buttons = [...document.querySelectorAll('button')]
const doc = () => frame.contentDocument
const query = selector => doc().querySelector(selector)
const field = id => doc().getElementById(id)
const overflow = () => doc().documentElement.scrollWidth - doc().documentElement.clientWidth
const visible = element => !!element?.getBoundingClientRect().width &&
  element.getBoundingClientRect().height > 0 && getComputedStyle(element).visibility === 'visible'
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve))

function ensure(condition, message) {
  if (!condition) throw new Error(message)
}
async function until(predicate, label) {
  const start = performance.now()
  while (!predicate()) {
    ensure(performance.now() - start < 10000, label + ' 시간 초과')
    await nextFrame()
  }
}
async function json(path, options) {
  const response = await fetch(path, {cache:'no-store', signal:AbortSignal.timeout(12000), ...options})
  ensure(response.ok, path + ' ' + response.status)
  return response.json()
}
function fit() {
  const stage = frame.parentElement
  const scale = Math.min(1, stage.clientWidth / frame.width, stage.clientHeight / frame.height)
  frame.style.transform = 'scale(' + scale + ')'
  if (doc()?.body) document.getElementById('size').textContent =
    frame.width + ' × ' + frame.height + ' px · 가로 넘침 ' + overflow() + ' px'
}
function resize(width) {
  frame.width = width
  frame.height = heights[width] ?? 850
  for (const button of buttons.filter(b => b.dataset.width))
    button.setAttribute('aria-pressed', String(Number(button.dataset.width) === width))
  fit()
}
async function openPage(path, expected = path, clickLanguage) {
  let timer
  const loaded = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('페이지 로딩 시간 초과')), 20000)
    frame.onload = resolve
  })
  try {
    if (clickLanguage) await activate(query('.lang-toggle a[lang="' + clickLanguage + '"]'))
    else frame.src = path === '/' ? '/?home' : path
    await loaded
  } finally {
    clearTimeout(timer)
    frame.onload = null
  }
  ensure(doc()?.location.pathname === expected.split('?')[0], '페이지 경로 불일치 · ' + expected)
  await doc().fonts.ready
  fit()
}
function checkPage(path, width) {
  const lang = path === '/recovery/' || path.startsWith('/ko/') ? 'ko' : path.startsWith('/ja/') ? 'ja' : 'en'
  ensure(frame.contentWindow.innerWidth === width && doc().documentElement.lang === lang,
    '표시 너비 또는 언어 오류')
  ensure(doc().title && visible(query('h1')) && query('h1').textContent.trim() &&
    query('link[rel="stylesheet"]')?.sheet && [...doc().images].every(img => img.naturalWidth),
    '제목·스타일·이미지 확인 필요')
  const problems = []
  if (overflow() > 0) problems.push('가로 넘침 ' + overflow() + 'px')
  if (path === '/recovery/') {
    ensure(visible(field('start')) && visible(query('[data-book]')), '자가진단·신청 버튼')
  } else {
    ensure(query('link[rel="canonical"]')?.href === 'https://klawoffice.kr' + path, '대표 주소')
    for (const [target, home] of Object.entries(homes)) {
      if (target === lang) continue
      const url = home + path.slice(homes[lang].length)
      const href = url === '/' ? '/?lang=en' : url
      const a = query('nav a[lang="' + target + '"][href="' + href + '"]')
      ensure(visible(a), target + ' 언어 전환 링크')
      const r = a.getBoundingClientRect()
      ensure(r.left >= 0 && r.right <= width &&
        a.contains(doc().elementFromPoint(r.left + r.width/2, r.top + r.height/2)),
        target + ' 언어 전환 링크 가림')
    }
    ensure(visible(query('a[href^="mailto:kim@klawoffice.kr"]')), '이메일 문의')
  }
  if (/\/guide-/.test(path)) {
    const loaded = frame.contentWindow.performance.getEntriesByType('resource')
    if (loaded.some(r => new URL(r.name).pathname === '/assets/hero-sub.png'))
      problems.push('공유용 대형 이미지를 본문에서 불러옴')
    const brand = query('.brand strong'), back = query('.back-link')
    ensure(visible(brand) && visible(back), '가이드 브랜드·돌아가기 링크')
    const range = doc().createRange()
    range.selectNodeContents(brand)
    const b = back.getBoundingClientRect()
    for (const a of range.getClientRects()) {
      const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      if (Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) && overlap >= 0.5)
        problems.push('브랜드와 돌아가기 겹침 ' + overlap.toFixed(1) + 'px')
    }
  }
  if (Object.values(homes).includes(path)) {
    const practice = 'a[href="' + path + 'practice-areas/"]'
    for (const selector of ['.primary-nav ', '#civil-mediation ']) {
      const a = query(selector + practice), rect = a?.getBoundingClientRect()
      if (!visible(a) || rect.left < 0 || rect.right > width)
        problems.push(selector + '업무 분야 링크')
    }
    const names = ['police', 'rent', 'workplace']
    if (lang === 'ko') names.push('contract-disputes')
    const issues = names.map(name => query('.issue-link[href="' + path + 'guide-' + name + '"]'))
    if (!issues.every(visible)) problems.push('문제별 안내 경로')
    else if (width === 390 && Math.min(...issues.map(a => a.getBoundingClientRect().top)) >= 844)
      problems.push('첫 화면에 문제별 안내 없음')
  }
  ensure(!problems.length, problems.join(', '))
}

// A generated click is allowed only if the control is actually exposed at its centre.
async function activate(element) {
  ensure(element && !element.disabled, '버튼 없음 또는 비활성')
  element.focus({preventScroll:true})
  element.scrollIntoView({behavior:'instant', block:'center'})
  const r = element.getBoundingClientRect()
  ensure(visible(element) && element.contains(doc().elementFromPoint(r.left+r.width/2, r.top+r.height/2)),
    '조작 대상 가림 ' + element.id)
  element.click()
}
const click = id => activate(field(id))
const title = () => field('title')?.textContent ?? ''
const error = () => field('err')?.textContent ?? ''
const book = () => activate(query('button[data-book]'))
async function closeDialog() {
  await click('close')
  await until(() => !field('title'), '대화상자 닫기')
}

// AC-07. Keep every copy in this frame's memory. Rejection must leave
// selectable content and a working button, without opening a mail client.
async function japaneseInquiry(path) {
  const win = frame.contentWindow
  const nav = win.navigator
  const previous = Object.getOwnPropertyDescriptor(nav, 'clipboard')
  const draft = query('details.mail-draft')
  const wasOpen = draft?.open
  const inside = el => visible(el) && el.getBoundingClientRect().left >= 0 &&
    el.getBoundingClientRect().right <= win.innerWidth
  async function checkCopy(selector, expected) {
    const button = query('button.' + selector)
    ensure(inside(button) && button.tabIndex >= 0, selector + ' 버튼 접근')
    const status = button.parentElement.querySelector('[role="status"]')
    ensure(status, selector + ' 결과 영역')
    for (const denied of [true, false]) {
      const writes = []
      const clipboard = {async writeText(value) {
        writes.push(value)
        if (denied) throw new win.DOMException('Test only', 'NotAllowedError')
      }}
      Object.defineProperty(nav, 'clipboard', {configurable:true, value:clipboard})
      await activate(button)
      ensure(writes.length === 1 && writes[0] === expected, selector + ' 복사 대상')
      const marker = denied ? '選択' : 'コピーしました'
      await until(() => status.textContent.includes(marker), selector + ' ' + marker)
      ensure(visible(status) && inside(button) && !button.disabled && overflow() <= 0, selector + ' 결과 및 재시도')
      if (denied) ensure(win.getSelection().toString().trim() === expected, selector + ' 수동 복사 선택')
    }
  }
  try {
    const text = doc().body.innerText
    ensure(text.includes('メールでのお問い合わせは日本語でも承ります。') &&
      text.includes('ご相談は韓国語または英語で承ります。'), '문의 및 상담 언어 안내')
    await checkCopy('copy-address', 'kim@klawoffice.kr')
    if (path.startsWith('/ja/guide-')) {
      const summary = query('details.mail-draft > summary')
      ensure(inside(summary) && summary.tabIndex >= 0, '예시 열기 접근')
      if (!draft.open) await activate(summary)
      ensure(draft.open && overflow() <= 0, '예시를 펼쳤을 때의 표시')
    }
    if (draft || path === '/ja/') {
      const example = query('p.mail-example')
      ensure(inside(example) && example.innerText.trim(), '일본어 예시 표시')
      await checkCopy('copy-example', example.textContent.trim())
    }
  } finally {
    if (previous) Object.defineProperty(nav, 'clipboard', previous)
    else delete nav.clipboard
    win.getSelection().removeAllRanges()
    if (draft) draft.open = wasOpen
    win.scrollTo({top:0, left:0, behavior:'instant'})
  }
}

// Exercise each visible language link rather than manufacturing a preference.
// Returning via /?auto must replay the choice, even when it matches the browser.
async function languageFlow(counts) {
  const preference = () => document.cookie.match(/(?:^|;\s*)klaw_lang=([^;]*)/)?.[1]
  const scope = '; Path=/; SameSite=Lax; Secure'
  const original = preference()
  const expires = (await window.cookieStore?.get('klaw_lang'))?.expires
  const clear = () => { document.cookie = 'klaw_lang=; Max-Age=0' + scope }
  const steps = [
    // Action, expected URL, saved setting after navigation. Null action clicks the target language.
    ['/ko/guide-rent', '/ko/guide-rent', undefined],
    [null, '/ja/guide-rent', 'ja'],
    ['/?auto', '/ja/?auto', 'ja'],
    [null, '/?lang=en', 'en'],
    ['/?auto', '/?auto', 'en'],
    [null, '/ko/', 'ko'],
    ['/?auto', '/ko/?auto', 'ko'],
    ['/guide-rent', '/guide-rent', 'ko'],
    ['/?lang=en', '/?lang=en', 'ko'],
    ['/?home', '/?home', 'ko'],
  ]
  try {
    clear()
    for (const [action, expected, saved] of steps) {
      await openPage(action, expected, action === null ? saved : undefined)
      const {pathname, search} = doc().location
      ensure(pathname + search === expected, '언어 경로와 쿼리 · ' + expected)
      ensure(preference() === saved, '언어 선택 저장 · ' + expected)
      checkPage(pathname, frame.contentWindow.innerWidth)
      counts.languages++
    }
  } finally {
    if (original === undefined) clear()
    else document.cookie = 'klaw_lang=' + original + scope +
      (expires ? '; Expires=' + new Date(expires).toUTCString() : '')
    ensure(preference() === original, '기존 언어 설정 복구')
  }
}

async function diagnostics(record) {
  await openPage('/recovery/')
  for (const [answers, expected, urgent] of [
    [[3,0,1,1,0,1], '개인회생을 우선 검토', false],
    [[6,3,2,1,0,0], '개인파산·면책을 우선 검토', true]
  ]) {
    await click('start')
    for (const index of answers) await activate(field('options').querySelectorAll('button')[index])
    const uploads = frame.contentWindow.performance.getEntriesByType('resource')
      .filter(r => ['fetch','xmlhttprequest','beacon'].includes(r.initiatorType))
    record(title().startsWith(expected) && !!query('.urgent') === urgent && !uploads.length &&
      !doc().location.search, expected + ' · 긴급 표시와 진단 비전송')
    await closeDialog()
  }
  await click('portal')
  for (let i=0; i<3; i++) await click('advance')
  const warning = error()
  await click('confirmMock')
  await click('advance')
  await click('advance')
  record(warning.includes('확인란') && title().includes('제출했습니다') &&
    doc().body.innerText.includes('가상 사건 체험'), 'My CASE 예시 확인 누락 및 완료')
  await closeDialog()
}

const storageKey = 'klaw.callback.v4'
async function intake(mode, record) {
  sessionStorage.removeItem(storageKey)
  const serverMode = ['lost', 'close'].includes(mode) ? 'normal' : mode
  await openPage('/fixture/?mode=' + serverMode)
  // Intercept the already accepted response locally. A socket reset could trigger proxy retries.
  let accepted = false, release
  const gate = new Promise(resolve => { release = resolve })
  if (mode === 'lost' || mode === 'close') {
    const win = frame.contentWindow, local = win.fetch.bind(win)
    win.fetch = async (path, options) => {
      ensure(path === '/api/recovery-contact', '예상하지 못한 통신')
      const response = await local(path, options)
      if (options?.method === 'POST' && response.ok) {
        accepted = true
        if (mode === 'lost') throw new TypeError('Simulated response loss')
        await gate
      }
      return response
    }
  }
  await book()
  await until(() => field('request') && !field('request').disabled, '모의 인증')
  field('phone').value = '01000000001'
  if (mode === 'normal') {
    await click('request')
    const missing = error().includes('수집')
    await click('consent')
    await click('request')
    record(missing && error().includes('국외') && (await json('/counts')).posts === 0,
      '두 가지 동의 누락 시 요청 차단')
  } else await click('consent')
  await click('overseas')
  const submit = field('request')
  await activate(submit)
  if (mode === 'delayed') {
    ensure(submit.disabled, '전송 중 버튼 잠금')
    submit.click()
  }
  if (mode === 'close') {
    await until(() => accepted, '서버 수락')
    try {
      ensure(submit.disabled && field('phone').disabled, '전송 중 입력 잠금')
      await closeDialog()
      await book()
      await until(() => title().includes('보내고 있습니다'), '처리 중 복귀')
      ensure(!field('request'), '처리 중 재신청 노출')
    } finally { release() }
  }

  const refused = mode === 'refused', uncertain = mode === 'lost' || mode === 'timeout'
  const expected = uncertain ? '확인하지 못했습니다' : '보냈습니다'
  await until(() => title().includes('보냈습니다') || title().includes('확인하지 못했습니다') ||
    error().includes('전송하지 못했습니다'), '상담 신청 결과')
  let correct = refused ? error().includes('전송하지 못했습니다') && !title().includes('보냈습니다')
    : title().includes(expected) && !field('request')
  if (mode === 'lost') correct &&= accepted
  if (mode === 'close' || uncertain) {
    await closeDialog()
    await book()
    correct &&= title().includes(expected) && !field('request')
    await openPage('/fixture/?mode=resume')
    await book()
    correct &&= title().includes(expected) && !field('request')
  }
  const counts = await json('/counts')
  const fields = 'consent,day,overseas,period,phone,requestId,token'
  const stored = sessionStorage.getItem(storageKey) ?? ''
  record(correct && counts.posts === 1 && counts.tries === 1 && counts.queued === (refused ? 0 : 1) &&
    counts.fields.join() === fields && !/01000000001|fake-|[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(stored),
    mode + ' · 요청 ' + counts.posts + '건 · 발송 대기 ' + counts.queued + '건')
}

async function run() {
  const errors = [], counts = {screens:0, edges:0, flows:0, languages:0}
  const progress = label => { result.textContent = label }
  const summary = () => '화면 ' + counts.screens + '건 · 홈 경계 ' + counts.edges +
    '건 · 언어 선택 ' + counts.languages + '건 · 진단·신청 ' + counts.flows + '건 · 실패 ' + errors.length + '건'
  result.dataset.state = 'running'
  for (const b of buttons) b.disabled = true
  frame.style.pointerEvents = 'none'
  try {
    progress('격리 시험을 준비하고 있습니다.')
    const {nonce} = await json('/qa-begin')
    ensure(nonce, '시험 식별자 없음')
    for (const path of pages) {
      progress('화면 검사 ' + path + ' · ' + counts.screens + ' / 185')
      resize(390)
      await openPage(path)
      const widths = [320,390,768,1366,1440]
      if (Object.values(homes).includes(path)) widths.push(...homeEdges)
      for (const width of widths) {
        resize(width)
        await doc().fonts.ready
        try {
          checkPage(path, width)
          if (path.startsWith('/ja/') && path !== '/ja/privacy/' && [320,390,1366].includes(width))
            await japaneseInquiry(path)
        } catch (e) { errors.push(path + ' ' + width + 'px · ' + e.message) }
        counts[homeEdges.includes(width) ? 'edges' : 'screens']++
      }
    }
    for (const width of [390,1366]) {
      resize(width)
      const record = (ok, label) => {
        counts.flows++
        if (!ok || overflow() > 0) errors.push(width + 'px · ' + label + ' · 넘침 ' + overflow())
      }
      progress('언어 선택과 재방문 ' + width + 'px')
      try { await languageFlow(counts) }
      catch (e) { errors.push(width + 'px · 언어 · ' + e.message) }
      progress('자가진단 및 My CASE ' + width + 'px')
      await diagnostics(record)
      for (const mode of ['normal','refused','delayed','lost','timeout','close']) {
        progress('상담 ' + width + 'px · ' + mode)
        try { await intake(mode, record) }
        catch (e) { errors.push(width + 'px · ' + mode + ' · ' + e.message) }
      }
    }
    ensure(counts.screens === 185 && counts.edges === 18 && counts.flows === 20 && counts.languages === 20, '검사 누락')
    if (!errors.length) {
      const response = await fetch('/qa-pass', {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({nonce, engine:navigator.userAgent, ...counts, errors:0}), signal:AbortSignal.timeout(12000)})
      ensure(response.ok, '검사 기록 저장 실패 ' + response.status)
    }
  } catch (e) {
    errors.push(result.textContent + ' · ' + e.message)
  } finally {
    sessionStorage.removeItem(storageKey)
    frame.style.pointerEvents = ''
    for (const b of buttons) b.disabled = false
    result.textContent = [summary(), ...errors].join('\n')
    result.dataset.state = errors.length ? 'fail' : 'pass'
    resize(390)
    frame.src = '/ko/'
  }
}

document.getElementById('run').onclick = run
for (const b of buttons) {
  if (b.dataset.width) b.onclick = () => resize(Number(b.dataset.width))
  if (b.dataset.to) b.onclick = () => openPage(b.dataset.to)
}
window.addEventListener('resize', fit)
frame.addEventListener('load', fit)
resize(390)
if (window !== window.top) location.replace('/?home')
else openPage('/ko/').then(() => { document.getElementById('run').disabled = false })
  .catch(e => { result.textContent = e.message; result.dataset.state = 'fail' })
