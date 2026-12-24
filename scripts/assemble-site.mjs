import { copyFile, cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { portfolioMenu } from './portfolio-menu.mjs'
import { fileURLToPath } from 'node:url'
import { loadProjects, nextProject, renderHome, renderIndex, renderProject } from './design-projects.mjs'

// --drafts also builds projects marked "draft": true, for a local preview only.
const drafts = process.argv.includes('--drafts')
const [distPath, outputPath] = process.argv.slice(2).filter(argument => argument !== '--drafts')
if (!distPath || !outputPath) {
  throw new Error('Usage: node scripts/assemble-site.mjs <automation-dist> <new-output-directory>')
}

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = resolve(distPath)
const output = resolve(outputPath)
const publicDesign = [
  '.nojekyll', 'CNAME', '404.html', 'portal.css', 'chrome.css', 'fonts.css', 'fonts', 'mail.js', 'chrome-nav.js', 'walk-zoom-guard.js', 'portfolio.css', 'projects.css', 'projects.js', 'next-project.css', 'plain.css', 'privacy',
  'robots.txt', 'favicon.ico',
  'assets', 'img', 'rooms.json', 'hero.js', 'main.js', 'scene.js',
  'style.css', 'style.logo-theme-v2.css', 'style.original-logo-v3.css',
  'architech-model.glb', 'architech-model-lite.glb',
  'drawing-0.jpg', 'drawing-ground.jpg', 'drawing-ground-lite.jpg',
  'plan-render-0.jpg', 'plan-render-1.jpg', 'plan-render-2.jpg',
]
const copyPublic = path => basename(path).toLowerCase() !== 'desktop.ini'

// The numbers published on Home when the Automation build has no usable stats.json.
const FALLBACK_COUNTS = {
  products: 69,
  revitTools: 58,
  suiteHomes: 3,
  utilities: 1,
  desktopApps: 2,
  connectors: 5,
  platformApps: 37,
}
const COUNT_KEYS = ['products', 'revitTools', 'suiteHomes', 'utilities', 'desktopApps', 'connectors']
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

const countWord = (value) => NUMBER_WORDS[value] ?? String(value)
const plural = (value, singular, pluralName) => `${countWord(value)} ${value === 1 ? singular : pluralName}`
const describe = (counts) => `${counts.platformApps} platform apps, ${counts.revitTools} Revit add-ins, ${counts.desktopApps} desktop apps, ${counts.connectors} AI connectors, ${counts.products} catalogue products`

function homePhrases(counts) {
  const desktopAppsPhrase = plural(counts.desktopApps, 'desktop app', 'desktop apps')
  const groupPhrase = counts.suiteHomes === 3 && counts.utilities === 1
    ? 'the suite home windows, a point-cloud toggle'
    : `${counts.suiteHomes === 1 ? '1 suite home window' : `${counts.suiteHomes} suite home windows`}, ${counts.utilities === 1 ? 'a point-cloud toggle' : `${counts.utilities} utilities`}`
  return {
    revitTools: String(counts.revitTools),
    desktopApps: String(counts.desktopApps),
    connectors: String(counts.connectors),
    products: String(counts.products),
    platformApps: String(counts.platformApps ?? FALLBACK_COUNTS.platformApps),
    desktopAppsPhrase,
    connectorsPhrase: plural(counts.connectors, 'AI connector', 'AI connectors'),
    applicationsPhrase: plural(counts.connectors, 'design application', 'design applications'),
    // The parenthetical names the two desktop apps. It stays only while that count is still two.
    desktopDetail: counts.desktopApps === 2
      ? `${desktopAppsPhrase} (one turns a photo into a Revit family, one is an assistant for the open model)`
      : desktopAppsPhrase,
    groupPhrase,
  }
}

function applyHomeCounts(html, counts) {
  const phrases = homePhrases(counts)
  const filled = html.replace(/\{\{([a-zA-Z]+)\}\}/g, (token, key) => {
    if (!Object.hasOwn(phrases, key)) throw new Error(`Unknown Home count token ${token}`)
    return phrases[key]
  })
  if (filled.includes('{{')) throw new Error('A Home count token was left in portal.html.')
  return filled
}

async function homeCounts(distPath) {
  const file = join(distPath, 'stats.json')
  let raw
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      console.warn(`Home counts: ${file} is missing. Using the hard-coded fallback (${describe(FALLBACK_COUNTS)}).`)
      return FALLBACK_COUNTS
    }
    throw error
  }
  try {
    const parsed = JSON.parse(raw)
    const counts = {}
    for (const key of COUNT_KEYS) {
      const value = parsed[key]
      if (!Number.isInteger(value) || value < 0) throw new Error(`${key} is not a non-negative integer`)
      counts[key] = value
    }
    const sum = counts.revitTools + counts.suiteHomes + counts.utilities + counts.desktopApps + counts.connectors
    if (sum !== counts.products) throw new Error(`groups sum to ${sum}, products is ${counts.products}`)
    counts.platformApps = Number.isInteger(parsed.platformApps) && parsed.platformApps > 0
      ? parsed.platformApps
      : FALLBACK_COUNTS.platformApps
    if (parsed.productsWithoutDialogs != null && !Array.isArray(parsed.productsWithoutDialogs)) {
      throw new Error('productsWithoutDialogs is not a list')
    }
    console.log(`Home counts: injected from ${file} (${describe(counts)}).`)
    return counts
  } catch (error) {
    console.warn(`Home counts: ${file} could not be used (${error.message}). Using the hard-coded fallback (${describe(FALLBACK_COUNTS)}).`)
    return FALLBACK_COUNTS
  }
}

