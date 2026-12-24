// Design projects. Each folder in projects/ holds a project.json, and this file turns them into
// the index at /design/ and the project pages at /design/<slug>/.
// A folder that also holds index.html keeps that hand-made page; only its place on the index and
// its next-project link are generated. The fields are described in docs/design-projects.md.
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const SITE = 'https://architechdesign.in'
const VERSION = 'p16'

const esc = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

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
    if (project.enter) {
      if (!project.enter.label || !project.enter.path) fail(project, '"enter" needs "path" (a folder inside the project) and "label"')
      if (!existsSync(join(base, slug, project.enter.path, 'index.html'))) fail(project, `"enter" points to ${project.enter.path}, which has no index.html`)
      project.enter.url = project.url + project.enter.path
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
function walk(project, { plan, stops, upright = false, frame }, link = false, grow = link) {
  if (!plan || !stops?.length) fail(project, 'a "walk" needs "plan" and "stops"')
  const views = stops.map((stop, i) => `<div class="walk-view" data-stop="${i}"${i ? ' hidden' : ''}>${picture(project, stop, upright ? '(max-width: 900px) 92vw, 46vw' : '(max-width: 900px) 133vw, 74vw')}</div>`).join('\n          ')
  const dots = stops.map((stop, i) => `<button type="button" class="walk-dot" tabindex="-1" data-stop="${i}" style="--u:${stop.x};--v:${stop.y};--turn:${stop.facing ?? 0}deg"${i ? '' : ' data-on'}></button>`).join('')
  const names = stops.map((stop, i) => `<button type="button" data-stop="${i}" aria-pressed="${i === 0}">${esc(stop.label)}</button>`).join('\n          ')
  const tag = link ? `a class="walk-stage" href="${project.url}"${grow ? ` ${grows(project)}` : ''}` : 'div class="walk-stage"'
  return `<div class="walk${upright ? ' walk-upright' : ''}" data-walk${frame ? ` style="--frame:${frame.join(' / ')}"` : ''}>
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
// A project can hold a place to walk through in 3D. The link to it stands beside the link to the project.
const enter = (project, name) => project.enter ? `<a class="${name}" href="${project.enter.url}">${esc(project.enter.label)}</a>` : ''
// Two local Tabler outlines clarify the destination; the visible words remain the labels.
// Tabler Icons v3.59.0, MIT, Paweł Kuna. Full notice: docs/licenses/tabler-icons.txt.
const TABLER_NOTICE = "MIT License\n\nCopyright (c) 2020-2026 Paweł Kuna\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n"
const indexIcon = name => `<svg class="index-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${name === 'walk'
  ? '<path d="M11 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M7 21l3 -4"/><path d="M16 21l-2 -4l-3 -3l1 -6"/><path d="M6 12l2 -3l4 -1l3 3l3 1"/>'
  : '<path d="M5 12l14 0"/><path d="M13 18l6 -6"/><path d="M13 6l6 6"/>'}</svg>`
const words = project => `<p class="show-kind">${esc(project.kind)}, ${esc(project.place)}</p>
          <p class="show-summary">${esc(project.summary)}</p>
          <p class="show-actions"><a class="show-open" href="${project.url}">${esc(project.open ?? 'Open the project')}${indexIcon('arrow')}</a>${project.enter ? `<a class="show-enter" href="${project.enter.url}">${indexIcon('walk')}${esc(project.enter.label)}</a>` : ''}</p>`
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
      <div class="index-study">
        <div class="index-study-head"><h3>Views from the plan</h3><p>Choose where to stand</p></div>
        ${walk(project, project.display, true, false)}
      </div>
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
      ${head(project)}
      ${pictures.map((item, i) => `<figure class="trio-${i + 1}"><a href="${project.url}" tabindex="-1" aria-hidden="true"${i ? '' : ` ${grows(project)}`}>${picture(project, item, i === 2 ? FULL : '(max-width: 860px) 92vw, (min-width: 1520px) 688px, 46vw', eager && !i)}</a><figcaption>${esc(item.alt)}</figcaption></figure>`).join('\n      ')}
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
        ${projects.map(project => `<li><a href="${project.url}"><span class="work-preview" aria-hidden="true">${picture(project, project.hero, '72px')}</span><span class="work-project-label"><strong>${esc(project.title)}</strong><span class="work-project-meta">${esc(project.kind)}, ${esc(project.place)}</span></span>${indexIcon('arrow')}</a></li>`).join('\n        ')}
      </ul>
    </header>
    ${shown.map((project, i) => displays[project.display.type](project, i === 0)).join('\n    ')}${more}
    <p class="work-note">${note}</p>
    <template id="tabler-icons-license">${esc(TABLER_NOTICE)}</template>
  </main>`
  const lead = `/img/${projects[0].slug}/share-1200x630.jpg`
  return page(shell, {
    path: '/design/',
    title: 'Design projects · Navneet Singh, architect',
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

/* ---------- Home: the first six projects. "home" in project.json names another picture than the main one ---------- */

export function renderHome(projects) {
  return `<ul class="shown">
        ${projects.slice(0, 6).map(project => `<li><a href="${project.url}">
          <div class="shown-picture" ${grows(project)}>${picture(project, project.home ?? project.hero, '(max-width: 860px) 130vw, 80vw')}</div>
          <h3>${esc(project.title)}</h3>
          <p>${esc(project.kind)}, ${esc(project.place)}</p>
        </a>${enter(project, 'shown-enter')}</li>`).join('\n        ')}
      </ul>`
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
  const sections = ids(project.page?.blocks ?? [])
  const tile = (view, sizes, eager) => {
    const to = view.to && anchor(view.to)
    if (to && !sections.includes(to)) fail(project, `hero picture "${view.image}" links "to" "${view.to}", which is not a chapter or heading on the page`)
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

function film(project, block) {
  if (!block.film) return ''
  const src = `/img/${project.slug}/${block.film}.mp4`
  if (!existsSync(join(project.root, src))) fail(project, `${src} is missing`)
  return `<video data-film="${src}" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"></video>`
}

const blocks = {
  // The way into the project's own 3D page. "film" is a short silent film of it, /img/<slug>/<film>.mp4, shown over the picture when it is on screen.
  enter: (project, block) => `<a class="pj-enter" href="${project.enter.url}">${picture(project, block, FULL)}${film(project, block)}<span>${esc(project.enter.label)}</span></a>
      <p class="pj-enter-text">${esc(block.text)}</p>`,
  // Pictures in reading order. "half": true puts two side by side.
  pictures: (project, block) => block.items.map(item => `<figure class="${item.half ? 'pj-half' : 'pj-full'}">
        ${picture(project, item, item.half ? HALF : FULL)}
        ${caption(item)}
      </figure>`).join('\n      '),
  // Small pictures. "mosaic": true sets them close together, with the names on the pictures and those marked "big" twice as large.
  grid: (project, block) => `<ul class="pj-grid${block.mosaic ? ' pj-mosaic' : ''}">
        ${block.items.map(item => `<li${item.big ? ' class="is-big"' : ''}><figure>${picture(project, item, !block.mosaic ? THIRD : item.big ? '(max-width: 800px) 92vw, 33vw' : '(max-width: 800px) 46vw, 17vw')}${item.title ? `<figcaption>${esc(item.title)}</figcaption>` : ''}</figure></li>`).join('\n        ')}
      </ul>`,
  steps: (project, block) => `<ol class="pj-steps">
        ${block.items.map(item => `<li><figure>${picture(project, item, '(max-width: 800px) 92vw, 30vw')}<figcaption><strong>${esc(item.title)}</strong><span>${esc(item.text)}</span></figcaption></figure></li>`).join('\n        ')}
      </ol>`,
  // Before and after in one frame, with a line to pull across. "pairs" puts several side by side, each { before, after, title, text }.
  compare: (project, block) => (block.pairs ?? [block]).map(({ before, after, ...pair }) => {
    const half = !!block.pairs, size = half ? HALF : FULL
    const box = `<div class="pj-compare" data-compare>
        ${picture(project, after, size)}
        <div class="pj-before">${picture(project, before, size)}</div>
        <input type="range" min="0" max="100" value="50" aria-label="Compare ${esc(before.label)} with ${esc(after.label)}">
        <span class="pj-tag">${esc(before.label)}</span><span class="pj-tag pj-tag-r">${esc(after.label)}</span>
      </div>`
    if (!half && pair.plan) {
      const figures = [
        { ...pair.plan, step: 'Plan' },
        { ...before, step: 'Model', title: 'Base render', text: 'The model from the nave, looking west towards the organ.' },
        { ...after, step: 'Render', title: 'Finished with AI', text: 'The same viewpoint after AI finishing. A visualisation, not a photograph.' },
      ]
      return `<div class="pj-stages" data-project-stages>
        <div class="pj-stage-controls" role="group" aria-label="Great organ: choose a stage" hidden>
          ${figures.map(({ step }, i) => `<button type="button" aria-controls="${anchor(pair.anchor ?? pair.heading)}-stage-${i}" aria-pressed="${i === 0}"><span aria-hidden="true">0${i + 1}</span>${step}</button>`).join('')}
        </div>
        ${figures.map((frame, i) => `<figure id="${anchor(pair.anchor ?? pair.heading)}-stage-${i}" class="pj-stage">
          <div class="pj-stage-media">${i === 0 ? `<div class="pj-stage-plan">${picture(project, frame, FULL)}
            <svg viewBox="0 0 900 375" aria-hidden="true" focusable="false"><path d="M202 187H89m0 0 21-13m-21 13 21 13" vector-effect="non-scaling-stroke"/></svg>
          </div>` : picture(project, frame, FULL)}</div>
          <figcaption><strong>${esc(frame.title)}</strong><span>${esc(frame.text)}</span></figcaption>
        </figure>`).join('')}
        <details class="pj-stage-compare" hidden>
          <summary>Compare with a slider</summary>
          ${box}
        </details>
      </div>`
    }
    return half ? `<figure class="pj-half">${box}${caption(pair)}</figure>` : box
  }).join('\n      '),
  walk: (project, block) => walk(project, block),
  // A picture with points to open. "views" are chosen by name, like "switch": each has its "image", "ratio" and "points".
  // A point: "x" and "y" (0..1 across and down the picture), "title", "text", and optionally "image" + "alt" (a small picture)
  // and "link" { "label", "url" }. "dots": true draws the points of a view without numbers.
  spots: (project, block) => {
    const id = `spots-${block.heading ? anchor(block.heading) : 'x'}`
    return `<figure class="pj-full pj-spots" data-spots>
        ${block.views.length < 2 ? '' : `<div class="walk-names" role="group" aria-label="${esc(block.heading)}: choose a view">
          ${block.views.map((view, i) => `<button type="button" data-view="${i}" aria-pressed="${i === 0}">${esc(view.label)}</button>`).join('\n          ')}
        </div>`}
        ${block.views.map((view, v) => {
          const [w, h] = view.ratio
          if (!view.points?.length) fail(project, `spots view "${view.label}" has no "points"`)
          return `<div class="spots-view${view.drawing ? ' spots-drawing' : ''}" data-view="${v}"${v ? ' hidden' : ''}>
          <div class="spots-frame" style="--frame:${w} / ${h};--r:${+(w / h).toFixed(4)}">
            ${picture(project, view, FULL)}
            ${view.points.map((p, i) => {
              if (!(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) fail(project, `spots point "${p.title}" needs "x" and "y" between 0 and 1`)
              if (!p.title || !p.text) fail(project, 'a spots point needs "title" and "text"')
              return `<button type="button" class="spot${view.dots ? ' spot-dot' : ''}" style="--x:${p.x};--y:${p.y}" aria-expanded="false" aria-controls="${id}-${v}-${i}"><span aria-hidden="true">${view.dots ? '' : i + 1}</span><span class="sr">${esc(p.title)}</span></button>`
            }).join('\n            ')}
          </div>
          ${view.points.map((p, i) => `<div class="spots-card" id="${id}-${v}-${i}" role="region" aria-label="${esc(p.title)}" hidden>
            ${p.image ? picture(project, p, '280px') : ''}<h3>${esc(p.title)}</h3><p>${esc(p.text)}</p>${p.link ? `<a href="${esc(p.link.url)}">${esc(p.link.label)}</a>` : ''}
            <button type="button" class="spots-close" aria-label="Close">×</button>
          </div>`).join('\n          ')}
        </div>`
        }).join('\n        ')}
        ${caption(block)}
      </figure>`
  },
  // One picture at a time in a fixed frame, chosen by name: a set of drawings, or the stages of one view.
  // "sets" holds one or more frames; "half": true puts two side by side.
  switch: (project, block) => block.sets.map(set => {
    const [w, h] = set.ratio
    return `<figure class="${set.half ? 'pj-half' : 'pj-full'}">
        <div class="walk walk-only${set.drawing ? ' walk-drawing' : ''}" data-walk style="--frame:${w} / ${h}">
          <div class="walk-stage">
            ${set.items.map((item, i) => `<div class="walk-view" data-stop="${i}"${i ? ' hidden' : ''}>${picture(project, item, set.half ? HALF : FULL)}</div>`).join('\n            ')}
          </div>
          ${set.items.length < 2 ? '' : `<div class="walk-names" role="group" aria-label="${esc(set.title ?? block.heading)}: choose a picture">
            ${set.items.map((item, i) => `<button type="button" data-stop="${i}" aria-pressed="${i === 0}">${esc(item.label)}</button>`).join('\n            ')}
          </div>`}
        </div>
        ${caption(set)}
      </figure>`
  }).join('\n      '),
  // A model to turn by hand: "frames" pictures, /img/<slug>/<image>-00.webp and on, one full turn. The range input is the control.
  // "beside" is a picture next to it.
  turn: (project, block) => {
    const base = `/img/${project.slug}/${block.image}-`
    for (let i = 0; i < block.frames; i++) if (!existsSync(join(project.root, `${base}${String(i).padStart(2, '0')}.webp`))) fail(project, `${base}${String(i).padStart(2, '0')}.webp is missing`)
    const [w, h] = webpSize(join(project.root, `${base}00.webp`))
    const turn = `<div class="pj-turn" data-turn="${base}" data-frames="${block.frames}" style="--frame:${w} / ${h}">
        <img src="${base}00.webp" width="${w}" height="${h}" alt="${esc(block.alt)}" loading="lazy" decoding="async">
        <input type="range" min="0" max="${block.frames - 1}" value="0" step="1" aria-label="Turn the model" hidden>
        <p aria-hidden="true" hidden>Drag to turn</p>
      </div>`
    return block.beside ? `<figure class="pj-half">${turn}${caption(block)}</figure>
      <figure class="pj-half">${picture(project, block.beside, HALF)}${caption(block.beside)}</figure>` : turn
  },
  // One view of a place, built up layer by layer. Same camera for every picture.
  layers: (project, block) => `<div class="pj-layers" data-walk data-build style="--frame:${(block.ratio ?? [16, 9]).join(' / ')}">
        <div class="walk-stage">
          ${block.items.map((item, i) => `<div class="walk-view" data-stop="${i}"${i ? ' hidden' : ''}>${picture(project, item, FULL)}</div>`).join('\n          ')}
        </div>
        <div class="walk-names" role="group" aria-label="${esc(block.heading)}: choose a layer">
          ${block.items.map((item, i) => `<button type="button" data-stop="${i}" aria-pressed="${i === 0}"><strong>${esc(item.label)}</strong><span>${esc(item.text)}</span></button>`).join('\n          ')}
        </div>
      </div>`,
  // A long section over its plan. Pulling the line through both changes the cross-section beside them.
  // "from" and "to" are the places of the first and last cross-section, as shares of the long section's width.
  cut: (project, block) => {
    const base = `/img/${project.slug}/${block.across}-`
    const at = i => `${base}${String(i).padStart(2, '0')}.webp`
    for (let i = 0; i < block.frames; i++) if (!existsSync(join(project.root, at(i)))) fail(project, `${at(i)} is missing`)
    const start = block.start ?? 0
    const [w, h] = webpSize(join(project.root, at(start)))
    const place = block.places.findLast(item => item.frame <= start)
    return `<div class="pj-cut" data-cut="${base}" data-frames="${block.frames}" data-places="${esc(JSON.stringify(block.places))}" style="--from:${block.from};--to:${block.to};--cut:${start / (block.frames - 1)}">
        <div class="cut-pull">
          ${picture(project, block.section, '(max-width: 800px) 92vw, 62vw')}
          ${picture(project, block.plan, '(max-width: 800px) 92vw, 62vw')}
          <i class="cut-line" aria-hidden="true"></i>
          <input type="range" min="0" max="${block.frames - 1}" value="${start}" step="1" aria-label="Move the cut from west to east" aria-valuetext="${esc(place.label)}" hidden>
        </div>
        <img class="cut-across" src="${at(start)}" width="${w}" height="${h}" alt="${esc(block.acrossAlt)}" loading="lazy" decoding="async">
        <div class="cut-places" role="group" aria-label="Choose where to cut">
          ${block.places.map(item => `<button type="button" data-frame="${item.frame}" aria-pressed="${item === place}">${esc(item.label)}</button>`).join('\n          ')}
        </div>
        <div class="cut-words"><h3>${esc(place.label)}</h3><p>${esc(place.text)}</p></div>
      </div>`
  },
  // Drawings with marked places; a mark shows the picture taken there. All drawings of a block share one scale.
  // "wide": true puts the picture in full width under the drawing and its names. "facing" on a mark adds the direction of view.
  marks: (project, block) => `<div class="pj-marks${block.wide ? ' marks-wide' : ''}" data-marks>
        ${block.sheets.length < 2 ? '' : `<div class="marks-tabs" role="group" aria-label="${esc(block.heading)}: choose a drawing">
          ${block.sheets.map((sheet, i) => `<button type="button" data-sheet="${i}" aria-pressed="${i === 0}">${esc(sheet.label)}</button>`).join('\n          ')}
        </div>`}
        ${block.sheets.map((sheet, i) => `<div class="marks-sheet" data-walk${i ? ' hidden' : ''}>
          <div class="marks-drawing" style="--frame:${block.ratio.join(' / ')}"><div style="aspect-ratio:${sheet.ratio.join(' / ')}">
            ${picture(project, sheet, block.wide ? FULL : '(max-width: 900px) 92vw, 56vw')}
            ${sheet.spots.map((spot, n) => `<button type="button" class="walk-dot${spot.facing === undefined ? '' : ' is-facing'}" data-stop="${n}" aria-label="${esc(spot.title)}" style="--u:${spot.x};--v:${spot.y}${spot.facing === undefined ? '' : `;--turn:${spot.facing}deg`}"${n ? '' : ' data-on'}></button>`).join('')}
          </div></div>
          <div class="marks-views">
            ${sheet.spots.map((spot, n) => `<figure class="walk-view" data-stop="${n}"${n ? ' hidden' : ''}>${picture(project, spot, block.wide ? FULL : HALF)}<figcaption><h3>${esc(spot.title)}</h3><p>${esc(spot.text)}</p></figcaption></figure>`).join('\n            ')}
          </div>
          <div class="walk-names" role="group" aria-label="Choose a place on the drawing"${sheet.spots.length < 2 ? ' hidden' : ''}>
            ${sheet.spots.map((spot, n) => `<button type="button" data-stop="${n}" aria-pressed="${n === 0}">${esc(spot.label ?? spot.title)}</button>`).join('\n            ')}
          </div>
        </div>`).join('\n        ')}
      </div>`,
  // A building that grows while the visitor scrolls: "frames" pictures, /img/<slug>/<image>-<nn>-<width>.webp in two widths, on a dark full-width stage.
  // "stages" are the dates: "from" is the share of the scroll at which each begins. "tops" holds one [metres, x, y] per frame, the highest point and where it is in the picture.
  rise: (project, block) => {
    const at = (i, width) => `/img/${project.slug}/${block.image}-${String(i).padStart(2, '0')}-${width}.webp`
    const [small, large] = block.widths
    for (let i = 0; i < block.frames; i++) for (const width of block.widths) if (!existsSync(join(project.root, at(i, width)))) fail(project, `${at(i, width)} is missing`)
    if (block.tops.length !== block.frames) fail(project, '"tops" needs one entry for each frame')
    const last = at(block.frames - 1, large)
    const [w, h] = webpSize(join(project.root, last))
    return `<div class="rise" data-rise="/img/${project.slug}/${block.image}-" data-frames="${block.frames}" data-widths="${small},${large}" data-tops="${esc(JSON.stringify(block.tops))}" style="--wide:${w};--tall:${h}">
        <div class="rise-stage">
          <div class="rise-figure"><div class="rise-frame">
            <img src="${last}" srcset="${at(block.frames - 1, small)} ${small}w, ${last} ${large}w" sizes="(max-width: 860px) 92vw, 50vw" width="${w}" height="${h}" alt="${esc(block.alt)}" loading="lazy" decoding="async">
            <p class="rise-top" aria-hidden="true" hidden><b></b></p>
          </div></div>
          <div class="rise-copy">
            <h2>${esc(block.title)}</h2>
            <ol class="rise-words">
              ${block.stages.map(stage => `<li data-from="${stage.from}"><strong>${esc(stage.year)}</strong><h3>${esc(stage.title)}</h3><p>${esc(stage.text)}</p></li>`).join('\n              ')}
            </ol>
          </div>
          <div class="rise-years" role="group" aria-label="Go to a year" hidden>
            ${block.stages.map((stage, i) => `<button type="button" data-stage="${i}">${esc(stage.short ?? stage.year)}</button>`).join('\n            ')}
          </div>
        </div>
      </div>`
  },
  // A building whose parts lift off one another: "frames" pictures from whole to apart, /img/<slug>/<image>-<nn>-<width>.webp in two widths.
  // "parts" are named beside it and, those with x and y (per cent), on the last picture. "lost" is the last picture once more, with only some parts in colour.
  apart: (project, block) => {
    const base = `/img/${project.slug}/${block.image}-`
    const [small, large] = block.widths
    const at = (i, width) => `${base}${String(i).padStart(2, '0')}-${width}.webp`
    for (let i = 0; i < block.frames; i++) for (const width of block.widths) if (!existsSync(join(project.root, at(i, width)))) fail(project, `${at(i, width)} is missing`)
    const last = at(block.frames - 1, large)
    const [w, h] = webpSize(join(project.root, last))
    return `<div class="pj-apart" data-apart="${base}" data-frames="${block.frames}" data-widths="${small},${large}" style="--wide:${w};--tall:${h}">
        <div class="apart-words">
          <h2>${esc(block.title)}</h2>
          <p class="apart-intro">${esc(block.text)}</p>
          <dl>
            ${block.parts.map(part => `<div${part.lost ? ' class="is-lost"' : ''}><dt>${esc(part.label)}</dt><dd>${esc(part.text)}</dd></div>`).join('\n            ')}
          </dl>
        </div>
        <div class="apart-view">
          <div class="apart-frame">
            <img src="${last}" srcset="${at(block.frames - 1, small)} ${small}w, ${last} ${large}w" sizes="(max-width: 900px) 92vw, 50vw" width="${w}" height="${h}" alt="${esc(block.alt)}" loading="lazy" decoding="async">
            ${picture(project, { ...block.lost, alt: ' ' }, '(max-width: 900px) 92vw, 50vw').replace('alt=" "', 'alt=""').replace('<img ', '<img class="apart-lost" ')}
            ${block.parts.filter(part => part.x !== undefined).map(part => `<span class="apart-name" aria-hidden="true" style="--x:${part.x};--y:${part.y}">${esc(part.label)}</span>`).join('')}
          </div>
          <div class="apart-hand" hidden>
            <label><span>Together</span><input type="range" min="0" max="1000" value="1000" step="1" aria-label="Lift the parts of the building off one another"><span>Apart</span></label>
            <button type="button" aria-pressed="false">${esc(block.lost.label)}</button>
          </div>
        </div>
      </div>`
  },
  text: (project, block) => `<div class="pj-text">${block.paragraphs.map(text => `<p>${esc(text)}</p>`).join('')}</div>`,
}

// The opening when "hero" has "light": the title stands on the picture, and the light in it moves from "morning" to "evening".
// All three pictures are the same view. The range input is the hour.
function lightOpening(project, lead) {
  const { morning, evening } = project.hero.light
  return `<header class="pj-light" data-light style="--hour:0">
      <figure class="pj-light-view" ${grows(project)}>
        ${picture(project, project.hero, '(max-width: 800px) 160vw, 100vw', true)}
        <div class="pj-morning" aria-hidden="true">${picture(project, { ...morning, alt: ' ' }, '(max-width: 800px) 160vw, 100vw').replace('alt=" "', 'alt=""')}</div>
        <div class="pj-evening" aria-hidden="true">${picture(project, { ...evening, alt: ' ' }, '(max-width: 800px) 160vw, 100vw').replace('alt=" "', 'alt=""')}</div>
      </figure>
      <div class="pj-light-copy">
        <p class="pj-kind">${esc(project.kind)}, ${esc(project.place)}</p>
        <h1>${esc(project.title)}</h1>
        <div><p class="pj-lead">${esc(lead ?? project.summary)}</p>${enter(project, 'show-open')}</div>
      </div>
      <label class="pj-hour" hidden><span>${esc(morning.label)}</span><input type="range" min="-100" max="100" value="0" step="1" aria-label="Time of day, from morning to evening"><span>${esc(evening.label)}</span></label>
    </header>`
}

// The opening when "hero" has "front": the title stands in the sky, behind the building. "front" is the building once more without its sky,
// cut from x to x + width (shares of the picture), from the top. "lines" is the title in its lines. "views" are links to two chapters.
function coverOpening(project, lead) {
  const { front, views = [] } = project.hero
  if (front.lines.join(' ') !== project.title) fail(project, 'hero "front" needs "lines" that make up the title')
  const sections = ids(project.page?.blocks ?? [])
  return `<header class="pj-cover">
      <div class="cover-view"><div class="cover-frame" ${grows(project)}>
        ${picture(project, project.hero, '(max-width: 900px) 240vw, 100vw', true)}
        <h1>${front.lines.map(line => `<span>${esc(line)}</span>`).join(' ')}</h1>
        <div class="cover-front" style="left:${front.x * 100}%;width:${front.width * 100}%">${picture(project, { ...front, alt: ' ' }, '(max-width: 900px) 115vw, 48vw', true).replace('alt=" "', 'alt=""')}</div>
      </div></div>
      <div class="cover-foot">
        <div><p class="pj-kind">${esc(project.kind)}, ${esc(project.place)}</p><p class="pj-lead">${esc(lead ?? project.summary)}</p></div>
        ${enter(project, 'show-open')}
        ${views.map(view => {
          const to = anchor(view.to)
          if (!sections.includes(to)) fail(project, `hero picture "${view.image}" links "to" "${view.to}", which is not a chapter or heading on the page`)
          return `<a class="cover-way" href="#${to}">${picture(project, view, '(max-width: 900px) 46vw, 16vw')}<span>${esc(view.label)}</span></a>`
        }).join('\n        ')}
      </div>
    </header>`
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

const anchor = name => name.normalize('NFD').replace(/[^\w ]/g, '').trim().toLowerCase().replace(/ +/g, '-')
// Every chapter ("nav") and headed section can be linked to. A chapter's name wins, and no id is used twice.
const ids = list => {
  const taken = new Set(list.filter(block => block.nav).map(block => anchor(block.nav)))
  return list.map(block => {
    if (block.nav) return anchor(block.nav)
    const id = (block.anchor || block.heading) && anchor(block.anchor || block.heading)
    if (!id || taken.has(id)) return ''
    taken.add(id)
    return id
  })
}

export function renderProject(projects, project, shell) {
  const { lead, facts = [], blocks: list = [], note, metaTitle, description } = project.page
  const named = ids(list)
  const groups = list.map((block, i) => {
    if (!Object.hasOwn(blocks, block.type ?? '')) fail(project, `block "${block.type}" is not one of ${Object.keys(blocks).join(', ')}`)
    const id = named[i] ? ` id="${named[i]}"` : ''
    return `
    <section class="pj-group${block.sub ? ' pj-sub' : ''}${block.type === 'rise' ? ' pj-bleed' : ''}"${id}>
      ${block.heading ? `<${block.sub ? 'h3' : 'h2'}>${esc(block.heading)}</${block.sub ? 'h3' : 'h2'}>\n      ` : ''}${block.intro ? `<p class="pj-intro">${esc(block.intro)}</p>\n      ` : ''}${blocks[block.type](project, block)}
    </section>`
  }).join('')
  // Blocks with "nav" are the chapters of a long page; their names stand under the facts.
  const chapters = list.filter(block => block.nav)
  const contents = chapters.length ? `
    <nav class="pj-contents" aria-label="On this page">
      ${chapters.map(block => `<a href="#${anchor(block.nav)}">${esc(block.nav)}</a>`).join('\n      ')}
    </nav>` : ''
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
    version: list.some(block => block.type === 'compare' && block.plan) ? 'p16-organ1' : VERSION,
    title: metaTitle ?? `${project.title}, ${project.kind} · Navneet Singh`,
    description: description ?? project.summary,
    share,
    shareAlt: project.hero.alt,
    data: ld([work, crumbs([['Home', '/'], ['Design', '/design/'], [project.title, project.url]])]),
    main: `  <main class="pj${style ? ' pj-themed' : ''}" id="main" tabindex="-1"${style ? ` style="${style}"` : ''}>
    ${project.hero.light ? lightOpening(project, lead) : project.hero.front ? coverOpening(project, lead) : `<header class="pj-head">
      <p class="pj-kind">${esc(project.kind)}, ${esc(project.place)}</p>
      <h1>${esc(project.title)}</h1>
      <div><p class="pj-lead">${esc(lead ?? project.summary)}</p>${enter(project, 'show-open')}</div>
    </header>
    ${hero(project)}`}
    <dl class="pj-facts">
      ${facts.map(([name, value]) => `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('\n      ')}
    </dl>${contents}${groups}${note ? `
    <section class="pj-note">
      <h2>${esc(note.heading)}</h2>
      ${note.paragraphs.map(line => `<p>${esc(line)}</p>`).join('\n      ')}
    </section>` : ''}
    ${nextProject(projects, project)}
  </main>`,
  })
}

/* ---------- the frame: header and footer are those of privacy/index.html ---------- */

function page(shell, { path, title, description, share, shareAlt, main, script = '', data = '', version = VERSION }) {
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
  html = swap(html, / {2}<link rel="stylesheet" href="\/fonts\.css/, `  <link rel="stylesheet" href="/projects.css?v=${version}">
  <link rel="stylesheet" href="/next-project.css?v=${VERSION}">
  <link rel="stylesheet" href="/fonts.css`)
  html = swap(html, / {2}<main class="plain"[\s\S]*?<\/main>/, main)
  html = swap(html, /<span class="ax-mobile-section">Privacy<\/span>/, '<span class="ax-mobile-section">Design</span>')
  html = swap(html, /<\/head>/, `  <script src="/projects.js?v=${version}" defer></script>\n</head>`)
  return html.replaceAll('<a href="/design/" data-division="design">', `<a href="/design/" data-division="design" aria-current="${path === '/design/' ? 'page' : 'true'}">`)
}
