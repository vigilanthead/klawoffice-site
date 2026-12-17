// AC-04 / AC-05. Run the real Worker and migration against isolated in-memory services.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { blank, phone, send } from './fixture.mjs'

const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
const form = (requestId = randomUUID()) => ({
  requestId, phone, day, period:'오후', consent:true, overseas:true, token:'fake-' + randomUUID()
})
const privateValues = [phone, day, '오후', 'fake-', 'QA-DIAG', 'not-a-secret']

async function check(a, body, status, override) {
  const r = await send(a, body, override)
  assert.equal(r.status, status, a.mode)
  assert.match(r.headers.get('cache-control') ?? '', /no-store/)
  const output = await r.json()
  if (body) assert.equal(output.accepted, status === 200)
  const observed = JSON.stringify([output, [...r.headers], a.db.rows()])
  assert.ok(privateValues.every(v => !observed.includes(v)), 'Private data in response or database')
  return output
}

function state(a, requestId, expected) {
  const rows = a.db.rows()
  assert.equal(rows.length, 1)
  const row = rows[0]
  assert.equal(row.request_id, requestId)
  assert.equal(row.state, expected)
  assert.ok(row.expires_at > Date.now() && row.expires_at <= Date.now() + 30 * 60_000)
}

const initial = blank()
assert.equal((await check(initial, null, 200)).version, 4)
for (const override of [{CONTACT_ENABLED:'no'}, {CONTACT_DB:undefined},
  {CONTACT_DB:{prepare(){ throw new Error('Storage unavailable') }}}]) {
  await check(initial, null, 503, override)
  await check(initial, form(), 503, override)
}
for (const invalid of [{requestId:undefined}, {requestId:'invalid'}, {consent:false}, {overseas:false},
  {phone:'01000000000'}, {day:'2020-01-01'}, {answers:['QA-DIAG']}]) {
  await check(initial, {...form(), ...invalid}, 400)
}
await check(initial, {...form(), token:'invalid'}, 403)
assert.deepEqual([initial.tries, initial.queued, initial.db.rows().length], [0, 0, 0])
initial.db.close()

// Lose a successful response, then replay with a fresh, valid challenge.
const success = blank()
const first = form()
await check(success, first, 200)
assert.equal(success.queued, 1)
assert.ok([phone, day, '오후', '동의'].every(s => success.messages[0].includes(s)))
assert.equal((await check(success, form(first.requestId), 200)).replayed, true)
state(success, first.requestId, 'accepted')
assert.deepEqual([success.tries, success.queued], [1, 1])
await check(success, {...form(), token:first.token}, 403)
assert.equal(success.queued, 1)
await check(success, form(), 200)
assert.equal(success.queued, 2, 'Distinct requests must remain independent')
await success.db.prepare('UPDATE callback_requests SET expires_at = 0 WHERE request_id = ?')
  .bind(first.requestId).run()
await check(success, form(), 200)
assert.equal(success.db.rows().length, 2)
assert.ok(success.db.rows().every(row => row.request_id !== first.requestId))
success.db.close()

// Keep the first provider call open until the second request has reached the Worker.
const concurrent = blank('held')
const entered = Promise.withResolvers(), release = Promise.withResolvers()
concurrent.hold = () => { entered.resolve(); return release.promise }
const shared = randomUUID()
const sending = check(concurrent, form(shared), 200)
try {
  await Promise.race([entered.promise, sending])
  state(concurrent, shared, 'pending')
  await check(concurrent, form(shared), 409)
  assert.deepEqual([concurrent.tries, concurrent.queued], [1, 0])
} finally {
  release.resolve()
  await sending
}
state(concurrent, shared, 'accepted')
assert.deepEqual([concurrent.tries, concurrent.queued], [1, 1])
concurrent.db.close()

// An interrupted acknowledgement must leave the original reservation in force.
const interrupted = blank()
const message = form()
const partial = {prepare(query) {
  if (/^\s*UPDATE\s/i.test(query)) throw new Error('Completion write failed')
  return interrupted.db.prepare(query)
}}
await check(interrupted, message, 503, {CONTACT_DB:partial})
state(interrupted, message.requestId, 'pending')
await check(interrupted, form(message.requestId), 409)
assert.deepEqual([interrupted.tries, interrupted.queued], [1, 1])
interrupted.db.close()

for (const [mode, expected, count] of [['timeout', 'uncertain', 1], ['refused', 'rejected', 0]]) {
  const a = blank(mode)
  const id = randomUUID()
  await check(a, form(id), 424)
  state(a, id, expected)
  assert.equal(a.queued, count)
  a.mode = 'normal'
  await check(a, form(id), 409)
  assert.deepEqual([a.tries, a.queued], [1, count])
  a.db.close()
}

console.log('LOOP_OK INTAKE')
