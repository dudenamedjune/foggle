// Progressive enhancement only: the page is fully readable without this file.
// 1. Mobile navigation toggle (aria-expanded + .open, closes on link, Escape,
//    outside click and when the viewport grows past the mobile breakpoint).
// 2. Copy buttons for the command snippets.

const toggle = document.querySelector('.nav-toggle')
const mobileNav = document.getElementById('mobile-nav')

if (toggle && mobileNav) {
  const setOpen = (open, restoreFocus = false) => {
    mobileNav.classList.toggle('open', open)
    toggle.setAttribute('aria-expanded', String(open))
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
    if (!open && restoreFocus) toggle.focus()
  }

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true')
  })

  mobileNav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false)
  })

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false, true)
    }
  })

  document.addEventListener('click', (event) => {
    if (toggle.getAttribute('aria-expanded') !== 'true') return
    if (mobileNav.contains(event.target) || toggle.contains(event.target)) return
    setOpen(false)
  })

  const desktop = window.matchMedia('(min-width: 861px)')
  const onBreakpoint = (event) => {
    if (event.matches) setOpen(false)
  }
  if (desktop.addEventListener) desktop.addEventListener('change', onBreakpoint)
  else desktop.addListener(onBreakpoint)
}

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  // Fallback for contexts without the async clipboard API.
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '-1000px'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const copied = document.execCommand('copy')
  area.remove()
  if (!copied) throw new Error('clipboard unavailable')
}

for (const button of document.querySelectorAll('.copy-btn[data-copy]')) {
  const status = button.parentElement.querySelector('.copy-status')
  let timer
  button.addEventListener('click', async () => {
    const text = button.getAttribute('data-copy') || ''
    try {
      await copyText(text)
      if (status) status.textContent = 'Copied'
    } catch {
      if (status) status.textContent = 'Clipboard blocked. Select the command and copy it manually.'
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (status) status.textContent = ''
    }, 2600)
  })
}

const promptIdleLabel = 'Give this to your coding agent'
const promptCopiedLabel = 'Copied'
const promptCopiedMs = 2000
let promptResetTimer = 0

function setPromptCopied(button, copied) {
  button.classList.toggle('is-copied', copied)
  button.setAttribute('aria-label', copied ? promptCopiedLabel : promptIdleLabel)
}

function schedulePromptCopyReset(button) {
  window.clearTimeout(promptResetTimer)
  promptResetTimer = window.setTimeout(() => {
    setPromptCopied(button, false)
  }, promptCopiedMs)
}

async function copyPromptFromButton(button) {
  const prompt = button.getAttribute('data-copy-prompt')
  if (!prompt) return
  try {
    await copyText(prompt)
  } catch {
    return
  }
  setPromptCopied(button, true)
  schedulePromptCopyReset(button)
}

for (const button of document.querySelectorAll('[data-copy-prompt]')) {
  button.addEventListener('click', () => {
    void copyPromptFromButton(button)
  })
}
