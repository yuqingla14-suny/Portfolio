import * as THREE from 'three';

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $ = (s) => document.querySelector(s);
    const canvas = $('#world');
    const startBtn = $('.start');
    const statusEl = $('.status');
    const cardsEl = $('.cards');
    const resultActions = $('.result-actions');
    const againBtn = $('.again');
    const counter = $('.counter');
    const chiliFeedback = $('.chili-feedback');
    const track = (name, params) => { if (typeof window.gtag === 'function') window.gtag('event', name, params); };

    // ---------- 作品資料：與主頁同一份後台內容 ----------
    const asset = (value) => (/^(https?:|data:|\/)/.test(value || '') ? value : value || '');
    const safeUrl = (value) => { try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; } };
    // 依序嘗試：本機後台 API → 同網站的資料檔 → GitHub Pages 線上資料檔。
    // 直接用瀏覽器開檔案（file://）時，瀏覽器不允許讀本機 JSON，所以改讀線上那份。
    const ONLINE_CONTENT = 'https://yuqingla14-suny.github.io/Portfolio/Backend/data/site-content.json';
    async function loadContent() {
      // 只有本機後台才有 /api/content；線上網站直接讀資料檔，不必多等一次必定失敗的請求。
      const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
      const sources = location.protocol === 'file:' ? [ONLINE_CONTENT] : [...(local ? ['/api/content'] : []), 'Backend/data/site-content.json', ONLINE_CONTENT];
      for (const url of sources) {
        try { const r = await fetch(url, { cache: local ? 'no-store' : 'no-cache' }); if (r.ok) return await r.json(); } catch {}
      }
      return null;
    }
    // 每種作品類型對應一種圓潤食材。
    const KINDS = {
      video:    { label: '影片',     food: '小番茄',   color: '#ff7f96' },
      photo:    { label: '照片',     food: '櫻桃蘿蔔', color: '#f59ac6' },
      design:   { label: '平面設計', food: '檸檬',     color: '#ffe066' },
      painting: { label: '繪畫',     food: '藍莓',     color: '#a99bea' },
      project:  { label: '專案',     food: '酪梨',     color: '#a8d98a' },
      article:  { label: '文章',     food: '生菜葉',   color: '#7ccf6a' }
    };
    // 作品圖片可能是純路徑，也可能是「圖片＋說明」。
    const coverOf = (item) => { const first = item.images?.[0]; return (typeof first === 'string' ? first : first?.image) || ''; };
    function collectWorks(content) {
      const works = [];
      (content.gallery || []).forEach((item) => {
        const kind = KINDS[item.type] ? item.type : 'design';
        const image = coverOf(item);
        const video = item.type === 'video' ? safeUrl(item.videoUrl) : '';
        // 沙拉碗中的影像作品回到首頁作品集，並開啟與首頁卡片相同的作品視窗。
        const href = `index.html#gallery/${encodeURIComponent(item.id || item.title)}`;
        works.push({ kind, title: item.title, image, href, external: false });
      });
      (content.projects || []).filter((item) => item.visible !== false).forEach((item) => {
        works.push({ kind: 'project', title: item.title, image: coverOf(item), href: `projects/view.html?id=${encodeURIComponent(item.id)}`, external: false });
      });
      (content.articles || []).forEach((item) => {
        const image = item.images?.[0] || item.image || (item.sections || []).flatMap((s) => s.images || [])[0] || '';
        works.push({ kind: 'article', title: item.title, image, href: `article.html?id=${encodeURIComponent(item.id)}`, external: false });
      });
      return works.filter((w) => w.title);
    }

    // ---------- 場景 ----------
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
    catch {
      startBtn.textContent = '無法顯示 3D 畫面';
      statusEl.hidden = false;
      statusEl.textContent = '你的瀏覽器不支援 3D，可以直接看作品喔。';
      throw new Error('WebGL unavailable');
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, .1, 200);
    const LOOK_Y = 1;
    scene.add(new THREE.HemisphereLight(0xfffcec, 0xffc5de, 2.1));
    const sun = new THREE.DirectionalLight(0xfff6dc, 1.6);
    sun.position.set(4, 10, 8);
    scene.add(sun);

    // 圓潤卡通質感：兩階色塊 + 細細的柔和輪廓。
    const ramp = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255, 255, 255, 255, 255]), 2, 1, THREE.RGBAFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
    const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x8a6f8f, side: THREE.BackSide });
    const mats = new Map();
    const toon = (color) => {
      if (!mats.has(color)) mats.set(color, new THREE.MeshToonMaterial({ color, gradientMap: ramp }));
      return mats.get(color);
    };
    const blob = (geometry, color, outline = 1.05) => {
      const g = new THREE.Group();
      const ink = new THREE.Mesh(geometry, OUTLINE);
      ink.scale.setScalar(outline);
      g.add(ink, new THREE.Mesh(geometry, toon(color)));
      return g;
    };
    const sphere = new THREE.SphereGeometry(1, 32, 24);
    const part = (color, sx, sy, sz, x = 0, y = 0, z = 0, outline = 1.08) => {
      const p = blob(sphere, color, outline);
      p.scale.set(sx, sy, sz);
      p.position.set(x, y, z);
      return p;
    };

    // 六種食材：都由圓球捏出來，簡單、圓潤。
    const FOODS = {
      video: () => { const g = new THREE.Group(); g.add(part('#ff7f96', .62, .58, .62), part('#7ccf6a', .22, .07, .22, 0, .58, 0)); return g; },
      photo: () => { const g = new THREE.Group(); g.add(part('#f59ac6', .58, .54, .58), part('#fff5fa', .2, .14, .2, 0, -.5, 0), part('#7ccf6a', .09, .26, .09, 0, .68, 0)); return g; },
      design: () => { const g = new THREE.Group(); g.add(part('#ffe066', .78, .55, .55), part('#ffe066', .14, .12, .12, .78, 0, 0), part('#ffe066', .14, .12, .12, -.78, 0, 0)); return g; },
      painting: () => { const g = new THREE.Group(); g.add(part('#a99bea', .55, .52, .55), part('#7d6fd0', .16, .07, .16, 0, .5, 0)); return g; },
      project: () => { const g = new THREE.Group(); g.add(part('#a8d98a', .58, .74, .5, 0, 0, 0), part('#fff2b8', .42, .56, .2, 0, -.05, .36, 1.04), part('#c99566', .2, .2, .14, 0, -.16, .48, 1.06)); return g; },
      article: () => { const g = new THREE.Group(); g.add(part('#7ccf6a', .82, .26, .55), part('#b9e89a', .5, .2, .14, 0, .1, .02, 1.02)); g.rotation.x = .5; return g; }
    };
    // 辣椒是獨立障礙物，不代表任何作品。
    function makeChili() {
      const g = new THREE.Group();
      g.add(part('#e94e4e', .34, .72, .32, 0, -.12, 0));
      g.add(part('#f45a50', .25, .58, .25, .04, -.68, 0));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.25, .52, 24), toon('#dc3d43'));
      tip.position.set(.06, -1.18, 0);
      tip.rotation.z = Math.PI;
      g.add(tip);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.07, .11, .34, 12), toon('#58965b'));
      stem.position.set(-.03, .68, 0);
      stem.rotation.z = -.22;
      g.add(stem);
      return g;
    }

    // 沙拉碗：圓滾滾的碗身 + 黃色甜甜圈碗口，碗裡是幾團圓圓的生菜。
    const bowl = new THREE.Group();
    const BOWL_R = 2.35;
    const bowlProfile = [[0, -1.75], [1.1, -1.72], [1.75, -1.45], [2.2, -.9], [2.42, -.2], [2.42, 0], [2.18, 0], [2.0, -.55], [1.55, -1.15], [.8, -1.35], [0, -1.38]].map(([x, y]) => new THREE.Vector2(x, y));
    const bowlGeo = new THREE.LatheGeometry(bowlProfile, 64);
    const bowlColors = [];
    const zones = bowlProfile.map((_, j) => new THREE.Color(j <= 5 ? '#ffabd2' : '#fffcec'));
    for (let i = 0; i <= 64; i += 1) zones.forEach((c) => bowlColors.push(c.r, c.g, c.b));
    bowlGeo.setAttribute('color', new THREE.Float32BufferAttribute(bowlColors, 3));
    const bowlBody = new THREE.Group();
    const bowlInk = new THREE.Mesh(bowlGeo, OUTLINE); bowlInk.scale.setScalar(1.03);
    bowlBody.add(bowlInk, new THREE.Mesh(bowlGeo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide })));
    const rimGeo = new THREE.TorusGeometry(2.3, .2, 16, 64);
    rimGeo.rotateX(Math.PI / 2);
    const rim = blob(rimGeo, '#ffff80', 1.03);
    bowlBody.add(rim);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 + .3;
      const dot = new THREE.Mesh(sphere, toon(i % 2 ? '#fffcec' : '#c2e0ff'));
      dot.position.set(Math.cos(a) * 2.28, -.85, Math.sin(a) * 2.28);
      dot.lookAt(Math.cos(a) * 10, -.85 + 4, Math.sin(a) * 10);
      dot.scale.set(.2, .2, .04);
      bowlBody.add(dot);
    }
    // 預設食材：碗裡一開始就有的生菜團與小點綴（不是作品）。
    [[-1, .05, -.3, '#8fd16a'], [.9, .1, -.4, '#b9e89a'], [0, .2, -.9, '#7ccf6a'], [-.4, 0, .5, '#b9e89a'], [.6, -.05, .6, '#8fd16a'], [1.5, -.1, .1, '#7ccf6a'], [-1.6, -.15, .2, '#b9e89a']].forEach(([x, y, z, c]) => {
      bowlBody.add(part(c, .75, .45, .7, x, y, z, 1.06));
    });
    bowlBody.add(part('#ff7f96', .28, .26, .28, -.2, .42, .15), part('#ffe066', .3, .2, .22, .55, .38, -.1), part('#fff2b8', .22, .18, .22, -.8, .35, -.5));
    bowl.add(bowlBody);
    scene.add(bowl);

    // ---------- 版面：依螢幕比例決定鏡頭距離與遊戲範圍 ----------
    const view = { halfW: 10, halfH: 8, bottom: -7, top: 9, mobile: false };
    function resize() {
      const w = innerWidth, h = innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      // 直式螢幕把鏡頭拉遠，讓左右至少有 5.6 單位可以移動碗。
      const dist = Math.max(20, 5.6 / (tanV * camera.aspect));
      camera.position.set(0, LOOK_Y + 2.4, dist);
      camera.lookAt(0, LOOK_Y, 0);
      camera.updateProjectionMatrix();
      view.halfH = tanV * dist;
      view.halfW = view.halfH * camera.aspect;
      view.bottom = LOOK_Y - view.halfH;
      view.top = LOOK_Y + view.halfH;
      view.mobile = camera.aspect < .9;
      bowl.position.y = view.bottom + 2.6;
      bowlLimit = view.halfW - BOWL_R - .3;
    }
    let bowlLimit = 8;
    resize();
    addEventListener('resize', resize);

    // ---------- 控制碗 ----------
    let targetX = 0, keyDir = 0;
    const screenToWorldX = (clientX) => ((clientX / innerWidth) * 2 - 1) * view.halfW;
    addEventListener('pointermove', (e) => { if (state === 'play' && (e.pointerType === 'mouse' || e.buttons)) targetX = screenToWorldX(e.clientX); });
    canvas.addEventListener('pointerdown', (e) => { if (state === 'play') targetX = screenToWorldX(e.clientX); });
    addEventListener('keydown', (e) => {
      if (state !== 'play') return;
      if (e.key === 'ArrowLeft' || e.key === 'a') { keyDir = -1; e.preventDefault(); }
      if (e.key === 'ArrowRight' || e.key === 'd') { keyDir = 1; e.preventDefault(); }
    });
    addEventListener('keyup', (e) => { if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) keyDir = 0; });

    // ---------- 遊戲狀態 ----------
    // 規則：限時 7 秒，接到幾個就看幾件作品。
    const GAME_TIME = 7;
    let works = [], state = 'intro', queue = [], falling = [], caught = [], spawnTimer = 0, bounce = 0, timeLeft = GAME_TIME, shownTime = '';
    const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    function nextWork() {
      const taken = new Set([...caught, ...falling].map((f) => f.work));
      for (let tries = 0; tries < works.length * 2; tries += 1) {
        if (!queue.length) queue = shuffle(works);
        const w = queue.shift();
        if (!taken.has(w)) return w;
      }
      return null;
    }
    function spawn() {
      if (Math.random() < .35) {
        const mesh = makeChili();
        const s = 1.05;
        mesh.scale.setScalar(s);
        const x = (Math.random() * 2 - 1) * Math.max(1, view.halfW - 1.4);
        mesh.position.set(x, view.top + 1.2, 0);
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        scene.add(mesh);
        const fallTime = reduce ? 4 : 2.3 + Math.random() * .8;
        falling.push({ mesh, work: null, isChili: true, x, speed: (view.halfH * 2) / fallTime, sway: Math.random() * Math.PI * 2, spin: new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(2.4), prevY: mesh.position.y, size: s });
        return;
      }
      const work = nextWork();
      if (!work) return;
      const mesh = FOODS[work.kind]();
      const s = 1.1 + Math.random() * .2;
      mesh.scale.setScalar(s);
      const x = (Math.random() * 2 - 1) * Math.max(1, view.halfW - 1.4);
      mesh.position.set(x, view.top + 1.2, 0);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      scene.add(mesh);
      // 掉落速度：約 2.3～3.1 秒落完整個畫面（減少動態效果時放慢）。
      const fallTime = reduce ? 4 : 2.3 + Math.random() * .8;
      falling.push({ mesh, work, isChili: false, x, speed: (view.halfH * 2) / fallTime, sway: Math.random() * Math.PI * 2, spin: new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(2.4), prevY: mesh.position.y, size: s });
    }
    function catchIt(f) {
      falling.splice(falling.indexOf(f), 1);
      const n = caught.length;
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.3;
      bowl.attach(f.mesh);
      f.from = f.mesh.position.clone();
      f.to = new THREE.Vector3(Math.cos(a) * r, .5 + (n % 3) * .12 + Math.floor(n / 5) * .14, Math.sin(a) * r * .6);
      f.t = 0;
      caught.push(f);
      bounce = 1;
      updateCounter();
      counter.classList.remove('bump'); void counter.offsetWidth; counter.classList.add('bump');
      track('salad_catch', { item_title: f.work.title });
    }
    function updateCounter() {
      $('.counter-num').textContent = caught.length;
    }
    let chiliFeedbackTimer;
    function hitChili(f) {
      falling.splice(falling.indexOf(f), 1);
      scene.remove(f.mesh);
      const lost = caught.length;
      caught.forEach((item) => item.mesh.removeFromParent());
      caught = [];
      updateCounter();
      bounce = 1;
      chiliFeedback.hidden = false;
      clearTimeout(chiliFeedbackTimer);
      chiliFeedbackTimer = setTimeout(() => { if (state === 'play') chiliFeedback.hidden = true; }, 1500);
      track('salad_chili_hit', { lost_count: lost, time_remaining: Number(timeLeft.toFixed(1)) });
    }
    function updateTimer() {
      const text = Math.max(0, timeLeft).toFixed(1);
      if (text === shownTime) return;
      shownTime = text;
      $('.counter-time').textContent = text;
      counter.classList.toggle('hurry', timeLeft <= 3);
    }

    // ---------- 時間到：接到的作品放大浮在空中 ----------
    let cards = [];
    const result = $('.result');
    // 把螢幕座標換成 z=1 平面上的 3D 座標。
    const tmpV = new THREE.Vector3(), tmpDir = new THREE.Vector3();
    function screenToWorld(sx, sy, z = 1) {
      tmpV.set((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1, .5).unproject(camera);
      tmpDir.copy(tmpV).sub(camera.position).normalize();
      const t = (z - camera.position.z) / tmpDir.z;
      return camera.position.clone().addScaledVector(tmpDir, t);
    }
    // 隨意散落：在可用範圍內隨機擺放，彼此不重疊，也避開上方標題與下方沙拉碗。
    const rnd = (a, b) => a + Math.random() * (b - a);
    function scatter(n, boxW, boxH, x0, x1, y0, y1, avoid) {
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const placed = [];
        for (let i = 0; i < n; i += 1) {
          let spot = null;
          for (let t = 0; t < 300 && !spot; t += 1) {
            const x = rnd(x0, x1 - boxW), y = rnd(y0, y1 - boxH);
            const clear = (r, pad) => x + boxW + pad < r.x || x > r.x + r.w + pad || y + boxH + pad < r.y || y > r.y + r.h + pad;
            if (placed.every((p) => clear({ x: p.x, y: p.y, w: boxW, h: boxH }, 18)) && avoid.every((r) => clear(r, 10))) spot = { x, y };
          }
          if (!spot) break;
          placed.push(spot);
        }
        if (placed.length === n) return placed;
      }
      return null;
    }
    // 依接到的數量排版：桌面 3 件以內用大卡片，其餘用橫式小卡，全部隨意散落。
    function revealLayout(n) {
      const W = innerWidth, H = innerHeight;
      const ppu = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - 1));
      const scaleFor = (px) => px / (1.25 * ppu);
      const bowlBox = { x: W / 2 - 240, y: H - 290, w: 480, h: 290 };
      const titleBox = { x: W / 2 - 260, y: 50, w: 520, h: 60 };
      if (!view.mobile && n <= 3) {
        // 大卡片：食材在上、卡片在下，一組約 250×400。
        const boxW = 250, boxH = 400;
        const spots = scatter(n, boxW, boxH, 30, W - 30, 100, H - 40, [bowlBox, titleBox]);
        const gap = Math.min(W * .3, 420);
        return Array.from({ length: n }, (_, i) => {
          const cx = spots ? spots[i].x + boxW / 2 : W / 2 + (i - (n - 1) / 2) * gap + rnd(-30, 30);
          const top = spots ? spots[i].y : H * .3 - 75 + rnd(-40, 40);
          return { item: screenToWorld(cx + rnd(-14, 14), top + 75), scale: scaleFor(150), compact: false, cx, cy: top + 170, rot: 0 };
        });
      }
      if (!view.mobile) {
        // 橫式小卡：食材在左、卡片在右，一組約 300×104。
        const boxW = 300, boxH = 104, itemPx = 70;
        const spots = scatter(n, boxW, boxH, 30, W - 30, 110, H - 30, [bowlBox, titleBox]);
        if (spots) {
          return spots.map(({ x, y }) => ({ item: screenToWorld(x + 8 + itemPx / 2, y + boxH / 2 + rnd(-12, 12)), scale: scaleFor(itemPx), compact: true, cx: x + itemPx + 16, cy: y + boxH / 2, cw: boxW - itemPx - 22, th: 64, rot: 0 }));
        }
      }
      // 放不下隨機位置時（或手機單欄），用錯落的排列：每列左右錯開、帶一點角度。
      const top = view.mobile ? 108 : 120;
      const bottom = H - (view.mobile ? 200 : 230);
      const avail = Math.max(120, bottom - top);
      const cellTarget = view.mobile ? 999 : 310;
      const cols = view.mobile ? 1 : Math.max(1, Math.min(n, Math.floor((W - 80) / cellTarget)));
      const rows = Math.ceil(n / cols);
      const cellW = view.mobile ? (W - 24) / cols : cellTarget;
      const cellH = Math.min(view.mobile ? 104 : 118, avail / rows);
      const left0 = (W - cols * cellW) / 2;
      const top0 = top + (avail - rows * cellH) / 2;
      const itemPx = Math.min(70, cellH * .72);
      const shiftX = view.mobile ? 10 : 24;
      return Array.from({ length: n }, (_, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const dx = rnd(-shiftX, shiftX), dy = view.mobile ? 0 : rnd(-10, 10);
        const cellX = left0 + col * cellW + dx, cy = top0 + row * cellH + cellH / 2 + dy;
        return { item: screenToWorld(cellX + 8 + itemPx / 2, cy + rnd(-6, 6)), scale: scaleFor(itemPx), compact: true, cx: cellX + itemPx + 16, cy, cw: cellW - itemPx - 22 - shiftX, th: Math.max(36, Math.min(64, cellH - 18)), rot: 0 };
      });
    }
    // 手機上每件至少要 78px 高，放不下就改用清單模式。
    const needsList = (n) => view.mobile && (innerHeight - 308) / n < 78;
    let listMode = false;
    function applyLayout(animate) {
      cardsEl.classList.toggle('list', listMode);
      if (listMode) {
        cards.forEach((card) => { card.classList.add('compact'); card.style.transform = ''; card.style.rotate = ''; card.style.setProperty('--th', '56px'); });
        return;
      }
      const slots = revealLayout(caught.length);
      caught.forEach((f, i) => {
        const slot = slots[i];
        f.from = f.mesh.position.clone();
        f.to = slot.item;
        f.fromScale = f.mesh.scale.x;
        f.toScale = slot.scale;
        f.fromQuat = f.mesh.quaternion.clone();
        f.t = animate ? 0 : .999;
        const card = cards[i];
        if (!card) return;
        card.classList.toggle('compact', slot.compact);
        card.style.rotate = `${slot.rot.toFixed(1)}deg`;
        if (slot.compact) {
          card.style.setProperty('--cw', `${Math.round(slot.cw)}px`);
          card.style.setProperty('--th', `${Math.round(slot.th)}px`);
          card.style.transform = `translate(${slot.cx}px, ${slot.cy}px) translateY(-50%)`;
        } else {
          card.style.transform = `translate(${slot.cx}px, ${slot.cy}px) translateX(-50%)`;
        }
      });
    }
    function timeUp() {
      if (state !== 'play') return;
      state = 'ending';
      timeLeft = 0;
      updateTimer();
      falling.forEach((f) => { f.leaving = true; });
      setTimeout(reveal, reduce ? 100 : 700);
    }
    function reveal() {
      state = 'reveal';
      document.body.classList.remove('playing');
      document.body.classList.add('revealed');
      targetX = 0;
      result.hidden = false;
      result.classList.toggle('empty', caught.length === 0);
      if (!caught.length) {
        result.innerHTML = '時間到！這次沒有接到作品<small>再試一次，移動碗去接住掉下來的食材吧！</small>';
      } else {
        result.textContent = `時間到！你接到了 ${caught.length} 件作品`;
      }
      listMode = needsList(caught.length);
      caught.forEach((f, i) => {
        // 清單模式時食材留在碗裡，其餘情況飛出來浮在卡片旁。
        f.stay = listMode;
        if (!listMode) scene.attach(f.mesh);
        f.tilt = f.work.kind === 'article' ? 1.05 : .15;
        f.delay = Math.min(i * .1, .8);
        f.phase = Math.random() * 6;
      });
      cards = caught.map((f) => buildCard(f.work));
      applyLayout(true);
      setTimeout(() => {
        cards.forEach((card) => card.classList.add('show'));
        resultActions.hidden = false;
        (cards[0] || resultActions.querySelector('.return')).focus({ preventScroll: true });
      }, reduce ? 0 : 900);
      track('salad_reveal', { count: caught.length, items: caught.map((f) => f.work.title).join(' / ') });
    }
    addEventListener('resize', () => { if (state === 'reveal') applyLayout(false); });
    function buildCard(work) {
      const kind = KINDS[work.kind];
      const card = document.createElement('a');
      card.className = 'work-card';
      card.href = work.href;
      if (work.external) { card.target = '_blank'; card.rel = 'noopener noreferrer'; }
      const thumb = document.createElement('span');
      thumb.className = 'work-thumb';
      thumb.style.setProperty('--thumb', kind.color);
      if (work.image) { const img = document.createElement('img'); img.src = asset(work.image); img.alt = ''; thumb.append(img); }
      else thumb.textContent = kind.label;
      const text = document.createElement('span');
      text.className = 'work-text';
      const label = document.createElement('span');
      label.className = 'work-kind';
      label.style.setProperty('--dot', kind.color);
      label.innerHTML = '<i></i>';
      label.append(`${kind.food} · ${kind.label}`);
      const title = document.createElement('p');
      title.className = 'work-title';
      title.textContent = work.title;
      const go = document.createElement('span');
      go.className = 'work-go';
      go.textContent = work.external ? '開新分頁觀看 ↗' : '前往作品 →';
      text.append(label, title, go);
      card.append(thumb, text);
      card.addEventListener('click', () => track('salad_open_work', { item_title: work.title, item_type: kind.label }));
      cardsEl.append(card);
      return card;
    }
    const swing = new THREE.Quaternion();
    const swingEuler = new THREE.Euler();

    // ---------- 開始與重玩 ----------
    function start() {
      const intro = $('.intro');
      intro.classList.add('leaving');
      setTimeout(() => { intro.hidden = true; }, reduce ? 0 : 350);
      begin();
    }
    function begin() {
      caught.forEach((f) => scene.remove(f.mesh));
      falling.forEach((f) => scene.remove(f.mesh));
      cardsEl.replaceChildren();
      cardsEl.classList.remove('list');
      listMode = false;
      cards = []; caught = []; falling = []; queue = shuffle(works);
      resultActions.hidden = true;
      chiliFeedback.hidden = true;
      clearTimeout(chiliFeedbackTimer);
      result.hidden = true;
      document.body.classList.remove('revealed');
      document.body.classList.add('playing');
      state = 'play';
      timeLeft = GAME_TIME;
      shownTime = '';
      spawnTimer = .15;
      updateCounter();
      updateTimer();
      track('salad_start', {});
    }
    startBtn.addEventListener('click', start);
    againBtn.addEventListener('click', () => begin());

    // ---------- 動畫迴圈 ----------
    const clock = new THREE.Clock();
    function frame() {
      const dt = Math.min(clock.getDelta(), .05);
      const time = clock.elapsedTime;
      // 碗跟著滑鼠／手指平滑移動。
      if (keyDir) targetX += keyDir * 16 * dt;
      targetX = THREE.MathUtils.clamp(targetX, -bowlLimit, bowlLimit);
      const before = bowl.position.x;
      bowl.position.x += (targetX - bowl.position.x) * Math.min(1, dt * 14);
      const lean = THREE.MathUtils.clamp((bowl.position.x - before) / Math.max(dt, .001) * -.012, -.25, .25);
      bowl.rotation.z += (lean - bowl.rotation.z) * .2;
      bounce = Math.max(0, bounce - dt * 3.5);
      bowlBody.scale.set(1 + bounce * .08, 1 - Math.sin(bounce * Math.PI) * .12, 1 + bounce * .08);
      if (state === 'intro' && !reduce) bowl.position.x = Math.sin(time * .8) * Math.min(3, bowlLimit);

      if (state === 'play') {
        timeLeft -= dt;
        updateTimer();
        if (timeLeft <= 0) timeUp();
        spawnTimer -= dt;
        if (spawnTimer <= 0 && falling.length < 6) { spawn(); spawnTimer = reduce ? 1 : .38 + Math.random() * .25; }
      }
      const rimY = bowl.position.y + .1;
      for (const f of [...falling]) {
        const m = f.mesh;
        f.prevY = m.position.y;
        m.position.y -= f.speed * dt;
        m.position.x = f.x + (reduce ? 0 : Math.sin(time * 1.6 + f.sway) * .35);
        if (!reduce) { m.rotation.x += f.spin.x * dt; m.rotation.y += f.spin.y * dt; m.rotation.z += f.spin.z * dt; }
        if (f.leaving) {
          m.scale.multiplyScalar(1 - Math.min(1, dt * 5));
          if (m.scale.x < .05) { scene.remove(m); falling.splice(falling.indexOf(f), 1); }
          continue;
        }
        // 食材或辣椒穿過碗口高度、而且落在碗口範圍內，就算碰到。
        if (state === 'play' && f.prevY > rimY - .4 && m.position.y <= rimY + .3 && Math.abs(m.position.x - bowl.position.x) < BOWL_R - .15) {
          if (f.isChili) hitChili(f); else catchIt(f);
          continue;
        }
        if (m.position.y < view.bottom - 2) { scene.remove(m); falling.splice(falling.indexOf(f), 1); }
      }
      caught.forEach((f) => {
        const m = f.mesh;
        if (state === 'reveal' && !f.stay) {
          f.delay -= dt;
          if (f.delay > 0) return;
          f.t = Math.min(1, f.t + dt / (reduce ? .01 : .9));
          const k = 1 - Math.pow(1 - f.t, 3);
          m.position.lerpVectors(f.from, f.to, k);
          m.position.y += Math.sin(k * Math.PI) * 1.2 + (reduce ? 0 : Math.sin(time * 1.4 + f.phase) * .12 * k);
          m.scale.setScalar(f.fromScale + (f.toScale - f.fromScale) * k);
          // 轉回正面朝向鏡頭，再輕輕左右擺動，讓食材看得出是什麼。
          swing.setFromEuler(swingEuler.set(f.tilt, reduce ? 0 : Math.sin(time * 1.2 + f.phase) * .45 * k, 0));
          m.quaternion.slerpQuaternions(f.fromQuat, swing, k);
        } else if (f.t < 1) {
          // 落進碗裡的小彈跳。
          f.t = Math.min(1, f.t + dt / .3);
          m.position.lerpVectors(f.from, f.to, f.t);
          m.position.y += Math.sin(f.t * Math.PI) * .5;
          m.scale.setScalar(f.size * (1 - .4 * f.t));
        }
      });
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    // ---------- 載入作品後才能開始 ----------
    loadContent().then((content) => {
      works = content ? collectWorks(content) : [];
      if (!works.length) {
        startBtn.textContent = '作品載入失敗';
        statusEl.hidden = false;
        statusEl.textContent = '請重新整理頁面，或直接看作品。';
        return;
      }
      startBtn.disabled = false;
      startBtn.textContent = '開始接食材';
      startBtn.focus({ preventScroll: true });
      updateCounter();
    });
