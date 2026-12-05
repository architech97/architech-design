/* A click on the email address copies it and says so in its place for a moment.
   If copying is not allowed, or without this script, the link opens the mail program as usual.
   A future form posts into #contact-form[data-form="unconfigured"]; nothing here submits. */
(() => {
  const write = async (value) => {
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(value); return true } catch { /* try the older way */ }
    }
    const field = document.createElement('textarea')
    field.value = value
    field.setAttribute('readonly', '')
    field.style.cssText = 'position:fixed;top:0;left:-999px'
    document.body.appendChild(field)
    field.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    field.remove()
    return ok
  }

  const live = document.createElement('span')
  live.setAttribute('role', 'status')
  live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap'
  document.body.appendChild(live)

  document.querySelectorAll('a[data-copy-email]').forEach((link) => {
    const address = link.dataset.copyEmail
    let timer = 0
    link.title = 'Click to copy'
    link.addEventListener('click', async (event) => {
      event.preventDefault()
      if (!await write(address)) { window.location.href = link.href; return }
      link.focus({ preventScroll: true })
      if (!timer) link.style.minWidth = `${link.getBoundingClientRect().width}px` // nothing beside it moves
      link.textContent = 'Copied'
      live.textContent = 'Email address copied'
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        link.textContent = address
        link.style.minWidth = ''
        live.textContent = ''
        timer = 0
      }, 1800)
    })
  })
})()
