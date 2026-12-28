// 右下角共用聯絡按鈕：各頁都有，點開後列出信箱、LINE、Instagram 與聯絡表單，點了直接前往連結。
(() => {
  const LINKS = [
    { label: 'Email', href: 'mailto:yuqing.la14@nycu.edu.tw', icon: '<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11Zm2.2.4 6.8 5.2 6.8-5.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' },
    { label: 'LINE', href: 'https://lin.ee/7c4GCPZ', external: true, icon: '<path d="M12 3.5c-4.7 0-8.5 3-8.5 6.7 0 3.3 3 6 7 6.6.3.1.7.2.8.5.1.3 0 .7 0 1l-.1.8c0 .3-.2 1 .9.5s5.8-3.4 7.9-5.8c1.5-1.6 2.1-3.2 2.1-4.6 0-3.700-3.800-6.700-8.500-6.700Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
    { label: 'Instagram', href: 'https://www.instagram.com/sunny_00917?dlrf=MXdubW83d2swejkxdA%3D%3D&utm_source=qr', external: true, icon: '<rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="16.8" cy="7.2" r="1.1" fill="currentColor"/>' },
    { label: '聯絡表單', href: 'https://docs.google.com/forms/d/e/1FAIpQLSfVWkWDIlLq1k-1gvTJ2PdDZnfMWaX7makNi1rNTJEJUR9kBw/viewform?usp=dialog', external: true, icon: '<path d="M7 3.5h7.5L19 8v12.500H7V3.500Zm7 0V8.500h5M9.500 12.500h6M9.500 16h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' }
  ];
  const svg = (inner) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${inner}</svg>`;
  const root = document.createElement('div');
  root.className = 'contact-fab';
  root.innerHTML = `<div class="contact-fab-panel" id="contactFabPanel" hidden><p>想聊聊，或一起做點有趣的事？</p>${LINKS.map((l) => `<a href="${l.href.replace(/&/g, '&amp;')}"${l.external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${svg(l.icon)}<span>${l.label}</span></a>`).join('')}</div><button class="contact-fab-toggle" type="button" aria-expanded="false" aria-controls="contactFabPanel" aria-label="聯絡我">${svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.500 4v-4H6.500A2.500 2.500 0 0 1 4 13.500v-8Z" fill="currentColor"/>')}<span>聯絡我</span></button>`;
  document.body.append(root);
  const panel = root.querySelector('.contact-fab-panel');
  const toggle = root.querySelector('.contact-fab-toggle');
  const setOpen = (open) => { panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); };
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  document.addEventListener('click', (event) => { if (!root.contains(event.target)) setOpen(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { setOpen(false); toggle.focus(); } });
  // 首頁已經看到聯絡區塊時，浮動按鈕先收起來，避免重複。
  const contact = document.querySelector('#contact');
  if (contact && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { root.classList.toggle('is-away', entry.isIntersecting); if (entry.isIntersecting) setOpen(false); }, { threshold: 0.25 }).observe(contact);
  }
})();
