/* animasi untuk layout, tombol, dan dropdown di semua halaman */
(() => {
  const css = document.createElement('style')
  css.textContent = `
@keyframes uiUp{from{opacity:0;translate:0 14px}}
@keyframes uiPop{from{opacity:0;translate:0 12px;scale:.95}}
@keyframes uiFade{from{opacity:0}}
html .wrap>:not(.view),html .view.on>*,html main{animation:uiUp .45s cubic-bezier(.2,.8,.2,1) backwards}
html .wrap>:nth-child(2),html .view.on>:nth-child(2){animation-delay:.05s}
html .wrap>:nth-child(3),html .view.on>:nth-child(3){animation-delay:.1s}
html .wrap>:nth-child(4),html .view.on>:nth-child(4){animation-delay:.15s}
html .wrap>:nth-child(n+5),html .view.on>:nth-child(n+5){animation-delay:.2s}
html #nav{animation:uiUp .45s .15s backwards}
html #chatBox,html .cs{animation:uiPop .28s cubic-bezier(.2,.8,.2,1) backwards;transform-origin:bottom right}
html #csFab,html .fab{animation:uiPop .4s .2s backwards}
html #dlg{animation:uiFade .2s backwards}
html #priceRows>*,html .bub,html #users>*,html #threads>*,html #bcList>*,html #revs>*,html #homeList>*,html #hist>*{animation:uiUp .3s backwards}
html #nav button.on i{animation:uiPop .3s}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}`
  document.head.append(css)

  const calm = () => 'lite' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion:reduce)').matches

  /* tombol memantul saat ditekan */
  addEventListener('click', e => {
    const b = e.target.closest('button,a,label.cam')
    if (!b || b.disabled || calm()) return
    b.animate({ scale: ['1', '.92', '1.03', '1'] }, { duration: 320, easing: 'ease-out' })
  }, true)

  /* efek riak dari titik sentuh */
  addEventListener('pointerdown', e => {
    const b = e.target.closest('button')
    if (!b || b.disabled || b.id === 'csFab' || b.id === 'fab' || b.closest('#nav') || calm()) return
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height)
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative'
    b.style.overflow = 'hidden'
    const s = document.createElement('span')
    s.style.cssText = `position:absolute;border-radius:50%;background:currentColor;pointer-events:none;width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`
    b.append(s)
    s.animate({ scale: ['0', '2.5'], opacity: [.25, 0] }, { duration: 550, easing: 'ease-out' }).onfinish = () => s.remove()
  })

  /* dropdown (details): tinggi tidak dianimasikan supaya layout tidak dihitung ulang tiap frame, isinya saja yang muncul halus */
  function slide(d, open) {
    d.open = open
    if (!open) return
    ;[...d.children].filter(x => x.tagName !== 'SUMMARY').forEach(x =>
      x.animate([{ opacity: 0, translate: '0 -6px' }, { opacity: 1, translate: '0 0' }], { duration: 180, easing: 'ease-out' }))
  }
  addEventListener('click', e => {
    const head = e.target.closest('summary')
    if (!head || calm()) return
    e.preventDefault()
    const d = head.parentElement
    const open = !d.open
    if (open && d.dataset.group) document.querySelectorAll(`details[data-group="${d.dataset.group}"][open]`).forEach(x => { if (x !== d) slide(x, false) })
    slide(d, open)
  })
})()

// gulir halus dari JavaScript tidak bisa dimatikan lewat CSS
window.gerak = () => document.documentElement.hasAttribute('data-lite') ? 'instant' : 'smooth'

/* mode ringan untuk HP lambat: tanpa animasi, transisi, bayangan, dan latar kotak-kotak */
;(() => {
  try { if (localStorage.getItem('am-lite')) document.documentElement.setAttribute('data-lite', '') } catch {}
  const css = document.createElement('style')
  css.textContent = `
:root[data-lite] *,:root[data-lite] *::before,:root[data-lite] *::after{animation:none!important;transition:none!important;box-shadow:none!important;scroll-behavior:auto!important}
:root[data-lite] body{background-image:none!important}
:root[data-lite] :is(button,.stat,.item):is(:hover,:active){transform:none!important;scale:none!important;translate:none!important}
:root[data-lite] .wrap>.head{box-shadow:0 -30px 0 var(--bg)!important}
:root[data-lite] .genlog li.run::before,:root[data-lite] .spin,:root[data-lite] button.primary:disabled::before{animation:spin .8s linear infinite!important}`
  document.head.append(css)
})()

