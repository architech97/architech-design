/**
 * Liquid Glass trial for the Sagrada Família page only.
 *
 * Source copied verbatim from https://github.com/bilalgursen/liquid-glass
 * commit 81a9f3aa223391c22fc56289734bfc2e73143d9c (MIT). The files under
 * src/components/liquid-glass/ are not modified. Colour, corners and timing
 * come from documented props and from host.css.
 *
 * If this script never runs, or WebGL2 is missing, the page's own controls stay.
 */
import { createRoot, type Root } from 'react-dom/client'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import './styles.css'
import './host.css'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function webgl2(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    return Boolean(gl)
  } catch {
    return false
  }
}

function HeaderPill() {
  const slot = useState<HTMLDivElement | null>(null)
  const setSlot = slot[1]
  const slotEl = slot[0]
  const [bar, setBar] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const node = document.querySelector<HTMLElement>('.ax-header > .ax-bar')
    if (!node || !slotEl) return
    slotEl.appendChild(node)
    setBar(node)
    document.documentElement.dataset.glassHeader = ''
    return () => {
      delete document.documentElement.dataset.glassHeader
      const header = document.querySelector('.ax-header')
      const dialog = header?.querySelector('dialog')
      if (header && node.isConnected) header.insertBefore(node, dialog ?? null)
    }
  }, [slotEl])

  return (
    <GlassCard className="glass-header-card w-full rounded-[30px] max-[720px]:rounded-[26px]" tint={0.86} blur={14}>
      <div ref={setSlot} />
      {bar ? createPortal(<MenuButton />, bar) : null}
    </GlassCard>
  )
}

function MenuButton() {
  const real = document.querySelector<HTMLButtonElement>('.ax-menu-toggle')
  const [open, setOpen] = useState(real?.getAttribute('aria-expanded') === 'true')

  useLayoutEffect(() => {
    if (!real) return
    const sync = () => setOpen(real.getAttribute('aria-expanded') === 'true')
    const observer = new MutationObserver(sync)
    observer.observe(real, { attributes: true, attributeFilter: ['aria-expanded'] })
    const redirect = () => {
      if (document.activeElement === real) document.getElementById('glass-menu-button')?.focus()
    }
    real.addEventListener('focus', redirect)
    return () => {
      observer.disconnect()
      real.removeEventListener('focus', redirect)
    }
  }, [real])

  if (!real) return null
  const icon = real.querySelector('svg')
  return (
    <GlassButton
      id="glass-menu-button"
      className="glass-menu-btn rounded-[22px]"
      aria-label={real.getAttribute('aria-label') ?? 'Open menu'}
      aria-expanded={open}
      aria-controls="site-menu"
      pull={false}
      tint={0.72}
      onClick={() => real.click()}
    >
      {icon ? <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon.outerHTML }} /> : null}
    </GlassButton>
  )
}

function ChapterTabs({ nav }: { nav: HTMLElement }) {
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
  const options = links.map((link) => ({ value: link.hash.slice(1), label: link.textContent?.trim() ?? '' }))
  const [value, setValue] = useState<string | null>(location.hash.slice(1) || options[0]?.value || null)

  useLayoutEffect(() => {
    document.documentElement.dataset.glassChapters = ''
    const sections = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
      .map((link) => document.getElementById(link.hash.slice(1)))
      .filter((section): section is HTMLElement => section !== null)
    const spy = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (hit?.target.id) setValue(hit.target.id)
      },
      { rootMargin: '-30% 0px -55% 0px', threshold: [0.1, 0.25, 0.5] },
    )
    sections.forEach((section) => spy.observe(section))
    return () => {
      delete document.documentElement.dataset.glassChapters
      spy.disconnect()
    }
  }, [nav])

  return (
    <GlassTabs
      aria-label="On this page"
      size="lg"
      value={value}
      highlightClassName="bg-white"
      onValueChange={(next) => {
        setValue(next)
        const section = document.getElementById(next)
        if (!section) return
        if (location.hash !== `#${next}`) history.replaceState(null, '', `#${next}`)
        section.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' })
      }}
      options={options}
    />
  )
}

function HourSlider({ morning, evening }: { morning: string; evening: string }) {
  const input = document.querySelector<HTMLInputElement>('.pj-hour input')
  const host = input?.closest<HTMLElement>('[data-light]')
  const [value, setValue] = useState(() => Number(input?.value ?? 0))

  useLayoutEffect(() => {
    if (!input || !host) return
    document.documentElement.dataset.glassHour = ''
    const read = () => setValue(Number(input.value))
    const observer = new MutationObserver(read)
    observer.observe(host, { attributes: true, attributeFilter: ['style'] })
    input.addEventListener('input', read)
    return () => {
      delete document.documentElement.dataset.glassHour
      observer.disconnect()
      input.removeEventListener('input', read)
    }
  }, [input, host])

  if (!input) return null
  return (
    <div className="glass-hour-row">
      <span aria-hidden="true">{morning}</span>
      <div className="glass-hour">
        <RangeSlider
          label={input.getAttribute('aria-label') ?? 'Time of day'}
          showValue={false}
          theme="dark"
          size="md"
          min={Number(input.min)}
          max={Number(input.max)}
          step={Number(input.step) || 1}
          value={value}
          color="#b98d5c"
          onChange={(next) => {
            setValue(next)
            input.value = String(Math.round(next))
            input.dispatchEvent(new Event('input', { bubbles: true }))
          }}
        />
      </div>
      <span aria-hidden="true">{evening}</span>
    </div>
  )
}

function mount(host: Element, node: ReactNode): Root {
  const root = createRoot(host)
  root.render(node)
  return root
}

function boot() {
  if (!webgl2()) return
  const header = document.querySelector('.ax-header')
  const chapters = document.querySelector<HTMLElement>('.pj-contents')
  const hour = document.querySelector('.pj-hour')
  if (header) {
    const holder = document.createElement('div')
    holder.className = 'glass-header-root'
    header.prepend(holder)
    mount(holder, <HeaderPill />)
  }
  if (chapters) {
    const holder = document.createElement('div')
    holder.className = 'glass-chapters'
    chapters.before(holder)
    mount(holder, <ChapterTabs nav={chapters} />)
  }
  if (hour) {
    const label = hour
    const morning = label.querySelector('span')?.textContent ?? 'Morning'
    const evening = label.querySelector('span:last-of-type')?.textContent ?? 'Evening'
    const holder = document.createElement('div')
    label.after(holder)
    mount(holder, <HourSlider morning={morning} evening={evening} />)
  }
}

if (location.pathname.replace(/\/$/, '').endsWith('/design/sagrada-familia')) boot()
