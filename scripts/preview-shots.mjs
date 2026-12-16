// Temporary: screenshots for reviewing PR 15. Runs only in the preview workflow.
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
const require = createRequire(new URL('../../shots-tool/package.json', import.meta.url))
const { chromium } = require('playwright')
const pages = [['home', '/'], ['design', '/design/'], ['notre-dame', '/design/notre-dame/'], ['sagrada-familia', '/design/sagrada-familia/'], ['vasant-kunj', '/design/vasant-kunj/'], ['404', '/404.html'], ['privacy', '/privacy/']]
const sizes = [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]
const sites = [['after', 8101], ['before', 8102]]
await mkdir('shots', { recursive: true })
const browser = await chromium.launch()
for (const [site, port] of sites) for (const [size, viewport] of sizes) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' })
  const page = await context.newPage()
  for (const [name, path] of pages) {
    try {
      await page.goto(`http://localhost:${port}${path}`, { waitUntil: 'networkidle', timeout: 60000 })
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)) } scrollTo(0, 0) })
      await page.waitForTimeout(800)
      await page.screenshot({ path: `shots/${name}-${size}-${site}-top.jpg`, type: 'jpeg', quality: 70 })
      await page.screenshot({ path: `shots/${name}-${size}-${site}-full.jpg`, type: 'jpeg', quality: 55, fullPage: true })
      console.log('ok', site, size, name)
    } catch (e) { console.log('fail', site, size, name, e.message) }
  }
  await context.close()
}
await browser.close()
