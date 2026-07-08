/**
 * Definition-of-done checks that can be automated:
 * the core loop, the 3am boundary, the return rule, eviction+restore,
 * reduced motion, and the no-red/no-guilt audit.
 */
import { expect, test, type Page } from '@playwright/test'

// A fixed "now": Wednesday 2026-07-08 09:00 AEST (= 2026-07-07T23:00Z).
const MORNING = new Date('2026-07-07T23:00:00Z')

async function addConditions(page: Page, texts: string[]) {
  for (const t of texts) {
    const input = page.locator('.cond-input')
    await input.fill(t)
    await input.press('Enter')
  }
}

test('core loop: loadout → tick → challenge → day won, odometer rolls', async ({ page }) => {
  await page.clock.install({ time: MORNING })
  await page.goto('/')
  await expect(page.locator('.today-date')).toHaveText('Wednesday 8 July')

  await addConditions(page, ['Gym', '2L water'])
  await expect(page.locator('.cond-row')).toHaveCount(2)

  // reveal + the ticks
  await page.locator('.chal-facedown').click()
  await expect(page.locator('.chal-revealed')).toBeVisible()

  const ticks = page.locator('.cond-row .tick')
  await ticks.nth(0).click()
  await ticks.nth(1).click()
  await expect(page.locator('.won-stamp')).toHaveCount(0) // challenge still open
  await page.locator('.chal-row .tick').click()

  await expect(page.locator('.won-stamp')).toBeVisible()
  await expect(page.locator('.today-voice')).toContainText(/won|bonus|Showing off/i)
  await expect(page.locator('.wins-chip .odometer')).toHaveAttribute('aria-label', '1')
})

test('challenge re-roll swaps once and spends itself', async ({ page }) => {
  await page.clock.install({ time: MORNING })
  await page.goto('/')
  await page.locator('.chal-facedown').click()
  const first = await page.locator('.chal-row .row-text').innerText()
  await page.locator('.chal-reroll').click()
  await expect(page.locator('.chal-row .row-text')).not.toHaveText(first)
  await expect(page.locator('.chal-reroll')).toHaveCount(0)
  await expect(page.locator('.chal-reroll-spent')).toBeVisible()
})

test('1am is still yesterday — the 3am boundary in the UI', async ({ page }) => {
  // 2026-07-09 01:00 AEST = 2026-07-08T15:00Z → app-day must still be Wed 8 July
  await page.clock.install({ time: new Date('2026-07-08T15:00:00Z') })
  await page.goto('/')
  await expect(page.locator('.today-date')).toHaveText('Wednesday 8 July')
})

test('the return rule: a 3-week gap opens to a clean morning, history intact', async ({
  page,
}) => {
  await page.clock.install({ time: MORNING })
  await page.goto('/')
  await addConditions(page, ['Gym', 'Water'])
  const ticks = page.locator('.cond-row .tick')
  await ticks.nth(0).click()
  await ticks.nth(1).click()
  await expect(page.locator('.won-stamp')).toBeVisible()

  // capture something dated, then vanish for three weeks
  await page.locator('.tab-plus').click()
  await page.locator('.cap-title').fill('Buy boots')
  await page.locator('.chip', { hasText: 'Tomorrow' }).click()
  await page.locator('.cap-save').click()

  await page.clock.install({ time: new Date('2026-07-28T23:00:00Z') }) // 29 July, 9am AEST
  await page.reload()

  // A clean, ordinary morning: right date, empty loadout, face-down card.
  await expect(page.locator('.today-date')).toHaveText('Wednesday 29 July')
  await expect(page.locator('.cond-row')).toHaveCount(0)
  await expect(page.locator('.chal-facedown')).toBeVisible()
  // The one warm nod, never mentioning the gap:
  await expect(page.locator('.today-voice')).toHaveText('Back again. Good.')
  // Nothing decayed: the win is still on the books.
  await expect(page.locator('.wins-chip .odometer')).toHaveAttribute('aria-label', '1')
  // No pile of shame anywhere on Upcoming (the stale task aged out quietly).
  await page.locator('.tab', { hasText: 'Upcoming' }).click()
  await expect(page.locator('.up-row')).toHaveCount(0)
})

