// Portfolio-only assembly enhancement. Shared chrome and Automation stay unchanged.
const sheet = '<link rel="stylesheet" href="/assets/portfolio-menu.css?v=drawer1">'
const closeIcon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6l-12 12"/><path d="M6 6l12 12"/></svg>'

export function portfolioMenu(html) {
  if (!html.includes('class="ax-mobile-menu"')) return html
  const next = html.replace(/<dialog\b[^>]*class="ax-mobile-menu"[^>]*>[\s\S]*?<\/dialog>/, markup => {
    let drawer = markup.replace('class="ax-mobile-menu"', 'class="ax-mobile-menu ax-portfolio-drawer" closedby="any"')
    drawer = drawer.replace(/(<button\b[^>]*class="ax-menu-close"[^>]*>)[\s\S]*?(<\/button>)/, (_, start, end) => start + closeIcon + end)
    drawer = drawer.replace(/(<a\b[^>]*aria-current="(page|true)"[^>]*>)([^<]+)(<\/a>)/g, (_, start, current, label, end) => `${start}<span>${label}</span><small class="ax-drawer-current">${current === 'page' ? 'Current page' : 'In Design'}</small>${end}`)
    return drawer.replace('</dialog>', '<p class="ax-drawer-signature"><span>Navneet Singh</span><small>Architect in New Delhi</small></p></dialog>')
  })
  return next.replace('</head>', sheet + '\n</head>')
}
