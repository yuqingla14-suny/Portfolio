// 影像分類：載入時依 HTML 順序顯示前三張作品，點選分類後顯示該類別全部作品。
    const galleryFilters = document.querySelectorAll('[data-gallery-filter]');
    const galleryItems = document.querySelectorAll('.gallery-photo[data-category]');
    const initialGallerySelection = new Set([...galleryItems].slice(0, 3));
    galleryItems.forEach((item) => { item.hidden = !initialGallerySelection.has(item); });
    galleryFilters.forEach((button) => button.addEventListener('click', () => {
      const selectedCategory = button.dataset.galleryFilter;
      galleryItems.forEach((item) => { item.hidden = selectedCategory !== 'all' && item.dataset.category !== selectedCategory; });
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
    const artworkImage = artworkModal.querySelector('.artwork-modal-image');
    const artworkVideo = artworkModal.querySelector('.artwork-modal-video');
    const artworkCaption = artworkModal.querySelector('.artwork-modal-caption');
    const artworkNav = artworkModal.querySelector('.artwork-modal-nav');
    const postcardLink = artworkModal.querySelector('.artwork-print-link');
    let artworkSlides = [];
    let artworkIndex = 0;
    let artworkTitle = '';
    // 換張：影片作品的第一張是影片，其餘為圖片；離開影片時清掉網址讓它停止播放。
    const showArtworkSlide = (index) => {
      artworkIndex = (index + artworkSlides.length) % artworkSlides.length;
      const slide = artworkSlides[artworkIndex];
      const isVideo = Boolean(slide.video);
      artworkImage.hidden = isVideo;
      artworkVideo.hidden = !isVideo;
      postcardLink.hidden = isVideo;
      if (isVideo) {
        artworkVideo.src = slide.video;
        artworkVideo.title = artworkTitle;
      } else {
        artworkVideo.removeAttribute('src');
        artworkImage.src = slide.src;
        artworkImage.alt = slide.description || artworkTitle;
        const postcardUrl = new URL('postcard.html', location.href);
        postcardUrl.searchParams.set('image', slide.src);
        postcardUrl.searchParams.set('title', artworkTitle);
        postcardLink.href = postcardUrl.href;
      }
      artworkCaption.textContent = slide.description;
      artworkCaption.hidden = !slide.description;
      artworkNav.hidden = artworkSlides.length < 2;
      artworkNav.querySelector('span').textContent = `${artworkIndex + 1} / ${artworkSlides.length}`;
    };
    artworkNav.addEventListener('click', (event) => {
      const button = event.target.closest('[data-artwork-step]');
      if (button) showArtworkSlide(artworkIndex + Number(button.dataset.artworkStep));
    });
    artworkModal.addEventListener('keydown', (event) => {
      if (artworkSlides.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      showArtworkSlide(artworkIndex + (event.key === 'ArrowLeft' ? -1 : 1));
    });
    artworkModal.addEventListener('show.bs.modal', (event) => {
      const trigger = event.relatedTarget;
      artworkTitle = trigger.dataset.artworkTitle || '';
      let images = [];
      try { images = JSON.parse(trigger.dataset.artworkImages || '[]'); } catch {}
      if (!images.length) images = [{ src: trigger.dataset.artworkSrc || '', description: '' }];
      // 只允許 YouTube 嵌入網址放進 iframe，避免被塞入 javascript: 等危險連結。
      const videoUrl = trigger.dataset.artworkVideo || '';
      const isVideo = trigger.dataset.artworkType === 'video' && /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\/[A-Za-z0-9_-]{11}(\?|$)/.test(videoUrl);
      artworkSlides = isVideo ? [{ video: videoUrl, description: images[0].description }, ...images.slice(1)] : images;
      showArtworkSlide(0);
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
