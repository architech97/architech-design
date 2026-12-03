// Design projects. Each folder in projects/ holds a project.json, and this file turns them into
// the index at /design/ and the project pages at /design/<slug>/.
// A folder that also holds index.html keeps that hand-made page; only its place on the index and
// its next-project link are generated. The fields are described in docs/design-projects.md.
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const SITE = 'https://architechdesign.in'
const VERSION = 'p3'

const esc = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// "South and east" becomes "south-and-east": the id of a page section, so it can be linked to.
const anchor = text => String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Structured data for search engines. "<" is escaped so the JSON can never close its script tag.
const ld = graph => `  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>
`
const crumbs = list => ({
  '@type': 'BreadcrumbList',
  itemListElement: list.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })),
})
const AUTHOR = { '@type': 'Person', name: 'Navneet Singh', jobTitle: 'Architect', url: `${SITE}/#about` }

function fail(project, message) { throw new Error(`projects/${project.slug}/project.json: ${message}`) }

export function loadProjects(root, { drafts = false } = {}) {
  const base = join(root, 'projects')
  const projects = []
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const slug = entry.name
    const file = join(base, slug, 'project.json')
    if (!existsSync(file)) throw new Error(`projects/${slug} has no project.json`)
    let data
    try { data = JSON.parse(readFileSync(file, 'utf8')) } catch (error) { fail({ slug }, error.message) }
    if (data.draft && !drafts) { console.log(`Design: ${slug} is a draft and is not published`); continue }
    if (!data.draft && JSON.stringify(data).includes('Fill in:')) fail({ slug }, 'a "Fill in:" line is left')
    const project = { ...data, slug, root, url: `/design/${slug}/`, custom: existsSync(join(base, slug, 'index.html')) }
    for (const key of ['title', 'place', 'kind', 'summary', 'hero']) if (!project[key]) fail(project, `"${key}" is missing`)
    if (!project.custom && !project.page) fail(project, 'it needs a "page" section or its own index.html')
    for (const [name, value] of Object.entries(project.theme ?? {})) {
      if (!['background', 'text', 'accent'].includes(name) || !/^#[0-9a-f]{6}$/i.test(value)) fail(project, 'theme takes background, text and accent, each a colour such as "#f3eee6"')
    }
    projects.push(project)
  }
  return projects.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title))
}

/* ---------- pictures ---------- */

function webpSize(file) {
  const b = Buffer.alloc(30)
  const fd = openSync(file, 'r')
  readSync(fd, b, 0, 30, 0)
  closeSync(fd)
  const kind = b.toString('latin1', 12, 16)
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >>> 14) & 0x3fff)] }
  throw new Error(`${file} is not a WebP file`)
}

