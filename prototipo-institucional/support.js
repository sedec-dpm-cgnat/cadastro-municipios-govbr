(() => {
  const dialog = document.querySelector('#support-dialog')
  if (!dialog || typeof dialog.showModal !== 'function') return

  document.querySelectorAll('[data-open-support]').forEach((trigger) => {
    trigger.addEventListener('click', () => dialog.showModal())
  })

  document.querySelectorAll('[data-close-support]').forEach((trigger) => {
    trigger.addEventListener('click', () => dialog.close())
  })

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close()
  })
})()
