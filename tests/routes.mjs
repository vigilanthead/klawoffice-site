import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import worker from '../_worker.js'
import { get, base } from './fixture.mjs'

const guides = ['police','victim','criminal-complaint','workplace','divorce','rent','visa-overstay','contract-disputes']
const pages = ['', '/ko', '/ja'].flatMap(prefix =>
  ['/', '/practice-areas/', '/legal-guides/', '/privacy/', ...guides.map(slug => '/guide-' + slug)]
    .map(p => prefix + p))
let count = 0
for (const page of pages) {
  const htmlFile = page.slice(1) + (page.endsWith('/') ? 'index' : '')
  const md = '/' + htmlFile + '.md'
  const canonical = '<' + base + page + '>; rel="canonical"'
  for (const [path, accept, method, ext] of [
    [page, 'text/html', 'GET', 'html'],
    [page, 'text/markdown', 'GET', 'md'],
    [md, '*/*', 'GET', 'md'],
    [page, 'text/html', 'HEAD', 'html'],
  ]) {
    const res = await get(path, accept, method)
    assert.equal(res.status, 200, path)
    assert.ok(res.headers.get('content-type').startsWith(ext === 'md' ? 'text/markdown' : 'text/html'))
    assert.ok(res.headers.get('link').includes(canonical))
    assert.ok(res.headers.get('vary').includes('Accept'))
    if (path === md) assert.match(res.headers.get('x-robots-tag'), /noindex/)
    if (page.endsWith('/privacy/')) {
      assert.equal(res.headers.get('x-robots-tag'), 'noindex, follow', path + ' ' + accept)
      assert.match(res.headers.get('content-signal'), /search=no/)
    } else {
      assert.match(res.headers.get('content-signal'), /search=yes/)
      if (path !== md) assert.doesNotMatch(res.headers.get('x-robots-tag') ?? '', /noindex/)
    }
    assert.equal(await res.text(), method === 'HEAD' ? '' : readFileSync(htmlFile+'.'+ext,'utf8'), path)
    count++
  }
}
assert.equal(count, 144)
const backend = { ASSETS: {fetch: async () => new Response('static asset')} }
const serve = path => worker.fetch(new Request(base+path), backend)
for (const lang of ['', '/ko', '/ja']) {
  for (const suffix of ['', '/index.html']) {
    const res = await serve(lang + '/privacy' + suffix)
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, follow')
    assert.match(res.headers.get('content-signal'), /search=no/)
  }
}
for (const path of ['/tests/requests.sql', '/tests/browser/index.html', '/AGENTS.md', '/PROJECT.md',
  '/tests/language.mjs','/loop.json', '/loop.py', '/.git/config', '/_worker.js','/.github/workflows/quality.yml']) {
  assert.equal((await serve(path)).status, 404, path)
}
for (const url of ['/assets/site-typography.css','/assets/home.css','/assets/language.js','/recovery/main.js','/recovery/style.css']) {
  const res = await serve(url)
  assert.equal(res.status, 200)
  assert.doesNotMatch(res.headers.get('cache-control') ?? '', /immutable/)
}
assert.match((await serve('/assets/site-typography.css?v=test')).headers.get('cache-control'), /immutable/)
assert.match((await serve('/recovery/')).headers.get('x-robots-tag'), /noindex/)
console.log('LOOP_OK ROUTES')