const automationShell = await readFile(join(dist, 'index.html'), 'utf8')
if (!/["'(]\/automation\/assets\/[^"']+\.js/.test(automationShell) || automationShell.includes('noindex')) {
  throw new Error('Build Automation with BASE=/automation/ before assembling the site.')
}

const styleCache = new Map()
async function stylesheet(name) {
  if (!styleCache.has(name)) styleCache.set(name, await readFile(join(root, name), 'utf8'))
  return styleCache.get(name)
}

function stripHtmlComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '')
}

// Home inlines chrome.css and portal.css so the first paint does not wait on a second request.
// fonts.css stays a separate file and is applied after the hero paints.
async function inlineStyles(html) {
  let next = html
  const linked = [...html.matchAll(/<link rel="stylesheet" href="\/([^"?]+)\?[^"]*">/g)].map(match => match[1])
  const names = linked.includes('portal.css')
    ? linked.filter(name => name === 'chrome.css' || name === 'portal.css')
    : []
  for (const name of names) {
    const css = await stylesheet(name)
    if (css.includes('</style>')) throw new Error(`${name} cannot be inlined`)
    const pattern = new RegExp(`<link rel="stylesheet" href="/${name}\\?[^"]*">`)
    if (!pattern.test(next)) throw new Error(`Could not inline ${name}`)
    next = next.replace(pattern, `<style>\n${css}\n</style>`)
  }
  return next
}

async function finishPage(html) {
  let next = portfolioMenu(stripHtmlComments(html))
  next = await inlineStyles(next)
  if (/<!--|TODO\(/.test(next)) throw new Error('A dev comment survived into published HTML.')
  return next
}

// Require a fresh output directory so no stale or unrelated files can be published.
const projects = loadProjects(root, { drafts })
const portal = (await readFile(join(root, 'portal.html'), 'utf8')).replace('{{projects}}', () => renderHome(projects))
const homeHtml = await finishPage(applyHomeCounts(portal, await homeCounts(dist)))

await mkdir(output)
await mkdir(join(output, 'design'))
await Promise.all([
  ...publicDesign.map(name => cp(join(root, name), join(output, name), { recursive: true, filter: copyPublic })),
  writeFile(join(output, 'index.html'), homeHtml),
  cp(dist, join(output, 'automation'), {
    recursive: true,
    filter: path => path !== join(dist, '404.html') && copyPublic(path),
  }),
])

// Design: the index, and one page for each folder in projects/.
const shell = await readFile(join(root, 'privacy', 'index.html'), 'utf8')
await writeFile(join(output, 'design', 'index.html'), renderIndex(projects, shell))
for (const project of projects) {
  const folder = join(output, 'design', project.slug)
  await cp(join(root, 'projects', project.slug), folder, { recursive: true, filter: path => copyPublic(path) && basename(path) !== 'project.json' })
  const page = join(folder, 'index.html')
  if (!project.custom) {
    await writeFile(page, renderProject(projects, project, shell))
    continue
  }
  const html = await readFile(page, 'utf8')
  if (!html.includes('{{nextProject}}')) throw new Error(`projects/${project.slug}/index.html has no {{nextProject}} line, so visitors could not go on to the next project.`)
  await writeFile(page, html.replace('{{nextProject}}', () => nextProject(projects, project)))
}
console.log(`Design: ${projects.map(project => project.slug).join(', ')}`)

async function finishTree(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  for (const entry of entries) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'automation') continue
      await finishTree(path)
    } else if (entry.name.endsWith('.html')) {
      await writeFile(path, await finishPage(await readFile(path, 'utf8')))
    }
  }
}
await finishTree(output)

const sitemap = ['/', '/design/', ...projects.flatMap(project => project.enter ? [project.url, project.enter.url] : [project.url]), '/privacy/', '/automation/', '/automation/plugins/', '/automation/coverage/', '/automation/connect/']
for (const group of ['plugins']) {
  const directory = join(output, 'automation', group)
  const routes = (await readdir(directory, { withFileTypes: true })).filter(entry => entry.isDirectory())
  if (routes.length === 0) throw new Error(`Automation emitted no ${group} routes.`)
  sitemap.push(...routes.map(entry => `/automation/${group}/${entry.name}/`))
  console.log(`Mounted ${routes.length} Automation ${group} at /automation/${group}/`)
}

// The sitemap lists exactly the routes that were assembled, so it cannot drift from the build.
const urls = sitemap.map(path => `  <url><loc>https://architechdesign.in${path}</loc></url>`)
await writeFile(join(output, 'sitemap.xml'), ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n'))
console.log(`Wrote sitemap.xml with ${sitemap.length} URLs`)
