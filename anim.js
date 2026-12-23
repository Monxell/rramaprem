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

  /* dropdown (details): buka dan tutup meluncur */
  const running = new WeakMap()
  function slide(d, open) {
    const head = d.querySelector('summary')
    const from = d.offsetHeight
    running.get(d)?.cancel()
    d.open = true
    const style = getComputedStyle(d)
    const frame = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
    const to = open ? d.offsetHeight : head.offsetHeight + frame
    d.style.overflow = 'hidden'
    d.classList.toggle('closing', !open)
    // isi dropdown memudar sambil turun saat dibuka, kebalikannya saat ditutup
    const inner = [...d.children].filter(x => x !== head)
    inner.forEach(x => {
      x.getAnimations().forEach(n => n.cancel())
      const hide = { opacity: 0, translate: '0 -10px' }, show = { opacity: 1, translate: '0 0' }
      x.animate(open ? [hide, show] : [show, hide], { duration: open ? 360 : 220, easing: 'ease-out', fill: open ? 'none' : 'forwards' })
    })
    const a = d.animate({ height: [from + 'px', to + 'px'] }, { duration: 360, easing: 'cubic-bezier(.32,.72,0,1)' })
    running.set(d, a)
    a.onfinish = () => { d.open = open; d.style.overflow = ''; d.classList.remove('closing'); running.delete(d); if (!open) inner.forEach(x => x.getAnimations().forEach(n => n.cancel())) }
  }
  addEventListener('click', e => {
    const head = e.target.closest('summary')
    if (!head || calm()) return
    e.preventDefault()
    const d = head.parentElement
    const open = !d.open || d.classList.contains('closing')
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

/* scroll reveal: kartu muncul tiap kali digulir ke bawah */
addEventListener('DOMContentLoaded', () => {
  if ('lite' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion:reduce)').matches || !('IntersectionObserver' in window)) return
  const css = document.createElement('style')
  css.textContent = '.sr{transition:opacity .6s ease,transform .7s cubic-bezier(.2,.9,.25,1.15)!important}.sr.sr-off{opacity:0;transform:translateY(48px) scale(.94);transition:none!important}.tscr .sr{opacity:1!important;transform:none!important}'
  document.head.append(css)
  // muncul: elemen masuk layar
  const show = new IntersectionObserver(list => {
    list.filter(x => x.isIntersecting).forEach((x, i) => {
      x.target.style.transitionDelay = i * 90 + 'ms' // yang muncul bareng dibuat bergiliran
      x.target.classList.remove('sr-off')
    })
  }, { rootMargin: '0px 0px -40px 0px' })
  // siap lagi: elemen sudah sepenuhnya di bawah layar (digulir balik ke atas)
  const arm = new IntersectionObserver(list => list.forEach(x => {
    const r = x.boundingClientRect
    if (!x.isIntersecting && r.height && r.top >= innerHeight) x.target.classList.add('sr', 'sr-off')
  }))
  document.querySelectorAll('.wrap .card:not(.head), .wrap .stat').forEach(el => { arm.observe(el); show.observe(el) })
})
