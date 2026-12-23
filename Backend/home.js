// 影像分類：載入時隨機顯示三張作品，點選分類後顯示該類別全部作品。
    const galleryFilters = document.querySelectorAll('[data-gallery-filter]');
    const galleryItems = document.querySelectorAll('.gallery-photo[data-category]');
    const initialGalleryItems = [...galleryItems];
    for (let index = initialGalleryItems.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [initialGalleryItems[index], initialGalleryItems[randomIndex]] = [initialGalleryItems[randomIndex], initialGalleryItems[index]];
    }
    const initialGallerySelection = new Set(initialGalleryItems.slice(0, 3));
    galleryItems.forEach((item) => { item.hidden = !initialGallerySelection.has(item); });
    galleryFilters.forEach((button) => button.addEventListener('click', () => {
      const selectedCategory = button.dataset.galleryFilter;
      galleryItems.forEach((item) => { item.hidden = item.dataset.category !== selectedCategory; });
      galleryFilters.forEach((filter) => {
        const selected = filter === button;
        filter.classList.toggle('active', selected);
        filter.setAttribute('aria-pressed', String(selected));
      });
    }));

    // 作品放大視窗：依作品類型顯示放大照片或 YouTube 影片，並更新作品資訊。
    const artworkModal = document.querySelector('#galleryArtworkModal');
    let artworkPageScrollY = 0;
    let artworkBodyLockStyles = null;
    artworkModal.addEventListener('show.bs.modal', (event) => {
      const trigger = event.relatedTarget;
      const artworkImage = artworkModal.querySelector('.artwork-modal-image');
      const artworkVideo = artworkModal.querySelector('.artwork-modal-video');
      const postcardLink = artworkModal.querySelector('.artwork-print-link');
      // 只允許 YouTube 嵌入網址放進 iframe，避免被塞入 javascript: 等危險連結。
      const videoUrl = trigger.dataset.artworkVideo || '';
      const isVideo = trigger.dataset.artworkType === 'video' && /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\/[A-Za-z0-9_-]{11}(\?|$)/.test(videoUrl);
      artworkImage.hidden = isVideo;
      artworkVideo.hidden = !isVideo;
      postcardLink.hidden = isVideo;
      if (isVideo) {
        artworkVideo.src = videoUrl;
        artworkVideo.title = trigger.dataset.artworkTitle;
      } else {
        artworkVideo.removeAttribute('src');
        artworkImage.src = trigger.dataset.artworkSrc;
        artworkImage.alt = trigger.dataset.artworkTitle;
        const postcardUrl = new URL('postcard.html', location.href);
        postcardUrl.searchParams.set('image', trigger.dataset.artworkSrc || '');
        postcardUrl.searchParams.set('title', trigger.dataset.artworkTitle || '');
        postcardLink.href = postcardUrl.href;
      }
      artworkModal.querySelector('#artworkModalTitle').textContent = trigger.dataset.artworkTitle;
      artworkModal.querySelector('.artwork-modal-english-title').textContent = trigger.dataset.artworkEnglishTitle || '';
      artworkModal.querySelector('.artwork-modal-medium').textContent = trigger.dataset.artworkMedium;
      artworkModal.querySelector('.artwork-modal-description').textContent = trigger.dataset.artworkDescription;
    });
    artworkModal.addEventListener('shown.bs.modal', () => {
      // iOS Safari 有時會忽略 Bootstrap 的 body.modal-open，改用 fixed 鎖住背景並保留原捲動位置。
      artworkPageScrollY = window.scrollY;
      artworkBodyLockStyles = {
        position: document.body.style.position,
        top: document.body.style.top,
        left: document.body.style.left,
        right: document.body.style.right,
        width: document.body.style.width
      };
      Object.assign(document.body.style, {
        position: 'fixed',
        top: `-${artworkPageScrollY}px`,
        left: '0',
        right: '0',
        width: '100%'
      });
    });
    artworkModal.addEventListener('hidden.bs.modal', () => {
      artworkModal.querySelector('.artwork-modal-video').removeAttribute('src');
      if (!artworkBodyLockStyles) return;
      Object.assign(document.body.style, artworkBodyLockStyles);
      artworkBodyLockStyles = null;
      window.scrollTo(0, artworkPageScrollY);
    });

    // 手機導覽：點選導覽項目後收合 Bootstrap 展開選單。
    document.querySelectorAll('#siteNav .nav-link').forEach((link) => link.addEventListener('click', () => {
      const nav = document.querySelector('#siteNav');
      if (nav.classList.contains('show')) bootstrap.Collapse.getOrCreateInstance(nav).hide();
    }));
    // 關於我在 Bootstrap lg 以下會由左右並排改成上下排列，因此兩個進場動畫改為淡入。
    const aboutMotionQuery = window.matchMedia('(max-width: 991.98px)');
    const aboutMotionElements = [...document.querySelectorAll('.about-section [data-scroll-animate]')].map((element) => ({
      element,
      desktopAnimation: element.dataset.scrollAnimate
    }));
    const updateAboutMotion = (isStacked) => {
      aboutMotionElements.forEach(({ element, desktopAnimation }) => {
        const animation = isStacked ? 'animate__fadeIn' : desktopAnimation;
        element.dataset.scrollAnimate = animation;
        if (element.classList.contains('animate__animated')) {
          element.classList.remove('animate__zoomInLeft', 'animate__zoomInRight', 'animate__bounce', 'animate__fadeIn');
          element.classList.add(animation);
        }
      });
    };
    updateAboutMotion(aboutMotionQuery.matches);
    aboutMotionQuery.addEventListener('change', (event) => updateAboutMotion(event.matches));
    // 捲動進場：01 左右兩側與 06 左右下方內容進入畫面時播放 Animate.css 效果；標題與標籤保持靜止。
    const scrollAnimateElements = document.querySelectorAll('[data-scroll-animate]');
    if ('IntersectionObserver' in window) {
      const scrollAnimateObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const element = entry.target;
          element.classList.add('animate__animated', element.dataset.scrollAnimate);
          element.classList.add('is-scroll-animated');
          observer.unobserve(element);
        });
      }, { threshold: 0.18 });
      scrollAnimateElements.forEach((element) => scrollAnimateObserver.observe(element));
    } else {
      scrollAnimateElements.forEach((element) => {
        element.classList.add('animate__animated', element.dataset.scrollAnimate, 'is-scroll-animated');
      });
    }
