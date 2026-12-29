// 子頁（文章、專案）共用頁尾：與首頁最後的「聯絡我」區塊相同，讓換頁後頁面結尾看起來是同一個網站。
// 內容的文字與工具清單，之後仍由 site.js 依後台資料更新。若修改首頁 index.html 的聯絡區塊，這裡也要同步。
(() => {
  const holder = document.querySelector('[data-site-footer]');
  if (!holder) return;
  holder.outerHTML = `<section class="contact-section" id="contact">
      <div class="contact-shade"></div>
      <div class="container contact-content">
        <div class="contact-layout">
          <div class="contact-main">
            <span class="section-tag">06 · Contact</span>
            <h2>一起創造<br>更多故事吧。</h2>
            <p class="contact-en">Let's create more stories together!</p>
            <div class="contact-links"><a class="email-pill" href="mailto:yuqing.la14@nycu.edu.tw">yuqing.la14@nycu.edu.tw</a><a class="contact-social" href="https://lin.ee/7c4GCPZ" target="_blank" rel="noopener" aria-label="LINE"><i class="fa-brands fa-line" aria-hidden="true"></i></a><a class="contact-social" href="https://www.instagram.com/sunny_00917?dlrf=MXdubW83d2swejkxdA%3D%3D&amp;utm_source=qr" target="_blank" rel="noopener" aria-label="Instagram"><i class="fa-brands fa-instagram" aria-hidden="true"></i></a></div>
          </div>
          <!-- 工具清單：呈現影像設計、內容企劃與數位創作能力。 -->
          <aside class="toolbox-card" aria-labelledby="toolbox-title">
            <p class="toolbox-eyebrow">MY TOOLBOX</p>
            <h3 id="toolbox-title">我的工具與能力</h3>
            <div class="toolbox-group">
              <h4>影像與設計</h4>
              <ul class="toolbox-list"><li>Photoshop</li><li>Illustrator</li><li>Premiere</li></ul>
            </div>
            <div class="toolbox-group">
              <h4>內容與企劃</h4>
              <ul class="toolbox-list"><li>採訪</li><li>文字編輯</li><li>企劃提案</li></ul>
            </div>
            <div class="toolbox-group">
              <h4>數位創作</h4>
              <ul class="toolbox-list"><li>AI 應用</li><li>網頁設計</li></ul>
            </div>
            <div class="toolbox-form-row"><a class="toolbox-form-link" href="https://docs.google.com/forms/d/e/1FAIpQLSfVWkWDIlLq1k-1gvTJ2PdDZnfMWaX7makNi1rNTJEJUR9kBw/viewform?usp=dialog" target="_blank" rel="noopener noreferrer"><span>填寫聯絡表單</span><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a></div>
          </aside>
        </div>
        <footer>© 2026 桑尼的作品集</footer>
      </div>
    </section>`;
})();
