(() => {
  const pathname = location.pathname;
  const nested = pathname.includes('/projects/');
  const rootPrefix = nested ? '../' : '';
  const asset = (value) => /^(https?:|data:|\/)/.test(value || '') ? value : `${rootPrefix}${value || ''}`;
  // 首頁卡片用縮圖（images/thumbs/，約 900px，檔案小很多）；找不到縮圖或是 GIF、外部圖片時退回原圖。
  const thumbSrc = (value) => {
    if (!value || /^(https?:|data:|\/)/.test(value) || /\.gif$/i.test(value)) return asset(value);
    return `${rootPrefix}images/thumbs/${value.split('/').pop().replace(/\.[^.]*$/, '')}.webp`;
  };
  document.addEventListener('error', (event) => {
    const image = event.target;
    if (image.tagName !== 'IMG' || !image.dataset.full || image.dataset.fallback) return;
    image.dataset.fallback = '1';
    image.src = image.dataset.full;
  }, true);
  const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[char]);
  // 作品圖片：支援純路徑與「圖片＋說明」兩種格式。
  const imageEntry = (entry) => typeof entry === 'string' ? { image: entry, description: '' } : { image: entry?.image || '', description: (entry?.description || '').trim() };
  const safeExternalUrl = (value) => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  };
  // 影片連結：只接受 YouTube，並轉成可嵌入的 youtube-nocookie 網址；其他網址（含 javascript:）一律忽略。
  const youtubeEmbed = (value) => {
    let url;
    try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value || '') ? value : `https://${value || ''}`); } catch { return ''; }
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    const host = url.hostname.replace(/^(www\.|m\.)/, '');
    let id = '';
    if (host === 'youtu.be') id = url.pathname.slice(1);
    else if (['youtube.com', 'youtube-nocookie.com'].includes(host)) id = url.searchParams.get('v') || (url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/) || [])[1] || '';
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
  };
  const categoryNames = { video:'影片', photo:'照片', design:'平面設計', painting:'繪畫' };
  const textWithBreaks = (element, value) => {
    if (!element) return;
    element.replaceChildren();
    String(value || '').split('\n').forEach((line, index) => { if (index) element.append(document.createElement('br')); element.append(document.createTextNode(line)); });
  };
  async function loadContent() {
    // 後台 API 只存在於本機；線上網站直接讀資料檔，不必多等一次失敗的請求。
    if (['127.0.0.1', 'localhost'].includes(location.hostname)) {
      try {
        const response = await fetch('/api/content', { cache: 'no-store' });
        if (response.ok) return await response.json();
      } catch {}
    }
    // 頁面開頭已經提早發出的請求（見各頁 <head>），直接接手；失敗再走下面的一般流程。
    const early = window.__siteContent;
    window.__siteContent = null;
    if (early) {
      try {
        const response = await early;
        if (response && response.ok) return await response.json();
      } catch {}
    }
    // 直接用瀏覽器開檔案（file://）時，瀏覽器不允許讀本機 JSON，改讀線上那份（圖片仍用本機的）。
    const sources = location.protocol === 'file:'
      ? ['https://yuqingla14-suny.github.io/Portfolio/Backend/data/site-content.json']
      : [`${rootPrefix}Backend/data/site-content.json`];
    for (const url of sources) {
      try {
        const response = await fetch(url, { cache: 'no-cache' });
        if (response.ok) return await response.json();
      } catch {}
    }
    return null;
  }
  // hashtag 說明框：後台有填說明的 hashtag 會變成按鈕，點擊後在下方跳出小框；沒填說明的維持純文字。
  function renderHashtags(list, items) {
    list.innerHTML = items.map((entry, index) => {
      const text = typeof entry === 'string' ? entry : entry?.text || '';
      const note = typeof entry === 'string' ? '' : (entry?.note || '').trim();
      if (!note) return `<li># ${esc(text)}</li>`;
      return `<li class="has-note"><button class="hashtag-toggle" type="button" aria-expanded="false" aria-controls="hashtagNote${index}"># ${esc(text)}<span class="hashtag-icon" aria-hidden="true">＋</span></button><div class="hashtag-note" id="hashtagNote${index}" hidden>${esc(note)}</div></li>`;
    }).join('');
    const toggle = (item, open) => {
      item.classList.toggle('is-open', open);
      item.querySelector('.hashtag-toggle').setAttribute('aria-expanded', String(open));
      item.querySelector('.hashtag-note').hidden = !open;
    };
    const closeAll = (except) => list.querySelectorAll('.has-note.is-open').forEach((item) => { if (item !== except) toggle(item, false); });
    document.addEventListener('click', (event) => {
      const current = event.target.closest('.about-hashtags .has-note');
      closeAll(current);
      if (current && event.target.closest('.hashtag-toggle')) toggle(current, !current.classList.contains('is-open'));
    });
    document.addEventListener('keydown', (event) => {
      const opened = event.key === 'Escape' && list.querySelector('.has-note.is-open');
      if (!opened) return;
      toggle(opened, false);
      opened.querySelector('.hashtag-toggle').focus();
    });
  }
  // 我的工具與能力：依後台資料重建分組；有填說明的工具可點擊，小框從工具下方彈出（一次只開一個）。
  let toolboxReady = false;
  function renderToolbox(data) {
    const card = document.querySelector('.toolbox-card');
    if (!card || !data || !Array.isArray(data.groups)) return;
    const title = card.querySelector('#toolbox-title');
    if (title && data.title) title.textContent = data.title;
    card.querySelectorAll('.toolbox-group').forEach((group) => group.remove());
    const anchor = card.querySelector('.toolbox-form-row');
    let counter = 0;
    data.groups.forEach((group) => {
      const section = document.createElement('div');
      section.className = 'toolbox-group';
      const heading = document.createElement('h4');
      heading.textContent = group.title || '';
      heading.hidden = !group.title;
      const list = document.createElement('ul');
      list.className = 'toolbox-list';
      (group.tools || []).forEach((tool) => {
        const note = String(tool.note || '').trim();
        const li = document.createElement('li');
        if (!note) { li.textContent = tool.name; list.append(li); return; }
        counter += 1;
        li.className = 'has-note';
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'tool-toggle'; button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-controls', `toolNote${counter}`);
        button.append(document.createTextNode(tool.name));
        const icon = document.createElement('span'); icon.className = 'hashtag-icon'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = '＋';
        button.append(icon);
        const box = document.createElement('div');
        box.className = 'hashtag-note tool-note'; box.id = `toolNote${counter}`; box.hidden = true; box.textContent = note;
        li.append(button, box);
        list.append(li);
      });
      section.append(heading, list);
      card.insertBefore(section, anchor);
    });
    if (toolboxReady) return;
    toolboxReady = true;
    const toggle = (item, open) => {
      item.classList.toggle('is-open', open);
      item.querySelector('.tool-toggle').setAttribute('aria-expanded', String(open));
      const box = item.querySelector('.tool-note');
      box.hidden = !open;
      if (open) {
        // 小框靠近卡片右緣時往左移，並讓小箭頭仍然對著工具，避免超出卡片或畫面。
        const cardRect = item.closest('.toolbox-card').getBoundingClientRect();
        const left = item.getBoundingClientRect().left;
        const limit = Math.min(cardRect.right, window.innerWidth) - 10;
        const shift = Math.max(Math.min(0, limit - (left + box.offsetWidth)), cardRect.left + 10 - left);
        box.style.left = `${shift}px`;
        box.style.setProperty('--arrow', `${26 - shift}px`);
      }
    };
    document.addEventListener('click', (event) => {
      const current = event.target.closest('.toolbox-list .has-note');
      document.querySelectorAll('.toolbox-list .has-note.is-open').forEach((item) => { if (item !== current) toggle(item, false); });
      if (current && event.target.closest('.tool-toggle')) toggle(current, !current.classList.contains('is-open'));
    });
    document.addEventListener('keydown', (event) => {
      const opened = event.key === 'Escape' && document.querySelector('.toolbox-list .has-note.is-open');
      if (!opened) return;
      toggle(opened, false);
      opened.querySelector('.tool-toggle').focus();
    });
  }
  // 區塊標題：後台可修改各區的導覽名稱、標題、英文副標與引言。標題與導覽名稱留空時沿用 HTML 原本的文字。
  function renderSectionText(sections) {
    if (!sections) return;
    const sectionIds = ['about', 'highlights', 'gallery', 'projects', 'journal', 'guestbook', 'contact'];
    sectionIds.forEach((id) => {
      const data = sections[id];
      if (!data) return;
      if (data.nav) document.querySelectorAll(`.site-header .nav-link[href$="#${id}"]`).forEach((link) => { link.textContent = data.nav; });
      if (data.title) document.querySelectorAll(`.project-back[href$="#${id}"]`).forEach((link) => { link.textContent = `← ${data.title.replace(/\n/g, '')}`; });
      const head = document.querySelector(id === 'highlights' ? '.highlight-heading' : id === 'contact' ? '#contact .contact-main' : `#${id} .section-head`);
      if (!head) return;
      const title = head.querySelector('h1, h2');
      if (title && data.title) textWithBreaks(title, data.title);
      const subtitle = head.querySelector('.section-subtitle, .contact-en');
      if (subtitle) { subtitle.textContent = data.subtitle || ''; subtitle.hidden = !data.subtitle; }
      let intro = head.querySelector('.guest-intro, .section-intro');
      if (!intro && data.intro) {
        intro = document.createElement('p');
        intro.className = 'section-intro';
        (subtitle || title).after(intro);
      }
      if (intro) { textWithBreaks(intro, data.intro); intro.hidden = !data.intro; }
    });
  }
  function renderAbout(data) {
    const name = document.querySelector('.name-title');
    if (name && data.name) {
      name.replaceChildren();
      const parts = data.name.trim().split(/\s+/);
      name.append(document.createTextNode(parts.shift() || ''));
      if (parts.length) { name.append(document.createTextNode(' ')); const span = document.createElement('span'); span.textContent = parts.join(' '); name.append(span); }
    }
    const labels = [...document.querySelectorAll('.portrait-label')];
    labels.forEach((label, index) => { if (data.labels?.[index]) { label.textContent = data.labels[index]; label.hidden = false; } else label.hidden = true; });
    const hashtags = document.querySelector('.about-hashtags');
    if (hashtags && data.hashtags) renderHashtags(hashtags, data.hashtags);
    const bio = document.querySelector('.bio');
    if (bio) textWithBreaks(bio, data.bio);
    const announcement = document.querySelector('.highlight-announcement p');
    if (announcement) announcement.textContent = data.announcement || '';
    const announcementBanner = document.querySelector('.highlight-announcement');
    if (announcementBanner) announcementBanner.hidden = data.announcementVisible === false;
    const carousel = document.querySelector('#highlightsCarousel');
    const carouselInner = carousel?.querySelector('.carousel-inner');
    if (carouselInner && Array.isArray(data.highlights)) {
      carouselInner.replaceChildren(...data.highlights.map((entry, index) => {
        const src = typeof entry === 'string' ? entry : entry.image;
        const description = typeof entry === 'string' ? '' : (entry.description || '').trim();
        const item = document.createElement('div');
        item.className = `carousel-item${index === 0 ? ' active' : ''}`;
        const image = document.createElement('img');
        image.src = asset(src);
        image.alt = description || `近期亮點 ${index + 1}`;
        item.append(image);
        if (description) {
          const caption = document.createElement('p');
          caption.className = 'highlight-image-caption';
          caption.textContent = description;
          item.append(caption);
        }
        return item;
      }));
      carousel.hidden = data.highlights.length === 0;
      carousel.querySelectorAll('.carousel-control-prev, .carousel-control-next').forEach((control) => { control.hidden = data.highlights.length < 2; });
    }
  }
  // 作品牆：預設「精選」= 前 3 件；其他分類顯示該類全部。電腦版超過 6 件時先收合，點「顯示更多」才展開。
  const GALLERY_COLLAPSED_COUNT = 6;
  const FEATURED_COUNT = 3;
  let galleryExpanded = false;
  let galleryFilter = 'featured';
  let galleryQuery = '';
  function refreshGalleryMore() {
    const grid = document.querySelector('#galleryGrid');
    const button = document.querySelector('#galleryMore');
    if (!grid || !button) return;
    const visible = [...grid.querySelectorAll('.gallery-photo:not([hidden])')];
    const extra = visible.length - GALLERY_COLLAPSED_COUNT;
    grid.querySelectorAll('.gallery-photo').forEach((item) => item.classList.remove('is-extra'));
    visible.slice(GALLERY_COLLAPSED_COUNT).forEach((item) => item.classList.add('is-extra'));
    grid.classList.toggle('is-collapsed', extra > 0 && !galleryExpanded);
    button.hidden = extra <= 0;
    button.setAttribute('aria-expanded', String(galleryExpanded));
    button.textContent = galleryExpanded ? '收合作品 ↑' : `顯示更多（還有 ${Math.max(extra, 0)} 件）↓`;
  }
  // 套用分類：同步作品顯示、按鈕選中狀態與「沒有作品」提示（頭像旁的標籤也會讓對應按鈕亮起）。
  function applyGalleryFilter(category) {
    const grid = document.querySelector('#galleryGrid');
    if (!grid) return;
    galleryFilter = category;
    galleryExpanded = false;
    // 有輸入搜尋字時，搜尋範圍是全部作品（不受「精選」前 3 件或分類按鈕限制），分類按鈕暫時不亮。
    const terms = galleryQuery.toLowerCase().split(/\s+/).filter(Boolean);
    [...grid.querySelectorAll('.gallery-photo')].forEach((item, index) => {
      item.hidden = terms.length
        ? !terms.every((term) => item.dataset.search.includes(term))
        : category === 'featured' ? index >= FEATURED_COUNT : category !== 'all' && item.dataset.category !== category;
    });
    document.querySelectorAll('.gallery-filters [data-gallery-filter]').forEach((pill) => {
      const active = !terms.length && pill.dataset.galleryFilter === category;
      pill.classList.toggle('active', active);
      pill.setAttribute('aria-pressed', String(active));
    });
    const empty = document.querySelector('#galleryEmpty');
    if (empty) {
      empty.hidden = grid.querySelector('.gallery-photo:not([hidden])') !== null || !grid.children.length;
      empty.textContent = terms.length ? `找不到符合「${galleryQuery}」的作品，換個關鍵字試試看。` : '這個分類還沒有作品，換一個看看吧！';
    }
    refreshGalleryMore();
  }
  document.addEventListener('click', (event) => {
    if (event.target.closest('#galleryMore')) { galleryExpanded = !galleryExpanded; refreshGalleryMore(); return; }
    const trigger = event.target.closest('[data-gallery-filter]');
    if (trigger) { setGalleryQuery(''); applyGalleryFilter(trigger.dataset.galleryFilter); }
  });
  function setGalleryQuery(value) {
    galleryQuery = value.trim();
    const input = document.querySelector('#gallerySearch');
    if (input && input.value !== value) input.value = value;
  }
  // 開啟指定作品：用於分享連結（#gallery/作品代號）與沙拉碗回連。
  function openArtworkById(grid, matcher) {
    const target = [...grid.querySelectorAll('.gallery-photo')].find(matcher);
    if (!target) return false;
    setGalleryQuery('');
    applyGalleryFilter('all');
    document.querySelector('#gallery')?.scrollIntoView({ behavior: 'auto' });
    target.click();
    return true;
  }
  function openArtworkFromLocation(grid) {
    const hashId = decodeURIComponent((location.hash.match(/^#gallery\/(.+)$/) || [])[1] || '');
    if (hashId) { openArtworkById(grid, (item) => item.dataset.artworkId === hashId); return; }
    // 舊版連結：?open-artwork=作品名稱。
    const requestedTitle = new URLSearchParams(location.search).get('open-artwork');
    if (requestedTitle && openArtworkById(grid, (item) => item.dataset.artworkTitle === requestedTitle)) history.replaceState(null, '', `${location.pathname}#gallery`);
  }
  function renderGallery(items) {
    const grid = document.querySelector('#galleryGrid');
    if (!grid || !Array.isArray(items)) return;
    grid.innerHTML = items.map((item, index) => {
      const images = (item.images || []).map(imageEntry);
      const first = images[0]?.image || '';
      const modalImages = JSON.stringify(images.map((entry) => ({ src: asset(entry.image), description: entry.description })));
      const videoUrl = item.type === 'video' ? youtubeEmbed(item.videoUrl) : '';
      const isVideo = Boolean(videoUrl);
      const itemTags = Array.isArray(item.tags) ? item.tags : [];
      const mediumText = itemTags.length ? itemTags.join('、') : (item.medium || '');
      const searchText = [item.title, item.englishTitle, mediumText, item.hook, item.description, categoryNames[item.type]].join('\n').toLowerCase();
      const target = isVideo ? `data-artwork-type="video" data-artwork-video="${esc(videoUrl)}"` : `data-artwork-type="image" data-artwork-src="${esc(asset(first))}"`;
      return `<a class="gallery-photo photo-${['one','two','three','four','five','six'][index % 6]}" data-category="${esc(item.type)}" data-artwork-id="${esc(item.id)}" href="#gallery/${encodeURIComponent(item.id)}" data-bs-toggle="modal" data-bs-target="#galleryArtworkModal" ${target} data-artwork-images="${esc(modalImages)}" data-artwork-title="${esc(item.title)}" data-artwork-english-title="${esc(item.englishTitle)}" data-artwork-medium="${esc(mediumText)}" data-search="${esc(searchText)}" data-artwork-description="${esc(item.description)}" aria-label="${isVideo ? '播放影片：' : '查看作品：'}${esc(item.title)}"><img src="${esc(thumbSrc(first))}" data-full="${esc(asset(first))}" alt="${esc(item.title)}" ${index < FEATURED_COUNT ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async"><span class="gallery-caption"><span>${esc(item.title)}</span>${item.hook ? `<small class="gallery-hook">${esc(item.hook)}</small>` : ''}</span></a>`;
    }).join('');
    setupGallerySearch(items);
    // 沒顯示在精選裡的作品封面，等頁面空閒時先在背景載好，之後按「全部」或搜尋就能立刻看到。
    const warmUp = () => grid.querySelectorAll('.gallery-photo img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
    if ('requestIdleCallback' in window) window.requestIdleCallback(warmUp, { timeout: 4000 }); else window.setTimeout(warmUp, 2000);
    // 滑鼠移到作品上時，先把放大視窗要用的大圖載好，點開就不用再等。
    grid.addEventListener('pointerover', (event) => {
      const tile = event.target.closest('.gallery-photo');
      if (!tile || tile.dataset.warmed || tile.dataset.artworkType !== 'image' || !tile.dataset.artworkSrc) return;
      tile.dataset.warmed = '1';
      new Image().src = tile.dataset.artworkSrc;
    }, { passive: true });
    applyGalleryFilter(galleryFilter);
    openArtworkFromLocation(grid);
  }
  // 作品搜尋框：點進去會出現提示（常用標籤可直接點選）；輸入文字即時篩出相關作品。
  let gallerySearchReady = false;
  function setupGallerySearch(items) {
    const input = document.querySelector('#gallerySearch');
    const suggest = document.querySelector('#gallerySuggest');
    if (!input || !suggest) return;
    const counts = new Map();
    items.forEach((item) => (item.tags || []).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1)));
    const popular = [...counts].sort((a, b) => b[1] - a[1]).map(([tag]) => tag).slice(0, 14);
    suggest.replaceChildren();
    if (popular.length) {
      const label = document.createElement('p'); label.className = 'gallery-suggest-label'; label.textContent = '試試搜尋：';
      const row = document.createElement('div'); row.className = 'gallery-suggest-tags';
      popular.forEach((tag) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.suggest = tag; b.textContent = tag; row.append(b); });
      suggest.append(label, row);
    }
    const hint = document.createElement('p'); hint.className = 'gallery-suggest-hint';
    hint.textContent = '也可以輸入作品名稱、領域、媒材，或參與的職務（例如導演、製片助理）。';
    suggest.append(hint);
    if (gallerySearchReady) return;
    gallerySearchReady = true;
    const box = input.closest('.gallery-search');
    const open = () => { suggest.hidden = false; };
    const close = () => { suggest.hidden = true; };
    input.addEventListener('focus', open);
    input.addEventListener('input', () => {
      setGalleryQuery(input.value);
      applyGalleryFilter(galleryFilter);
      suggest.hidden = Boolean(galleryQuery);
    });
    suggest.addEventListener('mousedown', (event) => event.preventDefault());
    suggest.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-suggest]');
      if (!chip) return;
      setGalleryQuery(chip.dataset.suggest);
      applyGalleryFilter(galleryFilter);
      close();
      track('search_gallery', { search_term: chip.dataset.suggest });
    });
    document.addEventListener('click', (event) => { if (!box.contains(event.target)) close(); });
    box.addEventListener('keydown', (event) => { if (event.key === 'Escape') { close(); input.blur(); } });
    box.addEventListener('focusout', (event) => { if (!box.contains(event.relatedTarget)) close(); });
    let timer;
    input.addEventListener('input', () => { window.clearTimeout(timer); if (galleryQuery) timer = window.setTimeout(() => track('search_gallery', { search_term: galleryQuery.slice(0, 40) }), 1200); });
  }
  function renderProjects(items) {
    const grid = document.querySelector('.project-grid');
    if (!grid || !Array.isArray(items)) return;
    grid.innerHTML = items.filter((item) => item.visible !== false).map((item, index) => {
      const detailUrl = `projects/view.html?id=${encodeURIComponent(item.id)}`;
      const externalUrl = safeExternalUrl(item.link);
      const imageLinkAttributes = externalUrl ? `href="${esc(externalUrl)}" target="_blank" rel="noopener noreferrer"` : `href="${detailUrl}"`;
      const imageHint = externalUrl ? '<span class="project-image-hint">點擊後會開啟新分頁觀看 <span aria-hidden="true">↗</span></span>' : '';
      const imageLabel = externalUrl ? `在新分頁觀看：${esc(item.title)}` : `查看專案：${esc(item.title)}`;
      const cover = imageEntry(item.images?.[0]).image;
      const tags = (item.tags || []).map((tag) => `<span>${esc(tag)}</span>`).join('');
      const hook = item.hook ? `<p class="project-hook">${esc(item.hook)}</p>` : '';
      // 每個專案做成一本平塗的書：封面（圖片、標籤、書名、英文名）加淡淡的書背，右下角「翻開閱讀」。
      return `<article class="col-lg-4 col-md-6 project-card"><div class="project-book book-tone-${index % 3}">
        <div class="book-pages" aria-hidden="true"></div>
        <div class="book-cover">
          <span class="book-spine" aria-hidden="true"></span>
          <a class="project-image${externalUrl ? ' is-external' : ''}" ${imageLinkAttributes} aria-label="${imageLabel}"><img src="${esc(thumbSrc(cover))}" data-full="${esc(asset(cover))}" alt="" loading="lazy" decoding="async">${imageHint}</a>
          <div class="project-tags">${tags}</div>
          <h3>${esc(item.title)}</h3><p class="project-en">${esc(item.englishTitle)}</p>${hook}
          <a class="book-open" href="${detailUrl}"><span>翻開閱讀</span><i aria-hidden="true">→</i></a>
        </div></div></article>`;
    }).join('');
  }
  // 首頁文章區：標籤篩選（右側輪播上方）＋搜尋框＋文章列表；輪播只放目前篩出來的文章照片。
  function renderArticles(items, content = {}) {
    const list = document.querySelector('.journal-list');
    if (!list || !Array.isArray(items)) return;
    const PAGE_SIZE = 3;
    const searchInput = document.querySelector('#journalSearch');
    const count = document.querySelector('.journal-count');
    const moreButton = document.querySelector('.journal-more');
    const tagBar = document.querySelector('.journal-tags');
    const feature = document.querySelector('.journal-feature');
    // 標籤順序依後台清單；清單沒列到、但文章有用到的也照樣顯示。
    const registry = Array.isArray(content.articleTags) ? content.articleTags : [];
    const used = new Set(items.flatMap((item) => item.tags || []));
    const tags = [...registry.filter((tag) => used.has(tag)), ...[...used].filter((tag) => !registry.includes(tag))];
    const requestedTag = new URLSearchParams(location.search).get('tag') || '';
    let activeTag = tags.includes(requestedTag) ? requestedTag : '';
    let query = '';
    let shown = PAGE_SIZE;
    const haystack = new Map(items.map((item) => [item.id, [item.title, item.subtitle, item.summary, item.category, ...(item.tags || []), ...(item.sections || []).flatMap((section) => [section.heading, section.body])].join('\n').toLowerCase()]));
    const matches = () => {
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      return items.filter((item) => (!activeTag || (item.tags || []).includes(activeTag)) && terms.every((term) => haystack.get(item.id).includes(term)));
    };

    // 輪播：所有文章照片只洗牌一次，之後依篩選結果挑出來。
    const allImages = [];
    const seen = new Set();
    items.forEach((article) => {
      [...(Array.isArray(article.images) ? article.images : []), ...(article.image ? [article.image] : []), ...(article.sections || []).flatMap((section) => Array.isArray(section.images) ? section.images : [])]
        .filter(Boolean).forEach((src) => { if (!seen.has(src)) { seen.add(src); allImages.push({ src, title: article.title, id: article.id }); } });
    });
    for (let index = allImages.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [allImages[index], allImages[randomIndex]] = [allImages[randomIndex], allImages[index]];
    }
    const slides = feature?.querySelector('.journal-feature-slides');
    const dots = feature?.querySelector('.journal-feature-dots');
    let slideCount = 0;
    let activeIndex = 0;
    const showSlide = (index) => {
      if (!slideCount) return;
      activeIndex = (index + slideCount) % slideCount;
      [...slides.children].forEach((image, i) => { image.hidden = i !== activeIndex; });
      [...(dots?.children || [])].forEach((dot, i) => dot.setAttribute('aria-current', String(i === activeIndex)));
    };
    const renderFeature = (visibleItems) => {
      if (!feature || !slides) return;
      const ids = new Set(visibleItems.map((item) => item.id));
      const images = allImages.filter((image) => ids.has(image.id));
      slideCount = images.length;
      feature.hidden = images.length === 0;
      slides.replaceChildren(...images.map((item, index) => {
        const image = document.createElement('img');
        image.src = asset(item.src); image.alt = `${item.title} 採訪花絮照 ${index + 1}`; image.loading = index ? 'lazy' : 'eager';
        image.hidden = index !== 0;
        return image;
      }));
      if (dots) dots.replaceChildren(...images.map((_, index) => {
        const dot = document.createElement('button');
        dot.type = 'button'; dot.className = 'journal-feature-dot'; dot.setAttribute('aria-label', `顯示第 ${index + 1} 張採訪花絮照`);
        dot.setAttribute('aria-current', String(index === 0));
        dot.addEventListener('click', () => showSlide(index));
        return dot;
      }));
      feature.querySelectorAll('.journal-feature-control, .journal-feature-dots').forEach((control) => { control.hidden = images.length < 2; });
      activeIndex = 0;
    };
    if (feature && slides) {
      feature.querySelector('.previous')?.addEventListener('click', () => showSlide(activeIndex - 1));
      feature.querySelector('.next')?.addEventListener('click', () => showSlide(activeIndex + 1));
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        let paused = false;
        feature.addEventListener('mouseenter', () => { paused = true; });
        feature.addEventListener('mouseleave', () => { paused = false; });
        feature.addEventListener('focusin', () => { paused = true; });
        feature.addEventListener('focusout', () => { paused = false; });
        window.setInterval(() => { if (!paused && !document.hidden && slideCount > 1) showSlide(activeIndex + 1); }, 5000);
      }
    }

    const draw = (keepFeature = false) => {
      const result = matches();
      list.innerHTML = result.slice(0, shown).map((item) => `<a class="journal-item" href="article.html?id=${encodeURIComponent(item.id)}"><time>${esc(item.date)}</time><span class="journal-copy"><strong>${esc(item.title)}</strong><small>${esc(item.summary || item.subtitle)}</small></span><span class="journal-category">${esc(item.category)}</span><span class="journal-arrow" aria-hidden="true">→</span></a>`).join('')
        || '<p class="journal-empty" role="status">找不到符合的文章，換個關鍵字或標籤試試看。</p>';
      if (count) count.textContent = items.length > 1 ? (result.length === items.length ? `共 ${items.length} 篇` : `找到 ${result.length} 篇`) : '';
      if (moreButton) {
        moreButton.hidden = result.length <= shown;
        moreButton.textContent = `顯示更多文章（還有 ${Math.max(result.length - shown, 0)} 篇）`;
      }
      // 按「顯示更多」只是多列幾篇文章，輪播維持原樣不重來；篩選或搜尋變了才依結果更新。
      if (!keepFeature) renderFeature(result);
    };
    // 標籤只先顯示一排，放不下的收起來，按最後的「展開」才會往下延伸（電腦、手機都一樣）。
    let tagsExpanded = false;
    const layoutTags = () => {
      if (!tagBar || tagBar.hidden) return;
      const chips = [...tagBar.querySelectorAll('.journal-tag')];
      const toggle = tagBar.querySelector('.journal-tags-toggle');
      if (!chips.length || !toggle) return;
      tagBar.classList.remove('is-collapsed');
      chips.forEach((chip) => chip.classList.remove('is-extra'));
      toggle.hidden = false;
      const rowTop = chips[0].offsetTop;
      const overflow = chips.filter((chip) => chip.offsetTop > rowTop);
      if (!overflow.length) { toggle.hidden = true; return; }
      tagBar.classList.toggle('is-collapsed', !tagsExpanded);
      toggle.textContent = tagsExpanded ? '收合 ▴' : `展開 ▾`;
      toggle.setAttribute('aria-expanded', String(tagsExpanded));
      if (tagsExpanded) return;
      overflow.forEach((chip) => chip.classList.add('is-extra'));
      // 「展開」按鈕也要留在第一排：放不下就再多收一個標籤。
      const visible = chips.filter((chip) => !chip.classList.contains('is-extra'));
      while (visible.length > 1 && toggle.offsetTop > rowTop) visible.pop().classList.add('is-extra');
    };
    const drawTags = () => {
      if (!tagBar) return;
      tagBar.hidden = tags.length === 0;
      const toggle = document.createElement('button');
      toggle.type = 'button'; toggle.className = 'journal-tags-toggle'; toggle.setAttribute('aria-expanded', 'false');
      tagBar.replaceChildren(...['', ...tags].map((tag) => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'journal-tag'; button.textContent = tag || '全部'; button.dataset.tag = tag;
        button.setAttribute('aria-pressed', String(tag === activeTag));
        return button;
      }), toggle);
      layoutTags();
    };
    tagBar?.addEventListener('click', (event) => {
      if (!event.target.closest('.journal-tags-toggle')) return;
      tagsExpanded = !tagsExpanded;
      layoutTags();
    });
    let tagResizeTimer;
    window.addEventListener('resize', () => { window.clearTimeout(tagResizeTimer); tagResizeTimer = window.setTimeout(layoutTags, 120); });
    document.fonts?.ready.then(layoutTags);
    tagBar?.addEventListener('click', (event) => {
      const button = event.target.closest('.journal-tag');
      if (!button) return;
      activeTag = button.dataset.tag;
      shown = PAGE_SIZE;
      tagBar.querySelectorAll('.journal-tag').forEach((node) => node.setAttribute('aria-pressed', String(node === button)));
      draw();
      track('filter_article_tag', { item_type: activeTag || '全部' });
    });
    let searchTimer;
    searchInput?.addEventListener('input', () => {
      query = searchInput.value.trim();
      shown = PAGE_SIZE;
      draw();
      window.clearTimeout(searchTimer);
      if (query) searchTimer = window.setTimeout(() => track('search_article', { search_term: query.slice(0, 40) }), 1200);
    });
    moreButton?.addEventListener('click', () => { shown += PAGE_SIZE; draw(true); });
    drawTags();
    draw();
    // 輪播固定在右側：只在一開始依「預設 3 篇」的高度算一次上方留白，讓它與左側垂直置中，之後文章再多也不會移動。
    const side = document.querySelector('.journal-side');
    const main = document.querySelector('.journal-main');
    const placeFeature = () => {
      if (!side || !main || !feature) return;
      side.style.marginTop = '';
      if (getComputedStyle(side).display === 'contents' || feature.hidden) return;
      const offset = Math.max(0, Math.round((main.offsetHeight - side.offsetHeight) / 2));
      side.style.marginTop = `${offset}px`;
    };
    placeFeature();
    window.addEventListener('load', placeFeature);
    let placeTimer;
    window.addEventListener('resize', () => { window.clearTimeout(placeTimer); placeTimer = window.setTimeout(() => { if (shown <= PAGE_SIZE) placeFeature(); }, 150); });
  }
  function renderProjectPage(content) {
    if (document.body.dataset.contentPage !== 'project') return;
    const projectId = new URLSearchParams(location.search).get('id') || document.body.dataset.projectId;
    const item = content.projects.find((project) => project.id === projectId);
    const main = document.querySelector('#managedProject');
    if (!main) return;
    if (!item) { main.innerHTML = '<article class="container"><h1>找不到這個專案</h1><a href="../index.html#projects">返回專案作品</a></article>'; return; }
    document.title = `${item.title}｜桑尼 Sunny`;
    const images = (item.images || []).map(imageEntry);
    const carouselId = 'managedProjectCarousel';
    const externalUrl = safeExternalUrl(item.link);
    const visibleProjects = (content.projects || []).filter((project) => project.visible !== false);
    const position = visibleProjects.findIndex((project) => project.id === item.id);
    const pagerLink = (project, direction) => project ? `<a class="detail-pager-link ${direction}" href="view.html?id=${encodeURIComponent(project.id)}"><small>${direction === 'previous' ? '← 上一個專案' : '下一個專案 →'}</small><strong>${esc(project.title)}</strong></a>` : '<span></span>';
    const pager = visibleProjects.length > 1 && position >= 0 ? `<nav class="detail-pager" aria-label="其他專案">${pagerLink(visibleProjects[position - 1], 'previous')}${pagerLink(visibleProjects[position + 1], 'next')}</nav>` : '';
    main.innerHTML = `<article class="container"><a class="project-back" href="../index.html#projects">← 專案作品</a>${images.length ? `<div id="${carouselId}" class="carousel slide project-carousel" aria-label="${esc(item.title)}作品照片"><div class="carousel-inner">${images.map(({ image, description }, index) => `<div class="carousel-item ${index === 0 ? 'active' : ''}"><img src="${esc(asset(image))}" alt="${esc(description || `${item.title}作品照片 ${index + 1}`)}">${description ? `<p class="highlight-image-caption">${esc(description)}</p>` : ''}</div>`).join('')}</div>${images.length > 1 ? `<button class="carousel-control-prev" type="button" data-bs-target="#${carouselId}" data-bs-slide="prev" aria-label="上一張作品"><span class="carousel-control-prev-icon" aria-hidden="true"></span></button><button class="carousel-control-next" type="button" data-bs-target="#${carouselId}" data-bs-slide="next" aria-label="下一張作品"><span class="carousel-control-next-icon" aria-hidden="true"></span></button>` : ''}</div>` : ''}<div class="project-detail-information"><aside class="project-detail-meta"><span class="section-tag">Selected Project</span><h1>${esc(item.title)}</h1><p class="project-en">${esc(item.englishTitle)}</p><div class="project-detail-tags">${(item.tags || []).map((tag) => `<span>${esc(tag)}</span>`).join('')}</div><p class="project-detail-year"><strong>年份</strong><span>${esc(item.year || '未標註')}</span></p>${externalUrl ? `<a class="detail-cta detail-cta-side" href="${esc(externalUrl)}" target="_blank" rel="noopener noreferrer">觀看作品 <span aria-hidden="true">↗</span></a>` : ''}</aside><section class="project-detail-copy"><h2>作品介紹</h2><p>${esc(item.description)}</p>${externalUrl ? `<a class="detail-cta detail-cta-below" href="${esc(externalUrl)}" target="_blank" rel="noopener noreferrer">觀看作品 <span aria-hidden="true">↗</span></a>` : ''}</section></div>${pager}</article>`;
  }
  function renderArticlePage(content) {
    if (document.body.dataset.contentPage !== 'article') return;
    // 網址的 ?id= 優先，後台新增的文章都共用 article.html；沒有帶 id 時才用頁面預設的那篇。
    const articleId = new URLSearchParams(location.search).get('id') || document.body.dataset.articleId;
    const item = (content.articles || []).find((article) => article.id === articleId);
    const article = document.querySelector('#managedArticle');
    if (!article) return;
    if (!item) {
      article.innerHTML = '<p class="container" role="status">找不到這篇文章，請回到文章列表查看。</p>';
      article.closest('.article-page')?.removeAttribute('hidden');
      return;
    }
    article.querySelector('.section-tag').textContent = `Journal · ${item.category}`;
    article.querySelector('.article-date').textContent = item.date;
    const tagList = article.querySelector('.article-tags');
    if (tagList) {
      const itemTags = item.tags || [];
      tagList.replaceChildren(...itemTags.map((tag) => {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = `index.html?tag=${encodeURIComponent(tag)}#journal`;
        link.textContent = tag;
        link.title = `看更多「${tag}」文章`;
        li.append(link);
        return li;
      }));
      tagList.hidden = itemTags.length === 0;
    }
    article.querySelector('h1').textContent = item.title;
    article.querySelector('h1').id = 'article-start';
    const subtitle = article.querySelector('.article-subtitle');
    subtitle.textContent = item.subtitle || '';
    subtitle.hidden = !item.subtitle;
    const body = article.querySelector('.article-body');
    body.replaceChildren();
    const sections = item.sections || (item.content ? [{ heading: '', body: item.content }] : []);
    const hasSectionImages = sections.some((section) => (section.images || []).length);
    sections.filter((section) => section.heading || section.body || section.images?.length).forEach((section, index) => {
      const sectionElement = document.createElement('section');
      sectionElement.className = 'article-content-section';
      if (section.heading) { const heading = document.createElement('h2'); heading.id = `article-section-${index + 1}`; heading.textContent = section.heading; sectionElement.append(heading); }
      String(section.body || '').split('\n').filter(Boolean).forEach((paragraph) => { const p = document.createElement('p'); p.textContent = paragraph; sectionElement.append(p); });
      if (section.images?.length) {
        const imageGrid = document.createElement('div');
        imageGrid.className = 'article-images';
        imageGrid.setAttribute('aria-label', '文章圖片');
        section.images.forEach((src, imageIndex) => {
          const image = document.createElement('img');
          image.className = 'article-cover';
          image.src = asset(src);
          image.alt = `${item.title}文章圖片 ${imageIndex + 1}`;
          image.loading = 'lazy';
          imageGrid.append(image);
        });
        sectionElement.append(imageGrid);
      }
      body.append(sectionElement);
    });
    const outline = article.querySelector('.article-outline-list');
    if (outline) {
      const entries = [{ id: 'article-start', title: item.title, subtitle: item.subtitle || '' }];
      body.querySelectorAll('.article-content-section').forEach((section) => {
        const heading = section.querySelector('h2');
        if (!heading) return;
        entries.push({ id: heading.id, title: heading.textContent, subtitle: section.querySelector('p')?.textContent || '' });
      });
      outline.replaceChildren(...entries.map((entry) => {
        const link = document.createElement('a');
        link.className = 'article-outline-item';
        link.href = `#${entry.id}`;
        const title = document.createElement('strong'); title.textContent = entry.title;
        link.append(title);
        return link;
      }));
    }
    const imageList = hasSectionImages ? [] : (item.images || (item.image ? [item.image] : []));
    const imageGrid = article.querySelector('.article-main > .article-images');
    imageGrid.replaceChildren();
    imageList.forEach((src, index) => { const image = document.createElement('img'); image.className = 'article-cover'; image.src = asset(src); image.alt = `${item.title}文章圖片 ${index + 1}`; image.loading = 'lazy'; imageGrid.append(image); });
    imageGrid.hidden = imageList.length === 0;
    imageGrid.classList.toggle('single-image', imageList.length === 1);
    article.querySelectorAll('.detail-pager').forEach((node) => node.remove());
    const articles = content.articles || [];
    const index = articles.findIndex((entry) => entry.id === item.id);
    const pagerLink = (entry, direction) => {
      if (!entry) return document.createElement('span');
      const link = document.createElement('a');
      link.className = `detail-pager-link ${direction}`;
      link.href = `article.html?id=${encodeURIComponent(entry.id)}`;
      const label = document.createElement('small'); label.textContent = direction === 'previous' ? '← 較新的文章' : '較舊的文章 →';
      const title = document.createElement('strong'); title.textContent = entry.title;
      link.append(label, title);
      return link;
    };
    const pager = document.createElement('nav');
    pager.className = 'detail-pager';
    pager.setAttribute('aria-label', '其他文章');
    pager.append(pagerLink(articles[index - 1], 'previous'), pagerLink(articles[index + 1], 'next'));
    const main = article.querySelector('.article-main');
    main.append(pager);
    document.title = `${item.title}｜桑尼 Sunny`;
    article.closest('.article-page')?.removeAttribute('hidden');
  }
  // 換頁不閃爍：同一分頁看過的網站資料先存著，下一頁立刻用它顯示文章、專案與選單文字；
  // 最新資料載入後若有不同，再更新一次。
  const CONTENT_CACHE_KEY = 'sunny-portfolio-content';
  let cachedText = null;
  try { cachedText = sessionStorage.getItem(CONTENT_CACHE_KEY); } catch {}
  if (cachedText) {
    try {
      const cached = JSON.parse(cachedText);
      renderProjectPage(cached);
      renderArticlePage(cached);
      renderSectionText(cached.sections);
    } catch { cachedText = null; }
  }
  loadContent().then((content) => {
    if (!content) {
      const failed = (selector, message) => { const box = document.querySelector(selector); if (box && !box.children.length) box.innerHTML = `<p class="load-failed" role="status">${message}</p>`; };
      failed('#galleryGrid', '作品載入失敗，請重新整理頁面。');
      failed('.project-grid', '專案載入失敗，請重新整理頁面。');
      failed('.journal-list', '文章載入失敗，請重新整理頁面。');
      const articlePage = document.querySelector('.article-page');
      if (document.body.dataset.contentPage === 'article' && articlePage && !cachedText) {
        articlePage.hidden = false;
        const article = articlePage.querySelector('#managedArticle');
        if (article) article.innerHTML = '<p class="container" role="status">文章載入失敗，請重新整理頁面。</p>';
      }
      return;
    }
    renderAbout(content.about || {});
    renderToolbox(content.toolbox);
    renderGallery(content.gallery || []);
    renderProjects(content.projects || []);
    renderArticles(content.articles || [], content);
    const contentText = JSON.stringify(content);
    if (contentText !== cachedText) {
      renderProjectPage(content);
      renderArticlePage(content);
      try { sessionStorage.setItem(CONTENT_CACHE_KEY, contentText); } catch {}
    }
    renderSectionText(content.sections);
  }).finally(() => {
    // projects/view.html 的標題要等內容載入後才知道，所以這頁的 GA 在標題換好後才啟動。
    if (typeof window.startAnalytics === 'function') window.startAnalytics();
    restoreHomeScroll();
    settleGalleryHash();
  });

  // 首頁的作品、文章是 JS 載入後才長出來的，瀏覽器自己的「回上一頁還原位置」常常在內容還沒長好時就執行而偏掉。
  // 所以首頁改成自己記住捲動位置，等內容長好後再還原（只有按瀏覽器「上一頁」進來時才還原，點連結進來照常從頭開始）。
  const isHomePage = Boolean(document.querySelector('#about') && document.querySelector('#journal'));
  const SCROLL_KEY = 'sunny-home-scroll';
  if (isHomePage) {
    try { history.scrollRestoration = 'manual'; } catch {}
    window.addEventListener('pagehide', () => { try { sessionStorage.setItem(SCROLL_KEY, String(Math.round(window.scrollY))); } catch {} });
  }
  // 從導覽列（或其他頁面的連結）前往「作品」時，一律先看到精選作品：清掉搜尋字、分類回到「精選」。
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href$="#gallery"]');
    if (!link || !document.querySelector('#galleryGrid')) return;
    setGalleryQuery('');
    applyGalleryFilter('featured');
  });
  // 從其他頁面帶著 #gallery 進首頁時，作品要等資料載入才長出來，瀏覽器一開始跳到的位置會偏掉；內容長好後再對準一次。
  function settleGalleryHash() {
    if (location.hash !== '#gallery' || !document.querySelector('#galleryGrid')) return;
    if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;
    const gallery = document.querySelector('#gallery');
    window.requestAnimationFrame(() => gallery?.scrollIntoView({ behavior: 'instant' }));
  }
  function restoreHomeScroll() {
    if (!isHomePage) return;
    const navigation = performance.getEntriesByType('navigation')[0];
    if (navigation?.type !== 'back_forward') return;
    let saved = null;
    try { saved = sessionStorage.getItem(SCROLL_KEY); } catch {}
    if (saved === null) return;
    // 圖片陸續載入會讓頁面變高，等兩個畫面後再還原一次，位置比較準。
    window.scrollTo(0, Number(saved));
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, Number(saved))));
  }

  // 專案「書」：點書封（圖片連結除外）或「翻開閱讀」，封面很快向左翻開，接著立刻進入專案頁。
  // 按住 Ctrl／⌘／Shift 或用中鍵點擊時，照一般連結處理（另開分頁）；偏好減少動態效果時直接前往。
  document.addEventListener('click', (event) => {
    const book = event.target.closest('.project-book');
    if (!book || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const onOpenLink = event.target.closest('.book-open');
    if (!onOpenLink && event.target.closest('a, button')) return;
    const link = book.querySelector('.book-open');
    if (!link) return;
    event.preventDefault();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { location.href = link.href; return; }
    if (book.classList.contains('is-opening')) return;
    book.classList.add('is-opening');
    window.setTimeout(() => { location.href = link.href; }, 340);
  });
  // 從專案頁按「上一頁」回來時，書要是合起來的樣子。
  window.addEventListener('pageshow', () => document.querySelectorAll('.project-book.is-opening').forEach((book) => book.classList.remove('is-opening')));
  // 滑鼠移到（或手指碰到）站內頁面連結時，先在背景載入那一頁，點下去就幾乎立刻出現。
  const prefetched = new Set();
  const prefetchPage = (event) => {
    const link = event.target.closest?.('a[href]') || event.target.closest?.('.project-book')?.querySelector('.book-open');
    if (!link || link.origin !== location.origin || !/\.html$/.test(link.pathname) || link.pathname === location.pathname) return;
    const url = link.href.split('#')[0];
    if (prefetched.has(url) || /universe\.html$/.test(url)) return;
    prefetched.add(url);
    const hint = document.createElement('link');
    hint.rel = 'prefetch'; hint.href = url;
    document.head.append(hint);
  };
  document.addEventListener('pointerover', prefetchPage, { passive: true });
  document.addEventListener('touchstart', prefetchPage, { passive: true });

  // 「← 返回」連結：如果是從首頁點進來的，就直接回上一頁，瀏覽器會把畫面還原在原本的位置，
  // 不會先回到頁首再滑下來。從其他地方（分享連結、沙拉碗、上一則／下一則）進來才照一般連結前往。
  document.addEventListener('click', (event) => {
    const back = event.target.closest('a.project-back');
    if (!back || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try {
      const normalize = (url) => url.pathname.replace(/index\.html$/, '');
      const from = new URL(document.referrer);
      const to = new URL(back.href);
      if (from.origin === to.origin && normalize(from) === normalize(to) && history.length > 1) {
        event.preventDefault();
        history.back();
      }
    } catch {}
  });

  // Google Analytics 點擊追蹤：用事件委派監聽整頁，後台新增的作品、專案、文章也會自動被記錄。
  function track(eventName, params) {
    if (typeof window.gtag === 'function') window.gtag('event', eventName, params);
  }
  const contactMethod = (href) => {
    if (/^mailto:/i.test(href)) return 'email';
    if (/^https?:\/\/([^/]+\.)?(lin\.ee|line\.me)\//i.test(href)) return 'line';
    if (/^https?:\/\/([^/]+\.)?instagram\.com\//i.test(href)) return 'instagram';
    if (/^https?:\/\/(forms\.gle\/|docs\.google\.com\/forms\/)/i.test(href)) return 'google_form';
    return '';
  };
  document.addEventListener('click', (event) => {
    // 作品分類篩選按鈕（影片／照片／平面設計／繪畫）。
    const filterButton = event.target.closest('button[data-gallery-filter]');
    if (filterButton) {
      track('gallery_filter', { filter_name: filterButton.textContent.trim() });
      return;
    }
    const link = event.target.closest('a');
    if (!link) return;
    // 導覽列與「關於我」頭像旁的標籤：記錄使用者想跳去哪個區塊。
    if (link.closest('.site-header, .portrait-label, .about-cta') || link.classList.contains('portrait-label')) {
      track('nav_click', { link_text: link.textContent.trim(), link_target: link.getAttribute('href') || '' });
      return;
    }
    const artwork = link.closest('.gallery-photo');
    if (artwork) {
      track('select_artwork', { item_title: artwork.dataset.artworkTitle || '', item_type: categoryNames[artwork.dataset.category] || artwork.dataset.category || '' });
      return;
    }
    const projectCard = link.closest('.project-card');
    if (projectCard) {
      track('select_project', { item_title: projectCard.querySelector('h3')?.textContent.trim() || '', link_type: link.target === '_blank' ? '外部連結' : '專案頁' });
      return;
    }
    const article = link.closest('.journal-item');
    if (article) {
      track('select_article', { item_title: article.querySelector('.journal-copy strong')?.textContent.trim() || '' });
      return;
    }
    // 分析聯絡點擊時只看 contact_click，不要和加強型評估的 click 相加。
    // 只送聯絡方式分類，不送連結網址或信箱地址。
    const method = link.matches('.email-pill, .contact-social, .toolbox-form-link, .contact-fab-panel a')
      ? contactMethod(link.getAttribute('href') || '')
      : '';
    if (method) track('contact_click', { contact_method: method });
  });

  // 區塊停留時間：以畫面正中央那條線為準，看使用者正在看哪個 <section id>。
  // 離開該區塊、切換分頁或關閉頁面時，送出 section_time（秒數），不到 1 秒的略過。
  const trackedSections = document.querySelectorAll('section[id]');
  if (trackedSections.length && 'IntersectionObserver' in window) {
    let current = null;
    let startedAt = 0;
    const flush = () => {
      if (!current || !startedAt) return;
      const seconds = Math.round((performance.now() - startedAt) / 1000);
      if (seconds >= 1) track('section_time', { section_id: current, duration_sec: seconds });
      startedAt = 0;
    };
    const enter = (id) => {
      if (id === current && startedAt) return;
      flush();
      current = id;
      startedAt = document.visibilityState === 'visible' ? performance.now() : 0;
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) enter(entry.target.id); });
    }, { rootMargin: '-50% 0px -50% 0px' });
    trackedSections.forEach((section) => observer.observe(section));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
      else if (current) startedAt = performance.now();
    });
    window.addEventListener('pagehide', flush);
  }
})();
