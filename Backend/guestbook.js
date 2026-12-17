// 留言便利貼：留言存在 Supabase，所有訪客看到同一面留言牆。
// 設定方式見 Backend/README.md。anon key 本來就是公開金鑰，權限由 guestbook.sql 的 RLS 規則控管。
// 未填設定時，會暫時退回瀏覽器 localStorage（只有自己看得到）。
const GUESTBOOK_CONFIG = {
  supabaseUrl: 'https://ekhvwigfbfxcgvaaxxdu.supabase.co',
  supabaseAnonKey: 'sb_publishable_K2V6hWR0gHlQoJQHDUVsuw_XWKYJXRF'   // publishable key（公開金鑰）
};

(() => {
  const messageInput = document.querySelector('#guestMessage');
  const nameInput = document.querySelector('#guestName');
  const characterCount = document.querySelector('#characterCount');
  const guestNotes = document.querySelector('#guestNotes');
  const guestForm = document.querySelector('#guestForm');
  const formStatus = document.querySelector('#formStatus');
  const submitButton = guestForm?.querySelector('button[type="submit"]');
  if (!guestForm || !guestNotes) return;

  const colors = ['note-yellow', 'note-pink', 'note-blue', 'note-green', 'note-orange', 'note-lilac'];
  const MAX_NOTES = 6;
  const COOLDOWN_MS = 30 * 1000;
  const lastPostKey = 'yuqing-guestbook-last-post';
  const localKey = 'yuqing-portfolio-sticky-notes-v2';
  const remote = Boolean(GUESTBOOK_CONFIG.supabaseUrl && GUESTBOOK_CONFIG.supabaseAnonKey);
  const endpoint = remote ? `${GUESTBOOK_CONFIG.supabaseUrl.replace(/\/$/, '')}/rest/v1/guestbook_notes` : '';
  // 新版 publishable key 不是 JWT，只放在 apikey 標頭；舊版 anon key（eyJ 開頭）才需要 Authorization。
  const key = GUESTBOOK_CONFIG.supabaseAnonKey;
  const headers = remote ? {
    apikey: key,
    ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
    'Content-Type': 'application/json'
  } : {};

  // 讀取留言：回傳由新到舊的留言陣列。
  async function loadNotes() {
    if (!remote) return JSON.parse(localStorage.getItem(localKey) || '[]');
    const response = await fetch(`${endpoint}?select=name,message,created_at&order=created_at.desc&limit=${MAX_NOTES}`, { headers });
    if (!response.ok) throw new Error(`讀取失敗 ${response.status}`);
    return response.json();
  }
  // 新增留言。
  async function addNote(note) {
    if (!remote) {
      const saved = JSON.parse(localStorage.getItem(localKey) || '[]');
      saved.unshift(note);
      localStorage.setItem(localKey, JSON.stringify(saved.slice(0, 20)));
      return;
    }
    const response = await fetch(endpoint, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(note) });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      // 資料庫的頻率限制（guestbook-rate-limit.sql）會回傳 rate_limited。
      if (result.message === 'rate_limited') throw Object.assign(new Error('rate_limited'), { rateLimited: true });
      throw new Error(`新增失敗 ${response.status}`);
    }
  }

  // 留言牆繪製：最多六張便利貼，維持原本的排列方式。
  function renderNotes(notes) {
    guestNotes.replaceChildren();
    notes.slice(0, MAX_NOTES).forEach((note, index) => {
      const card = document.createElement('article');
      card.className = `sticky-note ${colors[index % colors.length]}`;
      const message = document.createElement('p');
      message.textContent = note.message;
      const author = document.createElement('span');
      author.textContent = `— ${note.name || '訪客'}`;
      card.append(message, author);
      guestNotes.prepend(card);
    });
  }
  async function refresh() {
    try { renderNotes(await loadNotes()); }
    catch { formStatus.textContent = '留言牆暫時載入不了，請稍後再試。'; }
  }

  messageInput.addEventListener('input', () => { characterCount.textContent = `${messageInput.value.length} / 160`; });
  guestForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = messageInput.value.trim().slice(0, 160);
    const name = nameInput.value.trim().slice(0, 20);
    if (!message) return;
    // 防洗版：同一個瀏覽器 30 秒內只能貼一次。
    const last = Number(localStorage.getItem(lastPostKey) || 0);
    if (Date.now() - last < COOLDOWN_MS) { formStatus.textContent = '貼得太快囉，休息一下再貼吧！'; return; }
    submitButton.disabled = true;
    formStatus.textContent = '正在貼上…';
    try {
      await addNote({ name, message });
      localStorage.setItem(lastPostKey, String(Date.now()));
      guestForm.reset();
      characterCount.textContent = '0 / 160';
      formStatus.textContent = '便利貼貼好了，謝謝你！';
      await refresh();
    } catch (error) {
      formStatus.textContent = error.rateLimited
        ? '留言牆現在有點擠，過幾分鐘再來貼吧！'
        : '目前無法儲存留言，請稍後再試。';
    } finally {
      submitButton.disabled = false;
    }
  });

  refresh();
})();
