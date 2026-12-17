// AC-06. Test the real Worker, with static bytes supplied by the offline fixture.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {base, get} from './fixture.mjs'

// Order is significant for equal q values. A lower-ranked supported language
// does not override the visitor's primary language.
const cases = [
  ['ko-KR,ko;q=0.9,en;q=0.8', 'ko'],
  ['ja-JP,ja;q=0.9,en;q=0.8', 'ja'],
  ['JA-jp, ko', 'ja'],
  ['en-GB, ko;q=0.6, ja;q=0.5', 'en'],
  ['fr, ja;q=0.8, ko;q=0.7', 'en'],
  ['en;q=0.6, ja;q=0.9, ko;q=0.8', 'ja'],
  ['ko;q=0.8, ja;q=0.8, en;q=0.1', 'ko'],
  ['ja;q=0, ko;q=0', 'en'],
  ['ko;q=0, ja;q=0.01', 'ja'],
  ['ko;q=2, ja;q=0.4', 'ja'],
  ['ja;q=invalid, ko', 'ko'],
  ['javanese,ko;q=0.7', 'en'],
  ['*', 'en'],
  ['', 'en'],
  ['ko', 'en', 'klaw_lang=en'],
  ['en', 'ko', 'other=ja; klaw_lang=ko; unrelated=1'],
  ['ko', 'ja', 'klaw_lang=ja'],
  ['ja', 'ja', 'not_klaw_lang=en; klaw_lang=xyz'],
  ['ja', 'en', 'klaw_lang=ko', '?lang=en'],
  ['ja', 'ja', '', '?from=site&x=A%2BB'],
]

for (const [language, expected, cookie = '', query = ''] of cases) {
  for (const method of ['GET', 'HEAD']) {
    const headers = {}
    if (language) headers['Accept-Language'] = language
    if (cookie) headers.Cookie = cookie
    const res = await get('/' + query, 'text/html', method, headers)
    const label = [method, language, cookie, query].join(' ')
    assert.equal(res.status, expected === 'en' ? 200 : 302, label)
    if (expected === 'en') {
      assert.equal(res.headers.get('location'), null, label)
      if (method === 'GET') assert.match(await res.text(), /<html lang="en"/, label)
    } else {
      assert.equal(new URL(res.headers.get('location'), base).href, base + '/' + expected + '/' + query, label)
    }
    if (method === 'HEAD') assert.equal(await res.text(), '', label)
    const vary = (res.headers.get('vary') ?? '').toLowerCase().split(',').map(x => x.trim())
    for (const key of ['accept', 'accept-language', 'cookie'])
      assert.ok(vary.includes(key), label + ' missing Vary: ' + key)
    assert.match(res.headers.get('cache-control') ?? '', /\b(?:private|no-store)\b/i, label)
    assert.equal(res.headers.get('set-cookie'), null, 'A page view must not change an explicit selection')
  }
}

for (const [path, accept, file] of [
  ['/', 'text/markdown', 'index.md'],
  ['/index.md', '*/*', 'index.md'],
  ['/ko/', 'text/html', 'ko/index.html'],
  ['/ja/', 'text/html', 'ja/index.html'],
  ['/guide-police', 'text/html', 'guide-police.html'],
  ['/ko/guide-police', 'text/html', 'ko/guide-police.html'],
  ['/ja/guide-police', 'text/html', 'ja/guide-police.html'],
  ['/assets/language.js', '*/*', 'assets/language.js'],
]) {
  const lang = path.startsWith('/ja/') ? 'ko' : 'ja'
  const res = await get(path, accept, 'GET', {'Accept-Language':lang, Cookie:'klaw_lang=' + lang})
  assert.equal(res.status, 200, path)
  assert.equal(res.headers.get('location'), null, path)
  assert.equal(res.headers.get('set-cookie'), null, path)
  assert.equal(await res.text(), readFileSync(file, 'utf8'), path)
}
console.log('LOOP_OK LANGUAGE')
