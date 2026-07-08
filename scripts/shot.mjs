// Screenshot helper: drives the app at 375×812 through its states.
import { chromium } from 'playwright'

const BASE = 'http://localhost:5199'
const OUT = process.env.OUT_DIR
const only = process.argv[2] // optional state filter

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  colorScheme: 'dark',
})
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message))
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE:', m.text().slice(0, 200))
})

async function shot(name) {
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${OUT}/${name}.png` })
  console.log('shot', name)
}

const run = async (name, fn) => {
  if (only && only !== name) return
  await fn()
}

await page.goto(BASE)
await page.waitForTimeout(800)

await run('01-first-open', () => shot('01-first-open'))

await run('02-loadout', async () => {
  // add win conditions
  const input = page.locator('.cond-input')
  await input.fill('Gym')
  await input.press('Enter')
  await input.fill('Section A of AMME report')
  await input.press('Enter')
  await input.fill('2L water')
  await input.press('Enter')
  await shot('02-loadout')
})

await run('03-challenge-revealed', async () => {
  await page.locator('.chal-facedown').click()
  await shot('03-challenge-revealed')
})

await run('04-midday', async () => {
  // tick one condition
  await page.locator('.cond-row .tick').first().click()
  await shot('04-midday')
})

await run('05-day-won', async () => {
  const ticks = page.locator('.cond-row .tick')
  const n = await ticks.count()
  for (let i = 0; i < n; i++) {
    const t = ticks.nth(i)
    if ((await t.getAttribute('aria-checked')) !== 'true') await t.click()
    await page.waitForTimeout(120)
  }
  await page.locator('.chal-row .tick').click()
  await page.waitForTimeout(300)
  await shot('05-day-won')
})

await run('06-capture', async () => {
  await page.locator('.tab-plus').click()
  await page.waitForTimeout(400)
  await page.locator('.cap-title').fill('AMME quiz')
  await page.locator('.chip', { hasText: 'Tomorrow' }).click()
  await shot('06-capture')
  await page.locator('.cap-save').click()
})

await run('07-upcoming', async () => {
  await page.locator('.tab', { hasText: 'Upcoming' }).click()
  await shot('07-upcoming')
})

await run('08-ledger', async () => {
  await page.locator('.tab', { hasText: 'Today' }).click()
  await page.waitForTimeout(200)
  await page.locator('.wins-chip').click()
  await shot('08-ledger')
})

await run('09-settings', async () => {
  await page.locator('.tab', { hasText: 'Today' }).click()
  await page.waitForTimeout(200)
  await page.locator('.adjust-link').click()
  await page.waitForTimeout(400)
  await shot('09-settings')
})

await run('10-bank', async () => {
  await page.getByText('challenges · edit the bank').click()
  await page.waitForTimeout(300)
  await shot('10-bank')
})

await browser.close()
