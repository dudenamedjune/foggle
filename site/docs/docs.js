// Copy buttons for the docs code blocks. The page works without this file.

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
