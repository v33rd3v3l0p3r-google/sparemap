import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import { parseSnapshot } from '../src/core.js'

const app = new URL('../docs/index.html', import.meta.url)
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

async function exercise(page, root) {
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
  const device = name => page.getByRole('switch', { name: name + ' online', exact: true })
  const dialog = page.getByRole('dialog')
  const report = async title => {
    const heading = page.locator('#summary h2')
    await heading.waitFor()
    assert.equal(await heading.innerText(), title)
  }
  const choose = async (name, path) => {
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), button(name).click()])
    await picker.setFiles(path)
  }
  const download = async (name, filename) => {
    const [item] = await Promise.all([page.waitForEvent('download'), button(name).click()])
    assert.equal(item.suggestedFilename(), filename)
    const path = join(root, filename)
    await item.saveAs(path)
    return path
  }

  await page.goto(app.href)
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  for (const directive of ['default-src', 'connect-src', 'form-action']) {
    assert.ok(policy.split(';').map(rule => rule.trim()).includes(directive + " 'none'"))
  }

  // Compare the actual archive with the independently downloaded checklist.
  await report('7 files would be lost')
  assert.equal(await device('My laptop').getAttribute('aria-checked'), 'false')
  await button('Rescue files').click()
  const checklist = await readFile(await download(/^Save checklist/, 'sparemap-checklist.txt'), 'utf8')
  const demo = unzipSync(await readFile(await download(/^Download ZIP/, 'sparemap-demo.zip')))
  assert.equal(Object.keys(demo).length, 7)
  for (const [path, bytes] of Object.entries(demo)) {
    assert.ok(path.startsWith('1-My laptop/'))
    assert.ok(checklist.includes(sha256(bytes)), path)
  }
  assert.equal(Buffer.from(demo['1-My laptop/Mountain sunset.png']).toString('ascii', 1, 4), 'PNG')
  assert.equal(Buffer.from(demo['1-My laptop/Piano sketch.wav']).toString('ascii', 8, 12), 'WAVE')

  await device('Backup drive').click()
  await report('21 files would be lost')
  await device('USB stick').click()
  await report('40 files would be lost')
  for (const name of ['My laptop', 'Backup drive', 'USB stick']) await device(name).click()
  await report('13 files have only one location')
  await button(/^All files/).click()
  await page.getByRole('searchbox').fill('sunrise print')
  await button(/Sunrise print\.png/).click()
  assert.match(await dialog.innerText(), /4 paths on 3 devices/)
  assert.deepEqual(await dialog.locator('bdi').allTextContents(), [
    'Postcards/First light.png', 'Postcards/First light.png', 'Favorites/First light.png', 'Sunrise print.png'
  ])
  await button('Close').click()

  // One renamed match, one same-size edit, and a zero-byte file in a subfolder.
  const desk = join(root, 'desk'), stick = join(root, 'stick')
  const shared = Buffer.from('山 • morning\n')
  const original = Buffer.from([0, 1, 2, 3]), changed = Buffer.from([0, 1, 2, 4])
  await mkdir(join(desk, 'days'), { recursive: true })
  await mkdir(stick)
  await writeFile(join(desk, 'days', 'morning.txt'), shared)
  await writeFile(join(desk, 'days', 'empty.dat'), Buffer.alloc(0))
  await writeFile(join(desk, 'notes.bin'), original)
  await writeFile(join(stick, 'renamed.txt'), shared)
  await writeFile(join(stick, 'notes.bin'), changed)

  await button('My files').click()
  await choose('Choose folder', desk)
  await page.getByLabel('Device name').fill('Desk')
  await button('Scan folder').click()
  await report('3 files have only one location')
  await button('Manage Desk').click()
  const saved = await download('Save snapshot', 'sparemap-Desk.sparemap.json')
  const snapshot = parseSnapshot(await readFile(saved, 'utf8'))
  assert.deepEqual(Object.fromEntries(snapshot.files.map(f => [f.path, f.sha256])), {
    'days/morning.txt': sha256(shared), 'days/empty.dat': sha256(''), 'notes.bin': sha256(original)
  })

  // Simulate another computer. The inventory survives, the original handles do not.
  await page.reload()
  await button('My files').click()
  await choose('Import snapshot', saved)
  await button('Add snapshot').click()
  await report('3 files have only one location')
  await button('Add another device').click()
  await choose(/^Scan a folder/, stick)
  await page.getByLabel('Device name').fill('Stick')
  await button('Scan folder').click()
  assert.match(await page.getByRole('alert').innerText(), /independent devices/)
  await page.getByRole('checkbox').check()
  await button('Scan folder').click()
  await dialog.waitFor({ state: 'hidden' })
  await report('3 files have only one location')
  await device('Desk').click()
  await report('2 files would be lost')
  await button('Rescue files').click()
  assert.match(await dialog.innerText(), /2 files missing locally/)
  assert.equal(await button(/^Download ZIP/).count(), 0)
  await button('Close').click()
  await device('Stick').click()
  await report('4 files would be lost')
  await button('Rescue files').click()
  const rescued = unzipSync(await readFile(await download(/^Download ZIP/, 'sparemap-rescue.zip')))
  assert.deepEqual(Object.keys(rescued).sort(), ['2-Stick/notes.bin', '2-Stick/renamed.txt'])
  assert.deepEqual(Buffer.from(rescued['2-Stick/notes.bin']), changed)
  assert.deepEqual(Buffer.from(rescued['2-Stick/renamed.txt']), shared)
  assert.deepEqual(await readFile(join(desk, 'notes.bin')), original)
}