// Finds every exported width: "nave" is /img/<slug>/nave-<width>.webp, "/img/x" is /img/x-<width>.webp.
function picture(project, item, sizes, eager = false) {
  if (!item?.image) fail(project, 'a picture has no "image" name')
  if (!item.alt) fail(project, `picture "${item.image}" needs "alt": one sentence that says what it shows`)
  const path = item.image.startsWith('/') ? item.image : `/img/${project.slug}/${item.image}`
  const cut = path.lastIndexOf('/')
  const dir = join(project.root, path.slice(0, cut))
  const name = path.slice(cut + 1)
  const files = existsSync(dir) ? readdirSync(dir) : []
  const widths = type => files
    .map(file => file.startsWith(`${name}-`) && file.endsWith(type) ? file.slice(name.length + 1, -type.length) : '')
    .filter(text => /^\d+$/.test(text)).map(Number).sort((a, b) => a - b)
  const webp = widths('.webp')
  if (!webp.length) fail(project, `picture ${path}-<width>.webp was not found`)
  const avif = widths('.avif')
  const main = webp.filter(width => width <= 1600).pop() ?? webp[0]
  const [w, h] = webpSize(join(dir, `${name}-${main}.webp`))
  const set = (list, type) => list.map(width => `${path}-${width}${type} ${width}w`).join(', ')
  const img = `<img src="${path}-${main}.webp" srcset="${set(webp, '.webp')}" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(item.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
  return avif.length ? `<picture><source type="image/avif" srcset="${set(avif, '.avif')}" sizes="${sizes}">${img}</picture>` : img
}

const FULL = '(max-width: 1500px) 92vw, 1400px'
const HALF = '(max-width: 800px) 92vw, 46vw'
const THIRD = '(max-width: 800px) 45vw, 30vw'

// The picture with this name on one page grows into the picture with the same name on the next.
const grows = project => `style="view-transition-name: project-${project.slug}"`

// Views of a building and the plan that shows where each was seen from. Used on the index and inside pages.
function walk(project, { plan, stops }, link = false, grow = link) {
  if (!plan || !stops?.length) fail(project, 'a "walk" needs "plan" and "stops"')
  const views = stops.map((stop, i) => `<div class="walk-view" data-stop="${i}"${i ? ' hidden' : ''}>${picture(project, stop, '(max-width: 900px) 133vw, 74vw')}</div>`).join('\n          ')
  const dots = stops.map((stop, i) => `<button type="button" class="walk-dot" tabindex="-1" data-stop="${i}" style="--u:${stop.x};--v:${stop.y};--turn:${stop.facing ?? 0}deg"${i ? '' : ' data-on'}></button>`).join('')
  const names = stops.map((stop, i) => `<button type="button" data-stop="${i}" aria-pressed="${i === 0}">${esc(stop.label)}</button>`).join('\n          ')
  const tag = link ? `a class="walk-stage" href="${project.url}"${grow ? ` ${grows(project)}` : ''}` : 'div class="walk-stage"'
  return `<div class="walk" data-walk>
        <${tag}>
          ${views}
        </${link ? 'a' : 'div'}>
        <div class="walk-plan" aria-hidden="true" style="--plan:${plan.ratio}">
          <img class="walk-wide" src="/img/${project.slug}/${plan.image}-wide.webp" alt="" loading="lazy" decoding="async">
          <img class="walk-tall" src="/img/${project.slug}/${plan.image}-tall.webp" alt="" loading="lazy" decoding="async">
          ${dots}
        </div>
        <div class="walk-names" role="group" aria-label="Choose where to stand">
          ${names}
        </div>
      </div>`
}

/* ---------- the index: how each project is shown ---------- */

const heading = project => `<h2><a href="${project.url}">${esc(project.title)}</a></h2>`
const words = project => `<p class="show-kind">${esc(project.kind)}, ${esc(project.place)}</p>
          <p>${esc(project.summary)}</p>
          <p><a class="show-open" href="${project.url}">${esc(project.open ?? 'Open the project')}</a></p>`
const head = project => `<div class="show-head">
        <div>${heading(project)}</div>
        <div>${words(project)}</div>
      </div>`

const displays = {
  // Two matching pictures, day and night: evening falls as the visitor scrolls.
  dusk: (project, eager) => `<section class="show show-dusk" id="${project.slug}" data-dusk>
      <a class="dusk-stage" href="${project.url}" tabindex="-1" aria-hidden="true" ${grows(project)}>
        ${picture(project, project.display.day, '100vw', eager)}
        <div class="dusk-night">${picture(project, project.display.night, '100vw')}</div>
      </a>
      ${head(project)}
    </section>`,

  // Stand at marked places on the plan and see the view from there.
  // As the first project it opens with its main picture across the screen.
  walk: (project, eager) => eager ? `<section class="show show-walk show-lead" id="${project.slug}">
      <div class="lead">
        <a class="dusk-stage" href="${project.url}" tabindex="-1" aria-hidden="true" ${grows(project)}>${picture(project, project.hero, '(max-aspect-ratio: 16/9) 165vh, 100vw', true)}</a>
        ${head(project)}
      </div>
      ${walk(project, project.display, true, false)}
    </section>` : `<section class="show show-walk" id="${project.slug}">
      ${head(project)}
      ${walk(project, project.display, true)}
    </section>`,

  // One large picture, the words below it.
  wide: (project, eager) => `<section class="show show-wide" id="${project.slug}">
      <a class="wide-stage" href="${project.url}" tabindex="-1" aria-hidden="true" ${grows(project)}>${picture(project, project.hero, FULL, eager)}</a>
      ${head(project)}
    </section>`,

  // One upright picture and two smaller ones: interiors, details, competition boards.
  trio: (project, eager) => {
    const pictures = project.display.pictures ?? []
    if (pictures.length !== 3) fail(project, 'display "trio" needs exactly three pictures')
    return `<section class="show show-trio" id="${project.slug}">
      <div class="trio-copy">${heading(project)}
          ${words(project)}</div>
      ${pictures.map((item, i) => `<a class="trio-${i + 1}" href="${project.url}" tabindex="-1" aria-hidden="true"${i ? '' : ` ${grows(project)}`}>${picture(project, item, HALF, eager && !i)}</a>`).join('\n      ')}
    </section>`
  },
}

const card = project => `<li><a href="${project.url}">
          <div ${grows(project)}>${picture(project, project.hero, '(max-width: 800px) 92vw, 30vw')}</div>
          <h3>${esc(project.title)}</h3>
          <p>${esc(project.kind)}, ${esc(project.place)}</p>
        </a></li>`

export function renderIndex(projects, shell) {
  if (!projects.length) throw new Error('There is no Design project to publish.')
  for (const project of projects) {
    const type = project.display?.type ?? 'card'
    if (type !== 'card' && !Object.hasOwn(displays, type)) fail(project, `display "${type}" is not one of ${Object.keys(displays).join(', ')}, card`)
  }
  const shown = projects.filter(project => Object.hasOwn(displays, project.display?.type ?? 'card'))
  const cards = projects.filter(project => !shown.includes(project))
  const more = cards.length ? `
    <section class="more" aria-labelledby="more-title">
      <h2 id="more-title">${shown.length ? 'More projects' : 'All projects'}</h2>
      <ul>
        ${cards.map(card).join('\n        ')}
      </ul>
    </section>` : ''
  const note = projects.some(project => project.photographs)
    ? 'Some projects show photographs. Each project page says which images are visualisations.'
    : 'Every image here is a visualisation made from a 3D model, not a photograph.'
  const main = `  <main class="work" id="main" tabindex="-1">
    <header class="work-head" id="projects">
      <div>
        <h1>Design projects</h1>
        <p>Open a project to see all of it, from the first drawing or model to the finished images.</p>
      </div>
      <ul>
        ${projects.map(project => `<li><a href="${project.url}"><strong>${esc(project.title)}</strong><span>${esc(project.kind)}</span></a></li>`).join('\n        ')}
      </ul>
    </header>
    ${shown.map((project, i) => displays[project.display.type](project, i === 0)).join('\n    ')}${more}
    <p class="work-note">${note}</p>
  </main>`
  const lead = `/img/${projects[0].slug}/share-1200x630.jpg`
  return page(shell, {
    path: '/design/',
    title: 'Design projects by Navneet Singh, architect · ArchiTECH',
    description: `Architecture and visualisation projects by Navneet Singh, architect in New Delhi: ${projects.slice(0, 4).map(project => project.title).join(', ')}.`,
    share: existsSync(join(projects[0].root, lead)) ? lead : '/img/design-share-1200x630.jpg',
    shareAlt: projects[0].hero.alt,
    main,
    data: ld([{
      '@type': 'CollectionPage',
      '@id': `${SITE}/design/`,
      name: 'Design projects by Navneet Singh',
      url: `${SITE}/design/`,
      author: AUTHOR,
      hasPart: projects.map(project => ({ '@type': 'CreativeWork', name: project.title, genre: project.kind, url: `${SITE}${project.url}` })),
    }, crumbs([['Home', '/'], ['Design', '/design/']])]),
    // The residence itself lived at /design/ until December 2026. Links to its sections still work.
    script: `  <script>
    if (['#hero', '#intro', '#project', '#case', '#house', '#dwelling', '#plans', '#light', '#reel', '#living', '#studio'].includes(location.hash)) {
      location.replace('/design/vasant-kunj/' + location.search + (location.hash === '#house' ? '#dwelling' : location.hash))
    }
  </script>
`,
  })
}

/* ---------- project pages ---------- */

// The opening picture. With "views", the main picture stands beside two more, such as the city
// round the building and its inside, each labelled and, with "to", linked to its section below.
function hero(project) {
  const main = project.hero
  const views = main.views ?? []
  if (!views.length) return `<figure class="pj-hero" ${grows(project)}>
      ${picture(project, main, '100vw', true)}
    </figure>`
  if (views.length !== 2) fail(project, 'hero "views" takes exactly two pictures, shown beside the main one')
  for (const view of [main, ...views]) if (!view.label) fail(project, `hero picture "${view.image}" needs a "label", such as "Interior"`)
  const sections = (project.page?.blocks ?? []).map(block => block.heading && anchor(block.heading)).filter(Boolean)
  const tile = (view, sizes, eager) => {
    const to = view.to && anchor(view.to)
    if (to && !sections.includes(to)) fail(project, `hero picture "${view.image}" links "to" "${view.to}", which is not a heading on the page`)
    const inner = `${picture(project, view, sizes, eager)}<span class="pj-view-tag">${esc(view.label)}</span>`
    return to ? `<a class="pj-view" href="#${to}">${inner}</a>` : `<div class="pj-view">${inner}</div>`
  }
  return `<figure class="pj-hero pj-views">
      <div class="pj-view pj-view-main" ${grows(project)}>${picture(project, main, '(max-width: 800px) 100vw, 67vw', true)}<span class="pj-view-tag">${esc(main.label)}</span></div>
      ${views.map(view => tile(view, '(max-width: 800px) 50vw, 33vw', false)).join('\n      ')}
    </figure>`
}

const caption = item => item.title || item.text
  ? `<figcaption>${item.title ? `<h3>${esc(item.title)}</h3>` : ''}${item.text ? `<p>${esc(item.text)}</p>` : ''}</figcaption>` : ''

const blocks = {
  // Pictures in reading order. "half": true puts two side by side.
  pictures: (project, block) => block.items.map(item => `<figure class="${item.half ? 'pj-half' : 'pj-full'}">
        ${picture(project, item, item.half ? HALF : FULL)}
        ${caption(item)}
      </figure>`).join('\n      '),
  grid: (project, block) => `<ul class="pj-grid">
        ${block.items.map(item => `<li><figure>${picture(project, item, THIRD)}${item.title ? `<figcaption>${esc(item.title)}</figcaption>` : ''}</figure></li>`).join('\n        ')}
      </ul>`,
  steps: (project, block) => `<ol class="pj-steps">
        ${block.items.map(item => `<li><figure>${picture(project, item, '(max-width: 800px) 92vw, 30vw')}<figcaption><strong>${esc(item.title)}</strong><span>${esc(item.text)}</span></figcaption></figure></li>`).join('\n        ')}
      </ol>`,
  compare: (project, { before, after }) => `<div class="pj-compare" data-compare>
        ${picture(project, after, FULL)}
        <div class="pj-before">${picture(project, before, FULL)}</div>
        <input type="range" min="0" max="100" value="50" aria-label="Compare ${esc(before.label)} with ${esc(after.label)}">
        <span class="pj-tag">${esc(before.label)}</span><span class="pj-tag pj-tag-r">${esc(after.label)}</span>
      </div>`,
  walk: (project, block) => walk(project, block),
  text: (project, block) => `<div class="pj-text">${block.paragraphs.map(text => `<p>${esc(text)}</p>`).join('')}</div>`,
}

export function nextProject(projects, project) {
  if (projects.length < 2) return ''
  const next = projects[(projects.indexOf(project) + 1) % projects.length]
  return `<nav class="next-project" aria-label="Other projects" data-theme="light">
      <a class="next-link" href="${next.url}">
        <div class="next-image" ${grows(next)}>${picture(next, next.hero, '(max-width: 800px) 92vw, 50vw')}</div>
        <div class="next-copy"><span>Next project</span><strong>${esc(next.title)}</strong><span>${esc(next.kind)}, ${esc(next.place)}</span></div>
      </a>
      <a class="next-all" href="/design/">All projects</a>
    </nav>`
}

export function renderProject(projects, project, shell) {
  const { lead, facts = [], blocks: list = [], note, metaTitle, description } = project.page
  const groups = list.map(block => {
    if (!Object.hasOwn(blocks, block.type ?? '')) fail(project, `block "${block.type}" is not one of ${Object.keys(blocks).join(', ')}`)
    return `
    <section class="pj-group"${block.heading ? ` id="${anchor(block.heading)}"` : ''}>
      ${block.heading ? `<h2>${esc(block.heading)}</h2>\n      ` : ''}${blocks[block.type](project, block)}
    </section>`
  }).join('')
  const { background, text, accent } = project.theme ?? {}
  const style = [background && `--paper:${background}`, text && `--ink:${text}`, accent && `--brass-ink:${accent}`].filter(Boolean).join(';')
  const share = `/img/${project.slug}/share-1200x630.jpg`
  if (!existsSync(join(project.root, share))) fail(project, `${share} is missing (the picture shown when someone shares the link)`)
  const work = {
    '@type': 'CreativeWork',
    '@id': `${SITE}${project.url}#work`,
    name: project.title,
    genre: project.kind,
    description: description ?? project.summary,
    url: `${SITE}${project.url}`,
    image: `${SITE}${share}`,
    contentLocation: { '@type': 'Place', name: project.place },
    creator: AUTHOR,
    isPartOf: { '@type': 'CollectionPage', '@id': `${SITE}/design/` },
  }
  return page(shell, {
    path: project.url,
    title: metaTitle ?? `${project.title}, ${project.kind} · ArchiTECH Design`,
    description: description ?? project.summary,
    share,
    shareAlt: project.hero.alt,
    script: ld([work, crumbs([['Home', '/'], ['Design', '/design/'], [project.title, project.url]])]),
    main: `  <main class="pj${style ? ' pj-themed' : ''}" id="main" tabindex="-1"${style ? ` style="${style}"` : ''}>
    <header class="pj-head">
      <p class="pj-kind">${esc(project.kind)}, ${esc(project.place)}</p>
      <h1>${esc(project.title)}</h1>
      <p class="pj-lead">${esc(lead ?? project.summary)}</p>
    </header>
    ${hero(project)}
    <dl class="pj-facts">
      ${facts.map(([name, value]) => `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('\n      ')}
    </dl>${groups}${note ? `
    <section class="pj-note">
      <h2>${esc(note.heading)}</h2>
      ${note.paragraphs.map(line => `<p>${esc(line)}</p>`).join('\n      ')}
    </section>` : ''}
    ${nextProject(projects, project)}
  </main>`,
  })
}

/* ---------- the frame: header and footer are those of privacy/index.html ---------- */

function page(shell, { path, title, description, share, shareAlt, main, script = '', data = '' }) {
  const swap = (html, pattern, value) => {
    if (!pattern.test(html)) throw new Error(`privacy/index.html no longer matches ${pattern}`)
    return html.replace(pattern, () => value)
  }
  const [t, d, a] = [title, description, shareAlt].map(esc)
  let html = swap(shell, / {2}<title>[\s\S]*?<link rel="icon" href="\/favicon\.ico"/, `  <title>${t}</title>
  <meta name="description" content="${d}">
  <link rel="canonical" href="${SITE}${path}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="ArchiTECH">
  <meta property="og:url" content="${SITE}${path}">
  <meta property="og:title" content="${t}">
  <meta property="og:description" content="${d}">
  <meta property="og:image" content="${SITE}${share}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${a}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${t}">
  <meta name="twitter:description" content="${d}">
  <meta name="twitter:image" content="${SITE}${share}">
  <meta name="twitter:image:alt" content="${a}">
${data}${script}  <link rel="icon" href="/favicon.ico"`)
  html = swap(html, / {2}<link rel="stylesheet" href="\/fonts\.css/, `  <link rel="stylesheet" href="/projects.css?v=${VERSION}">
  <link rel="stylesheet" href="/next-project.css?v=${VERSION}">
  <link rel="stylesheet" href="/fonts.css`)
  html = swap(html, / {2}<main class="plain"[\s\S]*?<\/main>/, main)
  html = swap(html, /<span class="ax-mobile-section">Privacy<\/span>/, '<span class="ax-mobile-section">Design</span>')
  html = swap(html, /<\/head>/, `  <script src="/projects.js?v=${VERSION}" defer></script>\n</head>`)
  return html.replaceAll('<a href="/design/" data-division="design">', `<a href="/design/" data-division="design" aria-current="${path === '/design/' ? 'page' : 'true'}">`)
}
