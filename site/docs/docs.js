// Copy buttons for the docs code blocks. The page works without this file.
// On compact screens the on-page nav starts closed so the hero stays in view.

const pageNav = document.querySelector('details.mobile-nav')
if (pageNav) {
  const compactNav = window.matchMedia('(max-width: 900px)')
  const syncPageNav = () => {
    pageNav.open = !compactNav.matches
  }
  syncPageNav()
  compactNav.addEventListener('change', syncPageNav)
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
      if (status) status.textContent = 'Clipboard blocked. Select the code and copy it manually.'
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
