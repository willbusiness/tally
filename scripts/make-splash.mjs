// iOS startup images: graphite field, small tally glyph. One per device size
// so the home-screen launch never flashes white.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, '..', 'public', 'splash')
execFileSync('mkdir', ['-p', out])

// [css-width, css-height, scale]
const SIZES = [
  [375, 667, 2],
  [375, 812, 3],
  [390, 844, 3],
  [393, 852, 3],
  [402, 874, 3],
  [414, 896, 2],
  [414, 896, 3],
  [428, 926, 3],
  [430, 932, 3],
  [440, 956, 3],
]

const html = `<!doctype html><html><head><style>
  body { margin: 0; background: #0b0c0e; height: 100vh; display: grid; place-items: center; }
</style></head><body>
  <svg width="96" height="96" viewBox="0 0 100 100">
    <g stroke="#f0a63c" stroke-width="7.5" stroke-linecap="round" fill="none">
      <line x1="22" y1="22" x2="20" y2="78"/><line x1="41" y1="21" x2="39" y2="77"/>
      <line x1="60" y1="22" x2="58" y2="78"/><line x1="79" y1="21" x2="77" y2="77"/>
      <line x1="8" y1="66" x2="92" y2="32" stroke="#e9e7e2" stroke-width="7"/>
    </g>
  </svg>
</body></html>`

const browser = await chromium.launch()
const links = []
for (const [w, h, scale] of SIZES) {
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: scale,
  })
  await page.setContent(html)
  const name = `splash-${w * scale}x${h * scale}.png`
  await page.screenshot({ path: path.join(out, name) })
  await page.close()
  links.push(
    `    <link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${scale})" href="splash/${name}" />`,
  )
}
await browser.close()
console.log(links.join('\n'))
