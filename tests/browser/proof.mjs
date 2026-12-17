// Local QA receipts contain counts and file hashes only. This is a freshness
// check for the operator, not an attestation by an independent party.
import {createHash, randomUUID} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

const root = fileURLToPath(new URL('../../',import.meta.url))
const work = join(root, '.loop-work')
const receipt = join(work, 'browser.json')
const hash = () => createHash('sha256')
function fingerprint() {
  const config = JSON.parse(readFileSync(join(root, 'loop.json')))
  const digest = hash()
  for (const path of [...config.sources, ...config.protect, 'loop.json', 'loop.py'].sort()) {
    const file = join(root,path)
    function read(p) {
      digest.update(p.slice(root.length).replaceAll('\\','/')).update('\0')
      digest.update(hash().update(readFileSync(p)).digest())
    }
    if (path.includes('..') || !existsSync(file)) throw Error('Check validation scope')
    if (readdirRoot.has(path)) {
      for (const p of readdirSync(file, {recursive:true, withFileTypes:true})
        .filter(x=>x.isFile()).map(x=>join(x.parentPath,x.name)).sort()) {
        if (!/(^|[/\\])(node_modules|__pycache__|\.venv)([/\\]|$)/.test(p)) read(p)
      }
    } else read(file)
  }
  return digest.digest('hex')
}
const readdirRoot = new Set(readdirSync(root,{withFileTypes:true}).filter(i=>i.isDirectory()).map(i=>i.name))
const maxAge = 15 * 60_000
let active
const valid = r => /^Chrom(e|ium)\/\d+$/.test(r.engine) && r.screens === 185 && r.edges === 18 &&
  r.flows === 20 && r.languages === 20 && r.errors === 0 && r.stamp === fingerprint() &&
  Number.isFinite(r.started) && Date.now() >= r.started && Date.now()-r.started < maxAge

export async function recordRun(req, res) {
  const reply = (status, data) => {
    res.writeHead(status,{'Cache-Control':'no-store','Content-Type':'application/json'})
    res.end(JSON.stringify(data))
    return true
  }
  if (req.url==='/qa-begin' && req.method==='GET') {
    rmSync(receipt,{force:true})
    active={stamp:fingerprint(), started:Date.now(), nonce:randomUUID()}
    return reply(200,{nonce:active.nonce})
  }
  if (req.url!=='/qa-pass' || req.method!=='POST') return false
  let data = ''
  for await (const chunk of req) {
    data += chunk
    if (data.length > 1024) return reply(413,{})
  }
  const {nonce,engine,screens,edges,flows,languages,errors} = JSON.parse(data)
  if (!active || nonce!==active.nonce) return reply(409,{})
  const record = {...active,engine:engine.match(/Chrom(?:e|ium)\/\d+/)?.[0],screens,edges,flows,languages,errors}
  active = undefined
  if (!valid(record)) return reply(409,{})
  mkdirSync(work,{recursive:true})
  writeFileSync(receipt, JSON.stringify(record),{flag:'wx'})
  return reply(200,{ok:true})
}

export function consumeReceipt() {
  if (!existsSync(receipt)) return false
  const r = JSON.parse(readFileSync(receipt))
  rmSync(receipt)
  if (!valid(r)) throw Error('Missing, incomplete or outdated browser evidence')
  if (process.env.LOOP_OUTPUT) writeFileSync(join(process.env.LOOP_OUTPUT,'screens.json'), JSON.stringify(r))
  console.log(r.engine, r.screens, r.edges, r.flows, r.languages)
  return true
}
