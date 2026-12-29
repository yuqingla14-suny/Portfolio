// 作品分類篩選已移到 Backend/site.js（和作品牆一起由資料檔產生）。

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
    // 瀏覽紀錄：開啟作品時寫入 #gallery/作品代號，手機按返回鍵會先關閉視窗，也能分享單一作品。
    let artworkId = '';
    let closingFromHistory = false;
    const artworkHash = () => `#gallery/${encodeURIComponent(artworkId)}`;
    artworkModal.addEventListener('show.bs.modal', (event) => {
      const trigger = event.relatedTarget;
      artworkTitle = trigger.dataset.artworkTitle || '';
      artworkId = trigger.dataset.artworkId || '';
      if (artworkId && history.state?.artwork !== artworkId) history.pushState({ artwork: artworkId }, '', artworkHash());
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
      // 用關閉鈕、Esc 或點背景關閉時，把剛剛寫入的紀錄退回去；按返回鍵關閉時則不用。
      if (history.state?.artwork && !closingFromHistory) history.back();
      closingFromHistory = false;
      if (!artworkBodyLockStyles) return;
      Object.assign(document.body.style, artworkBodyLockStyles);
      artworkBodyLockStyles = null;
      // 網站設定了平滑捲動（scroll-behavior: smooth），解除鎖定時頁面會先回到最上面，
      // 若用一般的 scrollTo 就會看到畫面「從頭滑回去」；這裡指定瞬間跳回原位。
      window.scrollTo({ top: artworkPageScrollY, left: 0, behavior: 'instant' });
    });

    // 手機導覽：點選導覽項目後收合 Bootstrap 展開選單。
    // 選單展開時頁首會變很高；如果一邊收合一邊捲動，捲動目標是以「展開的高度」算的，收合後就會落在目標下方很多。
    // 所以先等選單收合完，再平滑捲到目標區塊。
    document.querySelectorAll('#siteNav .nav-link').forEach((link) => link.addEventListener('click', (event) => {
      const nav = document.querySelector('#siteNav');
      if (!nav.classList.contains('show')) return;
      const href = link.getAttribute('href') || '';
      const target = href.startsWith('#') && href.length > 1 ? document.querySelector(href) : null;
      const collapse = bootstrap.Collapse.getOrCreateInstance(nav);
      if (!target) { collapse.hide(); return; }
      event.preventDefault();
      nav.addEventListener('hidden.bs.collapse', () => {
        history.pushState(null, '', href);
        target.scrollIntoView({ behavior: 'smooth' });
      }, { once: true });
      collapse.hide();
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

    // 按瀏覽器的返回鍵：作品視窗開著就先關掉它。
    window.addEventListener('popstate', () => {
      if (!artworkModal.classList.contains('show') || history.state?.artwork) return;
      closingFromHistory = true;
      bootstrap.Modal.getInstance(artworkModal)?.hide();
    });
    // 減少動態效果：近期亮點輪播不自動換張。
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const highlights = document.querySelector('#highlightsCarousel');
      if (highlights) bootstrap.Carousel.getOrCreateInstance(highlights).pause();
    }