test('eviction + restore: wiping local storage, the sync code brings it all back', async ({
  page,
}) => {
  test.skip(!process.env.E2E_SYNC, 'set E2E_SYNC=1 to hit the real backup endpoint')
  await page.goto('/')
  await addConditions(page, ['Gym', 'Water'])
  await page.locator('.cond-row .tick').nth(0).click()
  await page.locator('.cond-row .tick').nth(1).click()
  await expect(page.locator('.won-stamp')).toBeVisible()

  // turn on backup, harvest the code
  await page.locator('.adjust-link').click()
  await page.getByText('Turn on backup').click()
  const code = (await page.locator('.sync-code').innerText()).trim()
  expect(code).toMatch(/^tally(-[a-z0-9]{5}){5}$/)
  await page.getByText('Saved it').click()
  await expect(page.getByText(/last synced/i)).toBeVisible({ timeout: 20_000 })

  // simulate iOS evicting everything
  await page.evaluate(async () => {
    const dbs = await indexedDB.databases()
    await Promise.all(
      dbs.map(
        (d) =>
          new Promise((res) => {
            const req = indexedDB.deleteDatabase(d.name!)
            req.onsuccess = req.onerror = req.onblocked = () => res(null)
          }),
      ),
    )
    localStorage.clear()
  })
  await page.reload()
  await expect(page.locator('.wins-chip .odometer')).toHaveAttribute('aria-label', '0')

  // restore
  await page.locator('.adjust-link').click()
  await page.getByText('I have a code').click()
  await page.locator('.set-input.num').fill(code)
  await page.getByText('Restore', { exact: true }).click()
  await expect(page.getByText('Restored. Everything’s back.')).toBeVisible({ timeout: 20_000 })
  await page.keyboard.press('Escape')
  await expect(page.locator('.wins-chip .odometer')).toHaveAttribute('aria-label', '1')
  await expect(page.locator('.won-stamp')).toBeVisible()
})

test('reduced motion: everything still works', async ({ browser }) => {
  const ctx = await browser.newContext({
    reducedMotion: 'reduce',
    viewport: { width: 375, height: 812 },
    timezoneId: 'Australia/Sydney',
  })
  const page = await ctx.newPage()
  await page.goto('http://localhost:5199/')
  await addConditions(page, ['Gym'])
  const tick = page.locator('.cond-row .tick')
  await tick.click()
  await expect(tick).toHaveAttribute('aria-checked', 'true')
  await ctx.close()
})

test('guilt audit: no red anywhere, in any state', async ({ page }) => {
  await page.clock.install({ time: MORNING })
  await page.goto('/')
  await addConditions(page, ['Gym', 'Water'])
  await page.locator('.chal-facedown').click()
  await page.locator('.cond-row .tick').first().click()

  const surfaces = [
    async () => {},
    async () => page.locator('.tab', { hasText: 'Upcoming' }).click(),
    async () => {
      await page.locator('.tab', { hasText: 'Today' }).click()
      await page.locator('.wins-chip').click()
    },
  ]
  for (const go of surfaces) {
    await go()
    await page.waitForTimeout(300)
    const reds = await page.evaluate(() => {
      const bad: string[] = []
      for (const el of Array.from(document.querySelectorAll('*'))) {
        const cs = getComputedStyle(el)
        for (const prop of ['color', 'backgroundColor', 'borderColor'] as const) {
          const m = cs[prop].match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/)
          if (!m) continue
          const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])]
          const a = m[4] === undefined ? 1 : Number(m[4])
          if (a > 0.05 && r > 140 && r > g * 1.6 && r > b * 1.6 && g < 110) {
            bad.push(`${el.className}: ${prop}=${cs[prop]}`)
          }
        }
      }
      return bad
    })
    expect(reds).toEqual([])
  }

  // and no streak language anywhere
  const text = await page.evaluate(() => document.body.innerText.toLowerCase())
  expect(text).not.toContain('streak')
})
