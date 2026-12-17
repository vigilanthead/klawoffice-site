// Local-only Pages adapter. The Worker never receives credentials or a network transport.
import { AsyncLocalStorage } from 'node:async_hooks'
import { readFileSync, existsSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

export const base = 'https://klawoffice.kr'
export const phone = '01000000001'
const root = fileURLToPath(new URL('../', import.meta.url))
const account = '0'.repeat(32)
const context = new AsyncLocalStorage()
const mime = {'.html':'text/html', '.md':'text/markdown', '.css':'text/css', '.js':'text/javascript',
  '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml', '.xml':'application/xml', '.txt':'text/plain'}

export function asset(path) {
  const name = path.endsWith('/') ? path + 'index.html' : path.replace(/\/guide-[a-z-]+$/, '$&.html')
  const file = resolve(root, '.' + name)
  const type = mime[extname(file)]
  if (!type || !file.startsWith(root) || name.includes('..') || name.includes('\\') ||
      !/^\/(?:(?:(?:ko|ja)\/)?(?:index|guide-[a-z-]+|(?:privacy|legal-guides|practice-areas)\/index)\.(?:html|md)|(?:assets|recovery)\/[\w.-]+|sitemap\.xml|(?:llms|robots)\.txt)$/.test(name) ||
      !existsSync(file)) return new Response('missing', {status:404})
  return new Response(readFileSync(file), {headers:{'Content-Type':type}})
}

function database() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('requests.sql', import.meta.url), 'utf8'))
  function prepare(query, values = []) {
    const statement = sql.prepare(query)
    return {
      bind: (...args) => prepare(query, args),
      first: async () => statement.get(...values) ?? null,
      run: async () => ({success:true, meta:{changes:statement.run(...values).changes}})
    }
  }
  return {prepare, rows: () => sql.prepare('SELECT * FROM callback_requests').all(), close: () => sql.close()}
}

export function blank(mode = 'normal') {
  const stats = {mode, tries:0, checks:0, posts:0, queued:0, fields:[], codes:[], lost:0}
  // Never expose the database, tokens or mock mail text to a preview's counters endpoint.
  Object.defineProperties(stats, {
    db:{value:database()}, used:{value:new Set()}, issues:{value:[]}, messages:{value:[]}
  })
  return stats
}

globalThis.fetch = async (url, options) => {
  const a = context.getStore()
  if (!a) throw new Error('Outside the local fixture')
  if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
    a.checks++
    const form = new URLSearchParams(options.body)
    const token = form.get('response')
    if (form.toString().includes(phone) || form.toString().includes('QA-DIAG')) a.issues.push('verification data')
    if (!token?.startsWith('fake-') || a.used.has(token) || a.mode === 'verifyFailed')
      return Response.json({success:false, 'error-codes':['timeout-or-duplicate']})
    a.used.add(token)
    return Response.json({success:true, hostname:'klawoffice.kr', action:'callback'})
  }
  if (url === 'https://api.cloudflare.com/client/v4/accounts/' + account + '/email/sending/send') {
    a.tries++
    const msg = JSON.parse(options.body)
    if (msg.to !== 'kim@klawoffice.kr' || !msg.text?.includes(phone) ||
        /QA-DIAG|fake-|진단/.test(options.body)) a.issues.push('mail data')
    if (a.mode === 'refused') return Response.json({success:false, errors:[{code:100}]}, {status:400})
    if (a.mode === 'delayed') await new Promise(resolve => setTimeout(resolve, 700))
    if (a.mode === 'held' && a.tries === 1) await a.hold()
    a.messages.push(msg.text)
    a.queued++
    if (a.mode === 'timeout' && a.queued === 1) throw new DOMException('timeout', 'TimeoutError')
    return Response.json({success:true, result:{queued:[msg.to]}})
  }
  a.issues.push('unexpected outbound request')
  throw new Error('No external services')
}

const {default:worker} = await import('../_worker.js')
const env = {CONTACT_ENABLED:'yes', EMAIL_TOKEN:'fixture', CF_ACCOUNT_ID:account, MAIL_FROM:'test@klawoffice.kr',
  TURNSTILE_KEY:'mock-key', TURNSTILE_SECRET:'not-a-secret', ASSETS:{fetch:req => asset(new URL(req.url).pathname)}}

export async function send(a, body, override = {}) {
  const request = new Request(base + '/api/recovery-contact', {
    method:body ? 'POST' : 'GET', headers:{'Content-Type':'application/json', Origin:base},
    body:body ? JSON.stringify(body) : undefined
  })
  if (body) {
    a.posts++
    a.fields = Object.keys(body).sort()
  }
  const r = await context.run(a, () => worker.fetch(request, {...env, CONTACT_DB:a.db, ...override}))
  a.codes.push(r.status)
  assert.deepEqual(a.issues, [])
  return r
}

export const get = (path, accept, method = 'GET', headers = {}) =>
  worker.fetch(new Request(base + path, {method, headers:{...headers, Accept:accept}}), env)
