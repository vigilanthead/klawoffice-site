// Serve only the isolated preview, synthetic callback fixture and public site assets.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { blank, get, phone, send } from '../fixture.mjs'
import { recordRun } from './proof.mjs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const widget = `
let callback
const verify = () => callback('fake-' + crypto.randomUUID())
window.turnstile = {
  render(element, options) {
    element.textContent = '합성 시험 전용'
    callback = options.callback
    verify()
    return 'test'
  },
  reset: verify,
  remove() { callback = null }
}`
let fixture = blank()

const server = createServer(async (req, res) => {
  function respond(content, type='text/plain', status=200) {
    res.writeHead(status, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': path.startsWith('/assets/') ? 'private, max-age=600' : 'no-store',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'",
      'Referrer-Policy': 'no-referrer'
    })
    res.end(content)
  }

  const {pathname:path, search, searchParams} = new URL(req.url, 'http://test.invalid')
  try {
    if (await recordRun(req, res)) return
    if (path === '/api/recovery-contact' && req.method === 'POST') {
      let value = ''
      for await (const chunk of req) {
        value += chunk
        if (value.length > 4096) return respond('size', 'text/plain', 413)
      }
      const body = JSON.parse(value)
      if (body?.phone !== phone || !body.token?.startsWith('fake-'))
        return respond('synthetic only', 'text/plain', 400)
      const response = await send(fixture, body)
      return respond(await response.text(), 'application/json', response.status)
    }
    if (req.method !== 'GET') return respond('method', 'text/plain', 405)
    if (path === '/' && !search && req.headers['sec-fetch-dest'] !== 'iframe')
      return respond(read('index.html'), 'text/html')
    if (path === '/check.js') return respond(read('check.js'), 'text/javascript')
    if (path === '/test-widget.js') return respond(widget, 'text/javascript')
    if (path === '/counts') {
      const {posts, queued, fields, tries, codes} = fixture
      return respond(JSON.stringify({posts, queued, fields, tries, codes}), 'application/json')
    }
    if (path === '/api/recovery-contact') {
      const response = await send(fixture, null)
      return respond(await response.text(), 'application/json', response.status)
    }

    // Run the exact site code with only the local origin and test widget substituted.
    if (path === '/fixture/') {
      const mode = searchParams.get('mode')
      if (!['normal', 'refused', 'delayed', 'timeout', 'resume'].includes(mode))
        return respond('mode', 'text/plain', 400)
      if (mode !== 'resume') {
        fixture.db.close()
        fixture = blank(mode)
      }
    }
    if (path === '/fixture/main.js') {
      const source = read('../../recovery/main.js')
        .replace("location.origin==='https://klawoffice.kr'", "location.pathname==='/fixture/'")
        .replace('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', '/test-widget.js')
      return respond(source, 'text/javascript')
    }
    // /?home pins the English snapshot. Other home requests go through the
    // production language selector with this browser's actual preferences.
    const negotiate = path === '/' && !searchParams.has('home')
    const headers = {}
    if (negotiate) {
      for (const key of ['accept-language', 'cookie']) {
        if (req.headers[key]) headers[key] = req.headers[key]
      }
    }
    const url = negotiate ? path + search : path.replace(/^\/fixture\//, '/recovery/')
    const response = await get(url, 'text/html', 'GET', headers)
    const location = response.headers.get('Location')
    if (location) {
      if (!/^\/(?![\/\\])/.test(location)) return respond('Expected a local redirect', 'text/plain', 500)
      res.setHeader('Location', location)
    }
    const type = response.headers.get('Content-Type')?.split(';')[0]
    respond(Buffer.from(await response.arrayBuffer()), type, response.status)
  } catch {
    respond('Local test fixture failed', 'text/plain', 500)
  }
})

const arg = name => process.argv.includes(name) ? process.argv[process.argv.indexOf(name)+1] : undefined
server.listen(Number(arg('--port') || process.env.PORT || 4173), arg('--host') || '127.0.0.1',
  () => process.send?.(server.address().port))
