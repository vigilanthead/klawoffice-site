// On a managed preview, run the dashboard manually before each invocation.
// Local developers and CI can also launch a clean Chromium process.
import {consumeReceipt} from './proof.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

async function automatic() {
  const pw = await import('playwright').catch(() => null)
  if (!pw) {
    console.error('Run the browser dashboard or install the pinned Playwright test client.')
    process.exit(77)
  }
  const child = spawn(process.execPath,['tests/browser/server.mjs','--port','0'],
    {stdio:['ignore','inherit','inherit','ipc']})
  let browser
  try {
    const [port] = await once(child, 'message', {signal:AbortSignal.timeout(10000)})
    const local = 'http://127.0.0.1:'+port
    browser = await pw.chromium.launch({headless:true})
    const page = await browser.newPage({viewport:{width:1440,height:1000}})
    await page.route('**/*', route => {
      const host = new URL(route.request().url()).hostname
      return ['127.0.0.1','fonts.googleapis.com','fonts.gstatic.com'].includes(host) ?
        route.continue() : route.abort()
    })
    await page.goto(local)
    await page.locator('#run').click()
    const result = page.locator('#result:is([data-state="pass"], [data-state="fail"])')
    await result.waitFor({state:'visible',timeout:180000})
    assert.equal(await result.getAttribute('data-state'),'pass',await result.innerText())
    const frame = page.frameLocator('iframe')
    await page.locator('[data-width="390"]').click()
    await page.locator('[data-to="/recovery/"]').click()
    const button = frame.getByRole('button',{name:'메뉴',exact:true})
    await button.press('Enter')
    await page.keyboard.press('Tab')
    assert.ok(await frame.getByRole('link',{name:'상황별 안내'}).evaluate(a=>a.matches(':focus')))
    await page.keyboard.press('Escape')
    assert.ok(await button.evaluate(b=>b.matches(':focus') && b.getAttribute('aria-expanded')==='false'))
  } finally {
    await browser?.close()
    child.kill()
  }
}
if (process.env.LOOP_BROWSER==='ci' || !consumeReceipt()) {
  await automatic()
  assert.ok(consumeReceipt(), 'The dashboard did not record a complete run')
}
console.log('LOOP_OK BROWSER')
