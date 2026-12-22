// 纸间官网 · 交互脚本（零依赖、零外部请求；仅在 http(s) 下读取同源 beta.json）
(() => {
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]

  /* ---------- 顶部导航 ---------- */
  const navLinks = $('#navLinks')
  const navToggle = $('#navToggle')
  navToggle?.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open')
    navToggle.setAttribute('aria-expanded', String(open))
  })
  $$('#navLinks a').forEach(a =>
    a.addEventListener('click', () => {
      navLinks.classList.remove('open')
      navToggle?.setAttribute('aria-expanded', 'false')
    })
  )

  /* ---------- 首屏界面切换 ---------- */
  const shots = $$('#deviceScreen .shot')
  const tabs = $$('.device-tabs button')
  const showShot = key => {
    shots.forEach(img => img.classList.toggle('on', img.dataset.key === key))
    tabs.forEach(btn => btn.setAttribute('aria-selected', String(btn.dataset.shot === key)))
  }
  tabs.forEach(btn => btn.addEventListener('click', () => showShot(btn.dataset.shot)))
  // 自动轮播，鼠标进入或用户点过一次后停止
  let auto = 0
  const sequence = tabs.map(b => b.dataset.shot)
  let autoTimer = setInterval(() => {
    auto = (auto + 1) % sequence.length
    showShot(sequence[auto])
  }, 4200)
  const stopAuto = () => { clearInterval(autoTimer); autoTimer = 0 }
  tabs.forEach(btn => btn.addEventListener('click', stopAuto, { once: true }))
  $('.device')?.addEventListener('pointerenter', stopAuto, { once: true })
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) stopAuto()

  /* ---------- 提示条 ---------- */
  const toast = $('#toast')
  let toastTimer = 0
  const say = text => {
    toast.textContent = text
    toast.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200)
  }

  /* ---------- 复制 ---------- */
  $$('.copy-btn[data-copy]').forEach(btn =>
    btn.addEventListener('click', async () => {
      const target = $(btn.dataset.copy)
      const text = (target?.textContent || '').trim()
      if (!text) return
      let ok = false
      try {
        await navigator.clipboard.writeText(text)
        ok = true
      } catch {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.cssText = 'position:fixed;left:-9999px'
        document.body.append(ta)
        ta.select()
        ok = document.execCommand('copy')
        ta.remove()
      }
      const label = btn.textContent
      btn.textContent = ok ? '已复制' : '复制失败'
      btn.classList.toggle('done', ok)
      setTimeout(() => { btn.textContent = label; btn.classList.remove('done') }, 1600)
      say(ok ? '已复制：' + text.slice(0, 48) + (text.length > 48 ? '…' : '') : '复制失败，请手动选中复制')
    })
  )

  /* ---------- 图片放大 ---------- */
  const zoom = $('#zoom'), zoomImg = $('#zoomImg')
  const closeZoom = () => { zoom.classList.remove('show'); document.documentElement.style.overflow = '' }
  $$('.zoomable').forEach(img =>
    img.addEventListener('click', () => {
      zoomImg.src = img.currentSrc || img.src
      zoomImg.alt = img.alt || ''
      zoom.classList.add('show')
      document.documentElement.style.overflow = 'hidden'
      $('#zoomClose').focus()
    })
  )
  $('#zoomClose')?.addEventListener('click', closeZoom)
  zoom?.addEventListener('click', e => { if (e.target === zoom) closeZoom() })
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeZoom() })

  /* ---------- 滚动出现 ---------- */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      entries => entries.forEach(entry => {
        if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target) }
      }),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.06 }
    )
    $$('.reveal').forEach(el => io.observe(el))
    // 首屏内的元素立即显示
    $$('.hero .reveal').forEach(el => el.classList.add('in'))
  } else {
    $$('.reveal').forEach(el => el.classList.add('in'))
  }

  /* ---------- 回到顶部 ---------- */
  const toTop = $('#toTop')
  const onScroll = () => toTop.classList.toggle('show', window.scrollY > 560)
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
  toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }))

  /* ---------- 设备识别 ---------- */
  const ua = navigator.userAgent || ''
  const isAndroid = /Android/i.test(ua)
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  const isWindows = /Windows/i.test(ua)
  const isWeChat = /MicroMessenger/i.test(ua)
  const isQQ = /QQ\/|MQQBrowser/i.test(ua)
  const tip = $('#deviceTip'), tipText = $('#deviceTipText')

  const highlight = (apk, pc) => {
    $('#cardApk')?.classList.toggle('primary', apk)
    $('#cardPc')?.classList.toggle('primary', pc)
  }
  if (isAndroid) {
    highlight(true, false)
    tipText.innerHTML = '检测到你正在用 Android 设备访问，建议直接下载 <b>Android 安装包</b>。'
    tip.classList.add('show')
  } else if (isIOS) {
    highlight(false, false)
    tipText.innerHTML = '当前没有 iOS 版本。iPhone / iPad 可以先下载 <b>电脑版单文件网页</b>，但它无法在 iOS 浏览器里像 App 一样安装。'
    tip.classList.add('show')
  } else if (isWindows || /Macintosh|X11|Linux/i.test(ua)) {
    highlight(false, true)
    tipText.innerHTML = '检测到你在电脑上访问：先用 <b>电脑版单文件网页</b> 立刻体验，需要平板手写时再装 Android 安装包。'
    tip.classList.add('show')
  }
  if (isWeChat || isQQ) {
    tipText.innerHTML = '当前在' + (isWeChat ? '微信' : 'QQ') + '内置浏览器里，<b>APK 可能无法下载</b>：请点右上角 ⋯ 选择“在浏览器打开”，或复制下载地址到系统浏览器。'
    tip.classList.add('show')
  }

  /* ---------- 域名无关：按当前访问地址修正 canonical / 官网网址 / 二维码 ---------- */
  const here = location.origin + location.pathname.replace(/index\.html$/, '')
  const canonical = document.querySelector('link[rel=canonical]')
  if (canonical) canonical.href = here
  const ogUrl = document.querySelector('meta[property="og:url"]')
  if (ogUrl) ogUrl.content = here
  const siteUrlEl = $('#siteUrl')
  if (siteUrlEl) siteUrlEl.textContent = here
  const apkLink = $('a[href$=".apk"]')
  const apkAbs = apkLink ? new URL(apkLink.getAttribute('href'), here).href : ''
  const apkUrlText = $('#apkUrlText')
  if (apkUrlText && apkAbs) apkUrlText.textContent = apkAbs
  if (typeof window.makeQrSvgDataUrl === 'function') {
    try {
      if (apkAbs) {
        const q = window.makeQrSvgDataUrl(apkAbs, { quiet: 3 })
        $('#heroQr').src = q
        const qrPanel = $('#siteQr')
        if (qrPanel) qrPanel.src = window.makeQrSvgDataUrl(here, { quiet: 3 })
      }
    } catch (e) { /* 地址过长等异常时保留构建好的静态二维码 */ }
  }

  /* ---------- 读取同源版本接口，提示是否有更新 ---------- */
  const baked = document.body.dataset.version || ''
  if (/^https?:$/.test(location.protocol)) {
    fetch('beta.json', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(json => {
        if (!json || !json.versionName) return
        window.__beta = json
        const latest = String(json.versionName)
        const newer = compareVersion(latest, baked) > 0
        if (newer) {
          const box = $('#deviceTip')
          $('#deviceTipText').innerHTML = '官网已发布 <b>v' + escapeHtml(latest) + '</b>，本页信息可能滞后，<a href="#download">前往下载中心</a>。'
          box.classList.add('show')
        }
      })
      .catch(() => {})
  }
  function compareVersion(a, b) {
    const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number)
    for (let i = 0; i < 3; i++) {
      const d = (pa[i] || 0) - (pb[i] || 0)
      if (d) return d
    }
    return 0
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  }
})()