async function checkSupportPage(page) {
  const support = new URL('support.html',app)
  await page.goto(support.href)
  assert.deepEqual(await page.locator('dd').allTextContents(), ['₹10','₹10','₹5'])
  assert.equal(await page.locator('.total strong').innerText(), '₹25')
  const qr = page.locator('.qr img')
  assert.equal(await qr.getAttribute('src'), 'assets/qr.png')
  assert.ok(await qr.evaluate(img => img.naturalWidth > 0))
  const upiId = await page.locator('#upi-id').innerText()
  if (upiId === 'yourname@upi') assert.match(await page.locator('#upi-note').innerText(), /Preview only/)
  // Exercise copy and permission denial without touching the system clipboard.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {value: {
      async writeText(text) { window.lastCopy = text }
    }})
  })
  const copyUpi = page.getByRole('button', {name:'Copy UPI ID'})
  await copyUpi.click()
  assert.equal(await page.evaluate(() => window.lastCopy), upiId)
  assert.equal(await page.locator('#upi-status').innerText(), 'UPI ID copied.')
  await page.locator('summary').click()
  for (const name of ['Sparemap','Logrinse','Sparemap']) {
    await page.getByRole('link', { name, exact: true }).click()
    const link = page.getByRole('link', { name: 'Give ' + name + ' feedback' })
    const repo = name.toLowerCase()
    assert.equal(await link.getAttribute('href'), 'https://github.com/v33rd3v3l0p3r-google/' + repo + '/issues')
    assert.match(await page.locator('#template').innerText(), repo === 'sparemap' ? /demo/ : /redacting/)
    assert.equal(await page.locator('#back').innerText(), 'Back to ' + name)
  }
  await page.locator('#copy').click()
  assert.equal(await page.evaluate(() => window.lastCopy), await page.locator('#template').textContent())
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error('Permission denied') }
  })
  await copyUpi.click()
  assert.equal(await page.evaluate(() => getSelection().toString()), upiId)
  assert.match(await page.locator('#upi-status').innerText(), /Text selected/)
  assert.match(await page.locator('#status').innerText(), /Copied!/)
  await page.setViewportSize({width:320,height:640})
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.goto(support.href + '#logrinse')
  await page.reload()
  assert.equal(await page.locator('[aria-current]').innerText(), 'Logrinse')
}

const root = await mkdtemp(join(resolve(tmpdir()), 'sparemap-browser-'))
let browser
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block', acceptDownloads: true })
  const errors = []
  context.on('request', request => {
    if (!/^(file|data|blob):/.test(request.url())) errors.push('Unexpected request ' + request.url())
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await exercise(page, root)
  await checkSupportPage(page)
  assert.deepEqual(errors, [])
  console.log('Offline browser checks passed for simulations, snapshots, nested folders, rescue ZIPs and support.')
} finally {
  await browser?.close()
  assert.equal(dirname(root), resolve(tmpdir()))
  assert.ok(basename(root).startsWith('sparemap-browser-'))
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
