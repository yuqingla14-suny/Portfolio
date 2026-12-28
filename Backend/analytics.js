window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
// 文章與專案詳細頁的標題要等資料載入後才知道：先不送出 page_view，
// 由 Backend/site.js 換好標題後呼叫 startAnalytics()，只送一筆正確標題的瀏覽紀錄。
let analyticsStarted = false;
window.startAnalytics = function startAnalytics() {
  if (analyticsStarted) return;
  analyticsStarted = true;
  gtag('config', 'G-J8JHYSSPBG');
};
if (!/\/(?:projects\/view|article)\.html$/.test(location.pathname)) window.startAnalytics();
