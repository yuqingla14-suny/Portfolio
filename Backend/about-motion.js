// 關於我 hashtag 貼紙動畫：文字區進場後，hashtag 依序「啪」地貼上。
// 使用者開啟「減少動態效果」時不啟用，保留原本靜態版面。
(() => {
  const section = document.querySelector('.about-section');
  const copy = section?.querySelector('.about-copy');
  if (!copy || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  section.classList.add('about-motion');

  // 等原本的捲動進場程式替文字區加上 is-scroll-animated 後，再播放貼紙動畫。
  const show = () => section.classList.add('about-copy-shown');
  if (copy.classList.contains('is-scroll-animated')) { show(); return; }
  const observer = new MutationObserver(() => {
    if (!copy.classList.contains('is-scroll-animated')) return;
    observer.disconnect();
    show();
  });
  observer.observe(copy, { attributes: true, attributeFilter: ['class'] });
})();

// 關於我的照片：標籤一開始縮在身體中央（停留 3 秒沒點會自動彈出），滑鼠碰到身體出現「點擊」，點下去五個標籤依序噴到各自的位置；再點一次收回去。
// 偏好「減少動態效果」時，標籤直接全部顯示，不做這個互動。星星不參與，一直停在原位。
(() => {
  const wrap = document.querySelector('.portrait-wrap');
  const trigger = wrap?.querySelector('.portrait-trigger');
  if (!wrap || !trigger || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { trigger?.setAttribute('tabindex', '-1'); return; }
  const labels = () => [...wrap.querySelectorAll('.portrait-label:not([hidden])')];
  // 量每個標籤現在的位置，算出「縮回身體中央」要位移多少（用 offset 系列，不受進場縮放動畫影響）。
  const place = () => {
    const cx = wrap.offsetWidth / 2;
    const cy = wrap.offsetHeight * 0.62;
    labels().forEach((label, index) => {
      label.style.setProperty('--dx', `${Math.round(cx - (label.offsetLeft + label.offsetWidth / 2))}px`);
      label.style.setProperty('--dy', `${Math.round(cy - (label.offsetTop + label.offsetHeight / 2))}px`);
      label.style.setProperty('--delay', `${(index * 0.07).toFixed(2)}s`);
    });
  };
  wrap.classList.add('is-collapsed');
  trigger.setAttribute('aria-expanded', 'false');
  place();
  window.addEventListener('resize', place);
  document.fonts?.ready.then(place);
  let timer;
  let autoTimer;
  const setOpen = (opening, byUser) => {
    place();
    wrap.classList.add('is-animating');
    void wrap.offsetWidth;
    wrap.classList.toggle('is-collapsed', !opening);
    trigger.setAttribute('aria-expanded', String(opening));
    trigger.setAttribute('aria-label', opening ? '再點一次，讓標籤收回去' : '點我，讓標籤跳出來');
    window.clearTimeout(timer);
    timer = window.setTimeout(() => wrap.classList.remove('is-animating'), 1200);
    if (byUser && opening && typeof window.gtag === 'function') window.gtag('event', 'portrait_burst');
  };
  trigger.addEventListener('click', () => {
    window.clearTimeout(autoTimer);
    setOpen(wrap.classList.contains('is-collapsed'), true);
  });
  // 停留 3 秒沒點擊的話，標籤自動彈出；之後仍可自己點來收合、再展開。
  autoTimer = window.setTimeout(() => { if (wrap.classList.contains('is-collapsed')) setOpen(true, false); }, 3000);
})();

// 宇宙入口轉場：點「玩作品沙拉碗」按鈕時，星空從按鈕位置擴散，再前往作品宇宙。
(() => {
  const portals = document.querySelectorAll('[data-universe-entry]');
  if (!portals.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  portals.forEach((portal) => portal.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const box = portal.getBoundingClientRect();
    const warp = document.createElement('div');
    warp.className = 'portal-warp';
    warp.style.setProperty('--x', `${Math.round(box.left + box.width / 2)}px`);
    warp.style.setProperty('--y', `${Math.round(box.top + box.height / 2)}px`);
    document.body.append(warp);
    if (typeof window.gtag === 'function') window.gtag('event', 'enter_universe', { link_target: portal.getAttribute('href'), entry: 'button' });
    setTimeout(() => { window.location.href = portal.href; }, 820);
  }));
  // 從宇宙按上一頁回來時（bfcache），清掉轉場畫面。
  window.addEventListener('pageshow', () => document.querySelectorAll('.portal-warp').forEach((warp) => warp.remove()));
})();
