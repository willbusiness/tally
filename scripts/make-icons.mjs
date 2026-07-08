// Renders the Tally icon HTML to the PNG set the manifest needs.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, '..', 'public', 'icons')
execFileSync('mkdir', ['-p', out])

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
const url = 'file://' + path.join(here, 'icon.html')

await page.goto(url)
await page.screenshot({ path: path.join(out, 'icon-512.png') })

await page.goto(url + '#maskable')
await page.reload()
await page.screenshot({ path: path.join(out, 'icon-512-maskable.png') })

await browser.close()

// Downscale with sips (macOS)
execFileSync('sips', ['-z', '192', '192', path.join(out, 'icon-512.png'), '--out', path.join(out, 'icon-192.png')])
execFileSync('sips', ['-z', '180', '180', path.join(out, 'icon-512.png'), '--out', path.join(out, 'apple-touch-icon.png')])
console.log('icons written to', out)
