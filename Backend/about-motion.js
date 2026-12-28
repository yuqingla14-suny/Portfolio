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

// 宇宙入口轉場：點擊關於我的照片時，人像被吸進去、星空從照片位置擴散，再前往作品宇宙。
(() => {
  const portals = document.querySelectorAll('.portrait-portal, [data-universe-entry]');
  if (!portals.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  portals.forEach((portal) => portal.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const box = portal.querySelector('img')?.getBoundingClientRect() || portal.getBoundingClientRect();
    const warp = document.createElement('div');
    warp.className = 'portal-warp';
    warp.style.setProperty('--x', `${Math.round(box.left + box.width / 2)}px`);
    warp.style.setProperty('--y', `${Math.round(box.top + box.height / 2)}px`);
    portal.closest('.portrait-wrap')?.classList.add('is-entering');
    document.body.append(warp);
    if (typeof window.gtag === 'function') window.gtag('event', 'enter_universe', { link_target: portal.getAttribute('href'), entry: portal.matches('[data-universe-entry]') ? 'button' : 'portrait' });
    setTimeout(() => { window.location.href = portal.href; }, 820);
  }));
  // 從宇宙按上一頁回來時（bfcache），清掉轉場畫面。
  window.addEventListener('pageshow', () => {
    document.querySelectorAll('.portal-warp').forEach((warp) => warp.remove());
    document.querySelector('.portrait-wrap')?.classList.remove('is-entering');
  });
})();
