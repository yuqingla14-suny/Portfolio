(() => {
      const params = new URLSearchParams(location.search);
      const canvas = document.querySelector('#postcardCanvas');
      const ctx = canvas.getContext('2d');
      const image = new Image();
      const status = document.querySelector('#postcardStatus');
      const downloadButton = document.querySelector('#downloadButton');
      const shareButton = document.querySelector('#shareButton');
      const layoutSelect = document.querySelector('#layoutSelect');
      const messageInput = document.querySelector('#messageInput');
      const fontSelect = document.querySelector('#fontSelect');
      const fontSizeInput = document.querySelector('#fontSize');
      const photoSizeInput = document.querySelector('#photoSize');
      const showDateInput = document.querySelector('#showDate');
      const showSignatureTitleInput = document.querySelector('#showSignatureTitle');
      const signatureDateInput = document.querySelector('#signatureDate');
      const signatureTitleInput = document.querySelector('#signatureTitle');
      const signatureOptions = document.querySelector('#signatureOptions');
      const signatureDateField = document.querySelector('#signatureDateField');
      const signatureTitleField = document.querySelector('#signatureTitleField');
      const canvasEditToggle = document.querySelector('#canvasEditToggle');
      const showStampInput = document.querySelector('#showStamp');
      const showPostmarkInput = document.querySelector('#showPostmark');
      const stampImage = new Image();
      const postmarkImage = new Image();
      stampImage.src = 'images/郵票-optimized.png';
      postmarkImage.src = 'images/郵戳-optimized.png';
      const postcardMain = document.querySelector('.postcard-main');
      const postcardPreview = document.querySelector('.postcard-preview');
      const postcardControls = document.querySelector('.postcard-controls');
      let WIDTH = canvas.width;
      let HEIGHT = canvas.height;
      const postcardCoffee = '#4b2e0b';
      let frameColor = 'none';
      let imageLoaded = false;
      let renderId = 0;
      let photoScale = 1;
      let photoOffset = { x: 0, y: 0 };
      let textOffset = { x: 0, y: 0 };
      let activeObject = 'text';
      const decorations = {
        stamp: { x: 0.71, y: 0.16 },
        postmark: { x: 0.65, y: 0.34 }
      };
      const decorationBounds = new WeakMap();
      let decorationRects = {};
      let photoRect = null;
      let textRect = null;
      let drag = null;
      const touchEditing = matchMedia('(hover: none)').matches;
      let canvasEditing = !touchEditing;
      canvasEditToggle.hidden = !touchEditing;
      canvas.style.touchAction = canvasEditing ? 'none' : 'pan-y';

      let editorZoom = 1;
      function syncVerticalPreviewSize() {
        if (!postcardMain.classList.contains('is-vertical-postcard') || window.innerWidth <= 700) {
          postcardPreview.style.width = '';
          postcardPreview.style.height = '';
          return;
        }
        const height = postcardControls.offsetHeight;
        postcardPreview.style.height = `${height}px`;
        postcardPreview.style.width = `${height * WIDTH / HEIGHT}px`;
      }
      function fitEditorToViewport() {
        postcardMain.style.zoom = '1';
        requestAnimationFrame(() => {
          syncVerticalPreviewSize();
          // 手機版可以往下捲，不縮小編輯區，文字維持和網頁版相同的大小。
          if (window.innerWidth <= 700) {
            editorZoom = 1;
            alignReturnLink();
            return;
          }
          const top = postcardMain.getBoundingClientRect().top;
          const marginBottom = parseFloat(getComputedStyle(postcardMain).marginBottom) || 0;
          const availableHeight = Math.max(180, window.innerHeight - top - 12);
          const naturalHeight = postcardMain.scrollHeight + marginBottom;
          editorZoom = Math.min(1, availableHeight / naturalHeight);
          postcardMain.style.zoom = String(editorZoom);
          alignReturnLink();
        });
      }
      // 明信片會隨視窗縮放，返回連結每次都重新對齊明信片的左緣。
      function alignReturnLink() {
        const link = document.querySelector('.postcard-return');
        link.style.marginLeft = '0';
        const offset = postcardPreview.getBoundingClientRect().left - link.getBoundingClientRect().left;
        link.style.marginLeft = `${offset}px`;
      }
      fitEditorToViewport();
      new ResizeObserver(() => {
        syncVerticalPreviewSize();
        fitEditorToViewport();
      }).observe(postcardControls);

      function roundedRect(context, x, y, width, height, radius) {
        const r = Math.min(radius, width / 2, height / 2);
        context.beginPath();
        context.roundRect(x, y, width, height, r);
      }
      function drawCover(img, area, scale, offset) {
        ctx.fillStyle = '#fffcec';
        ctx.fillRect(area.x, area.y, area.w, area.h);
        const fit = Math.max(area.w / img.naturalWidth, area.h / img.naturalHeight) * scale;
        const width = img.naturalWidth * fit;
        const height = img.naturalHeight * fit;
        const x = area.x + (area.w - width) / 2 + offset.x;
        const y = area.y + (area.h - height) / 2 + offset.y;
        ctx.save();
        ctx.beginPath();
        ctx.rect(area.x, area.y, area.w, area.h);
        ctx.clip();
        ctx.drawImage(img, x, y, width, height);
        ctx.restore();
        return { x, y, w: width, h: height, clipArea: area };
      }
      const fontFamily = () => `"${fontSelect.value}", "Noto Sans TC", sans-serif`;
      function getArtworkBounds(asset) {
        if (decorationBounds.has(asset)) return decorationBounds.get(asset);
        let bounds = { x: 0, y: 0, w: asset.naturalWidth, h: asset.naturalHeight };
        try {
          const scan = document.createElement('canvas');
          scan.width = asset.naturalWidth;
          scan.height = asset.naturalHeight;
          const scanContext = scan.getContext('2d', { willReadFrequently: true });
          scanContext.drawImage(asset, 0, 0);
          const pixels = scanContext.getImageData(0, 0, scan.width, scan.height).data;
          let left = scan.width, top = scan.height, right = -1, bottom = -1;
          for (let y = 0; y < scan.height; y += 1) {
            for (let x = 0; x < scan.width; x += 1) {
              if (pixels[(y * scan.width + x) * 4 + 3] <= 8) continue;
              left = Math.min(left, x); top = Math.min(top, y);
              right = Math.max(right, x); bottom = Math.max(bottom, y);
            }
          }
          if (right >= left && bottom >= top) bounds = { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
        } catch (error) {
          console.warn('無法讀取裝飾圖透明邊界，改用原圖範圍繪製。', error);
        }
        decorationBounds.set(asset, bounds);
        return bounds;
      }
      function drawDecorations(showGuides) {
        decorationRects = {};
        [['stamp', stampImage, showStampInput], ['postmark', postmarkImage, showPostmarkInput]].forEach(([name, asset, input]) => {
          if (!input.checked || !asset.complete || !asset.naturalWidth) return;
          const placement = decorations[name];
          const artwork = getArtworkBounds(asset);
          const targetWidth = Math.min(WIDTH, HEIGHT) * (name === 'stamp' ? 0.208 : 0.32);
          const fit = targetWidth / artwork.w;
          const w = artwork.w * fit;
          const h = artwork.h * fit;
          const rect = { x: placement.x * WIDTH, y: placement.y * HEIGHT, w, h };
          ctx.drawImage(asset, artwork.x, artwork.y, artwork.w, artwork.h, rect.x, rect.y, rect.w, rect.h);
          decorationRects[name] = rect;
        });
      }
      function drawText(text, x, y, width, height) {
        if (!text.trim()) return null;
        const size = Number(fontSizeInput.value) * 1.75;
        ctx.fillStyle = postcardCoffee;
        ctx.font = `${size}px ${fontFamily()}`;
        ctx.textBaseline = 'top';
        const lineHeight = size * 1.5;
        const lines = [];
        for (const paragraph of text.split('\n')) {
          let line = '';
          for (const char of paragraph) {
            const next = line + char;
            if (line && ctx.measureText(next).width > width) { lines.push(line); line = char; }
            else line = next;
          }
          lines.push(line);
        }
        const maxLines = Math.max(1, Math.floor(height / lineHeight));
        const visibleLines = lines.slice(0, maxLines);
        if (lines.length > maxLines && visibleLines.length) {
          let last = visibleLines[visibleLines.length - 1];
          while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
          visibleLines[visibleLines.length - 1] = `${last}…`;
        }
        const blockHeight = visibleLines.length * lineHeight;
        let lineY = y + Math.max(0, (height - blockHeight) / 2);
        const firstY = lineY;
        let contentWidth = 0;
        visibleLines.forEach((line) => { ctx.fillText(line, x, lineY); contentWidth = Math.max(contentWidth, ctx.measureText(line).width); lineY += lineHeight; });
        return { x, y: firstY, w: contentWidth, h: blockHeight };
      }
      function drawWritingLines(rect) {
        if (!rect || rect.w <= 0 || rect.h <= 0) return;
        const spacing = Math.max(42, Number(fontSizeInput.value) * 1.75 * 1.5);
        ctx.save();
        ctx.beginPath();
        ctx.rect(rect.x, rect.y, rect.w, rect.h);
        ctx.clip();
        ctx.strokeStyle = 'rgba(160, 143, 105, .34)';
        ctx.lineWidth = 2;
        for (let y = rect.y + spacing; y < rect.y + rect.h; y += spacing) {
          ctx.beginPath();
          ctx.moveTo(rect.x, y);
          ctx.lineTo(rect.x + rect.w, y);
          ctx.stroke();
        }
        ctx.restore();
      }
      function drawSignature(rect) {
        if (!rect || (!showDateInput.checked && !showSignatureTitleInput.checked)) return;
        const date = signatureDateInput.value ? signatureDateInput.value.replaceAll('-', '/') : '';
        const title = signatureTitleInput.value.trim();
        const label = [showDateInput.checked ? date : '', showSignatureTitleInput.checked ? title : ''].filter(Boolean).join(' · ');
        if (!label) return;
        ctx.save();
        ctx.font = `${Math.max(22, Number(fontSizeInput.value) * .82)}px ${fontFamily()}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = postcardCoffee;
        const x = rect.x + rect.w;
        const y = rect.y + rect.h - 10;
        const textWidth = ctx.measureText(label).width;
        const fontHeight = Math.max(22, Number(fontSizeInput.value) * .82);
        ctx.fillStyle = '#fffcec';
        ctx.fillRect(x - textWidth - 10, y - fontHeight - 2, textWidth + 10, fontHeight + 8);
        ctx.fillStyle = postcardCoffee;
        ctx.fillText(label, x, y);
        ctx.restore();
      }
      function drawGuide(rect, color) {
        if (!rect) return;
        ctx.save();
        ctx.setLineDash([16, 12]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 6;
        ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
        ctx.restore();
      }
      function render(showGuides = true) {
        if (!imageLoaded) return;
        const id = ++renderId;
        ctx.clearRect(0, 0, WIDTH, HEIGHT);
        ctx.fillStyle = frameColor === 'none' ? '#fffcec' : frameColor;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        const border = frameColor === 'none' ? 0 : 34;
        const gap = 26;
        const innerX = border;
        const innerY = border;
        const innerW = WIDTH - border * 2;
        const innerH = HEIGHT - border * 2;
        const layout = layoutSelect.value;
        photoRect = null;
        textRect = null;
        ctx.save();
        ctx.beginPath();
        ctx.rect(border, border, WIDTH - border * 2, HEIGHT - border * 2);
        ctx.clip();
        ctx.fillStyle = '#fffcec';
        ctx.fillRect(border, border, WIDTH - border * 2, HEIGHT - border * 2);
        if (layout === 'left' || layout === 'right') {
          const photoW = Math.round(innerW * .49);
          const textBaseX = layout === 'left' ? innerX + photoW + gap : innerX + gap;
          const textW = innerW - photoW - gap - 48;
          const photoX = layout === 'left' ? innerX : innerX + innerW - photoW;
          photoRect = drawCover(image, { x: photoX, y: innerY, w: photoW, h: innerH }, photoScale, photoOffset);
          const writingRect = { x: textBaseX, y: innerY + 150, w: textW, h: innerH - 190 };
          drawWritingLines(writingRect);
          textRect = drawText(messageInput.value, writingRect.x + textOffset.x, writingRect.y + textOffset.y, writingRect.w, writingRect.h);
          drawSignature(writingRect);
        } else if (layout === 'top' || layout === 'bottom') {
          const photoH = Math.round(innerH * .48);
          const textH = innerH - photoH - gap - 48;
          const photoY = layout === 'top' ? innerY : innerY + innerH - photoH;
          const textBaseY = layout === 'top' ? photoY + photoH + gap : innerY + 48;
          photoRect = drawCover(image, { x: innerX, y: photoY, w: innerW, h: photoH }, photoScale, photoOffset);
          const textX = innerX + 54;
          const textW = innerW - 108;
          const writingRect = { x: textX, y: textBaseY, w: textW, h: textH };
          drawWritingLines(writingRect);
          textRect = drawText(messageInput.value, writingRect.x + textOffset.x, writingRect.y + textOffset.y, writingRect.w, writingRect.h);
          drawSignature(writingRect);
        } else {
          const fullX = border;
          const fullY = border;
          const fullW = WIDTH - border * 2;
          const fullH = HEIGHT - border * 2;
          photoRect = drawCover(image, { x: fullX, y: fullY, w: fullW, h: fullH }, photoScale, photoOffset);
          const panelW = Math.round(fullW * .64);
          const panelH = Math.round(fullH * .38);
          const panelX = fullX + 48;
          const panelY = fullY + fullH - panelH - 44;
          ctx.fillStyle = 'rgba(255,252,236,.94)';
          ctx.strokeStyle = frameColor === 'none' ? '#ffabd2' : frameColor;
          ctx.lineWidth = 4;
          roundedRect(ctx, panelX, panelY, panelW, panelH, 24);
          ctx.fill();
          ctx.stroke();
          const writingRect = { x: panelX + 34, y: panelY + 22, w: panelW - 68, h: panelH - 44 };
          drawWritingLines(writingRect);
          textRect = drawText(messageInput.value, writingRect.x + textOffset.x, writingRect.y + textOffset.y, writingRect.w, writingRect.h);
          drawSignature(writingRect);
        }
        drawDecorations(showGuides);
        ctx.restore();
        if (showGuides && activeObject === 'photo') drawGuide(photoRect?.clipArea || photoRect, '#e66fae');
        if (id !== renderId) return;
      }
      async function waitForFont() {
        const size = Number(fontSizeInput.value) * 1.75;
        try { await document.fonts.load(`${size}px ${fontFamily()}`, messageInput.value || '明信片'); } catch {}
        render();
      }
      function canvasBlob() {
        return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      }
      async function exportBlob() {
        try { await document.fonts.load(`${Number(fontSizeInput.value) * 1.75}px ${fontFamily()}`, messageInput.value || '明信片'); } catch {}
        render(false);
        const blob = await canvasBlob();
        render(true);
        return blob;
      }
      function downloadBlob(blob) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = '桑尼的明信片.png';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
      function syncPreview() {
        document.querySelector('#messageCount').textContent = `${messageInput.value.length} / 180`;
        document.querySelector('#fontSizeValue').textContent = `${fontSizeInput.value} px`;
        waitForFont();
      }
      function canvasPoint(event) {
        const rect = canvas.getBoundingClientRect();
        return { x: (event.clientX - rect.left) * WIDTH / rect.width, y: (event.clientY - rect.top) * HEIGHT / rect.height };
      }
      function contains(rect, point) {
        const bounds = rect?.clipArea || rect;
        return bounds && point.x >= bounds.x && point.x <= bounds.x + bounds.w && point.y >= bounds.y && point.y <= bounds.y + bounds.h;
      }
      function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
      canvas.addEventListener('pointerdown', (event) => {
        if (!imageLoaded) return;
        if (touchEditing && !canvasEditing) return;
        const point = canvasPoint(event);
        const selectedDecoration = Object.keys(decorationRects).reverse().find((name) => contains(decorationRects[name], point));
        const selected = selectedDecoration || (contains(textRect, point) ? 'text' : contains(photoRect, point) ? 'photo' : '');
        if (!selected) return;
        activeObject = selected;
        const rect = selected === 'text' ? textRect : selected === 'photo' ? photoRect : decorationRects[selected];
        const offset = selected === 'text' ? textOffset : selected === 'photo' ? photoOffset : { x: rect.x, y: rect.y };
        drag = { selected, point, startOffset: { ...offset }, baseRect: { x: rect.x - offset.x, y: rect.y - offset.y, w: rect.w, h: rect.h }, clipArea: rect.clipArea };
        canvas.setPointerCapture(event.pointerId);
        canvas.style.cursor = 'grabbing';
        render();
        event.preventDefault();
      });
      canvas.addEventListener('pointermove', (event) => {
        const point = canvasPoint(event);
        if (!drag) {
          canvas.style.cursor = contains(textRect, point) || contains(photoRect, point) || Object.values(decorationRects).some((rect) => contains(rect, point)) ? 'grab' : 'default';
          return;
        }
        const dx = point.x - drag.point.x;
        const dy = point.y - drag.point.y;
        const margin = 40;
        const horizontalBounds = drag.selected === 'stamp' || drag.selected === 'postmark'
          ? [24 - drag.baseRect.w, WIDTH - 24]
          : drag.selected === 'photo' && photoScale >= 1 && drag.clipArea
          ? [drag.clipArea.x + drag.clipArea.w - drag.baseRect.x - drag.baseRect.w, drag.clipArea.x - drag.baseRect.x]
          : [margin - drag.baseRect.x, WIDTH - margin - drag.baseRect.x - drag.baseRect.w];
        const verticalBounds = drag.selected === 'stamp' || drag.selected === 'postmark'
          ? [24 - drag.baseRect.h, HEIGHT - 24]
          : drag.selected === 'photo' && photoScale >= 1 && drag.clipArea
          ? [drag.clipArea.y + drag.clipArea.h - drag.baseRect.y - drag.baseRect.h, drag.clipArea.y - drag.baseRect.y]
          : [margin - drag.baseRect.y, HEIGHT - margin - drag.baseRect.y - drag.baseRect.h];
        const next = {
          x: clamp(drag.startOffset.x + dx, horizontalBounds[0], horizontalBounds[1]),
          y: clamp(drag.startOffset.y + dy, verticalBounds[0], verticalBounds[1])
        };
        if (drag.selected === 'text') textOffset = next;
        else if (drag.selected === 'photo') photoOffset = next;
        else { decorations[drag.selected].x = next.x / WIDTH; decorations[drag.selected].y = next.y / HEIGHT; }
        render();
      });
      function endDrag() { if (drag) { drag = null; canvas.style.cursor = 'grab'; render(); } }
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);
      canvas.addEventListener('lostpointercapture', endDrag);
      canvasEditToggle.addEventListener('click', () => {
        canvasEditing = !canvasEditing;
        canvas.style.touchAction = canvasEditing ? 'none' : 'pan-y';
        canvasEditToggle.setAttribute('aria-pressed', String(canvasEditing));
        canvasEditToggle.textContent = canvasEditing ? '完成拖曳編輯' : '開始拖曳編輯';
        if (!canvasEditing) endDrag();
      });

      document.querySelectorAll('.palette-button').forEach((button) => button.addEventListener('click', () => {
        frameColor = button.dataset.color;
        document.querySelectorAll('.palette-button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        render();
      }));
      layoutSelect.addEventListener('change', () => { photoOffset = { x: 0, y: 0 }; textOffset = { x: 0, y: 0 }; render(); });
      messageInput.addEventListener('input', syncPreview);
      fontSelect.addEventListener('change', syncPreview);
      fontSizeInput.addEventListener('input', syncPreview);
      function syncSignatureControls() {
        signatureOptions.hidden = false;
        signatureDateField.hidden = false;
        signatureTitleField.hidden = false;
        signatureDateInput.disabled = !showDateInput.checked;
        signatureTitleInput.disabled = !showSignatureTitleInput.checked;
        render();
      }
      const today = new Date();
      signatureDateInput.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      showDateInput.addEventListener('change', syncSignatureControls);
      showSignatureTitleInput.addEventListener('change', syncSignatureControls);
      showStampInput.addEventListener('change', render);
      showPostmarkInput.addEventListener('change', render);
      [stampImage, postmarkImage].forEach((asset) => asset.addEventListener('load', render));
      [stampImage, postmarkImage].forEach((asset) => asset.addEventListener('error', () => {
        status.textContent = '郵票或郵戳素材載入失敗，請確認 PNG 檔案仍在 images 資料夾。';
      }));
      signatureDateInput.addEventListener('input', render);
      signatureTitleInput.addEventListener('input', render);
      syncSignatureControls();
      photoSizeInput.addEventListener('input', () => {
        photoScale = Number(photoSizeInput.value) / 100;
        document.querySelector('#photoSizeValue').textContent = `${photoSizeInput.value}%`;
        render();
      });
      image.addEventListener('load', () => {
        const sourceIsPortrait = image.naturalHeight > image.naturalWidth;
        postcardMain.classList.toggle('is-horizontal-postcard', sourceIsPortrait);
        postcardMain.classList.toggle('is-vertical-postcard', !sourceIsPortrait);
        WIDTH = sourceIsPortrait ? 1748 : 1240;
        HEIGHT = sourceIsPortrait ? 1240 : 1748;
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        canvas.parentElement.style.aspectRatio = `${WIDTH} / ${HEIGHT}`;
        const allowedLayouts = sourceIsPortrait ? ['left', 'right'] : ['top', 'bottom'];
        Array.from(layoutSelect.options).forEach((option) => {
          option.hidden = !allowedLayouts.includes(option.value);
        });
        layoutSelect.value = sourceIsPortrait ? 'left' : 'top';
        imageLoaded = true;
        syncVerticalPreviewSize();
        fitEditorToViewport();
        downloadButton.disabled = false;
        shareButton.disabled = false;
        status.textContent = '';
        waitForFont();
      });
      window.addEventListener('resize', fitEditorToViewport);
      image.addEventListener('error', () => {
        status.textContent = '這張照片目前無法載入，請回到精選影像重新選擇。';
        downloadButton.disabled = true;
        shareButton.disabled = true;
      });
      downloadButton.addEventListener('click', async () => {
        if (!imageLoaded) return;
        const blob = await exportBlob();
        if (!blob) { status.textContent = '圖片匯出失敗，請再試一次。'; return; }
        downloadBlob(blob);
        status.textContent = '明信片 PNG 已下載。';
      });
      shareButton.addEventListener('click', async () => {
        if (!imageLoaded) return;
        const blob = await exportBlob();
        if (!blob) { status.textContent = '圖片匯出失敗，請再試一次。'; return; }
        const file = new File([blob], '桑尼的明信片.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] }) && navigator.share) {
          try {
            await navigator.share({ files: [file], title: '桑尼的明信片' });
            status.textContent = '已開啟分享選單。';
          } catch (error) {
            if (error.name !== 'AbortError') status.textContent = '分享失敗，可以改用下載 PNG。';
          }
        } else {
          downloadBlob(blob);
          status.textContent = '這個瀏覽器不支援直接分享，已下載 PNG；可從照片分享選單傳送。';
        }
      });

      // 明信片一定要從作品視窗的「做成明信片」進來；沒有帶照片（或照片不在 images/ 底下）就回到作品牆。
      const backToGallery = () => location.replace('index.html#gallery');
      const imagePath = params.get('image') || '';
      const imageBase = new URL('images/', location.href);
      try {
        const candidate = new URL(imagePath, location.href);
        if (imagePath && candidate.origin === location.origin && candidate.pathname.startsWith(imageBase.pathname) && /\.(?:webp|png|jpe?g)$/i.test(candidate.pathname)) image.src = candidate.href;
        else backToGallery();
      } catch { backToGallery(); }
    })();
