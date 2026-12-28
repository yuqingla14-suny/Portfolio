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
  const expandButton = document.querySelector('#guestNotesExpand');
  const submitButton = guestForm?.querySelector('button[type="submit"]');
  if (!guestForm || !guestNotes) return;

  const colors = ['note-yellow', 'note-pink', 'note-blue', 'note-green', 'note-orange', 'note-lilac'];
  const PREVIEW_NOTES = 6;
  const COOLDOWN_MS = 30 * 1000;
  const lastPostKey = 'yuqing-guestbook-last-post';
  const localKey = 'yuqing-portfolio-sticky-notes-v2';
  const ownedTokensKey = 'yuqing-guestbook-owned-note-tokens-v1';
  const remote = Boolean(GUESTBOOK_CONFIG.supabaseUrl && GUESTBOOK_CONFIG.supabaseAnonKey);
  const endpoint = remote ? `${GUESTBOOK_CONFIG.supabaseUrl.replace(/\/$/, '')}/rest/v1/guestbook_notes` : '';
  // 新版 publishable key 不是 JWT，只放在 apikey 標頭；舊版 anon key（eyJ 開頭）才需要 Authorization。
  const key = GUESTBOOK_CONFIG.supabaseAnonKey;
  const headers = remote ? {
    apikey: key,
    ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
    'Content-Type': 'application/json'
  } : {};

  function ownedTokens() {
    try { return JSON.parse(localStorage.getItem(ownedTokensKey) || '{}'); }
    catch { return {}; }
  }
  function newDeleteToken() {
    return [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  // 讀取留言：回傳由新到舊的留言陣列。
  async function loadNotes() {
    if (!remote) {
      const notes = JSON.parse(localStorage.getItem(localKey) || '[]');
      let changed = false;
      notes.forEach((note) => { if (!note.id) { note.id = crypto.randomUUID(); changed = true; } });
      if (changed) localStorage.setItem(localKey, JSON.stringify(notes));
      return notes;
    }
    const response = await fetch(`${endpoint}?select=id,name,message,created_at&order=created_at.desc`, { headers });
    if (!response.ok) throw new Error(`讀取失敗 ${response.status}`);
    return response.json();
  }
  // 新增留言。
  async function addNote(note, deleteToken) {
    if (!remote) {
      const saved = JSON.parse(localStorage.getItem(localKey) || '[]');
      const created = { ...note, id: crypto.randomUUID(), created_at: new Date().toISOString() };
      saved.unshift(created);
      localStorage.setItem(localKey, JSON.stringify(saved));
      return created;
    }
    // 只要求回傳 id：訪客沒有讀取 owner_token_hash、hidden、ip_hash 欄位的權限，回傳全部欄位會被拒絕（42501）。
    const response = await fetch(`${endpoint}?select=id`, { method: 'POST', headers: { ...headers, Prefer: 'return=representation' }, body: JSON.stringify({ ...note, owner_token_hash: await tokenHash(deleteToken) }) });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      // 資料庫的頻率限制（guestbook-rate-limit.sql）會回傳 rate_limited。
      if (result.message === 'rate_limited') throw Object.assign(new Error('rate_limited'), { rateLimited: true });
      throw new Error(`新增失敗 ${response.status}`);
    }
    return (await response.json())[0];
  }
  async function tokenHash(token) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  async function deleteNote(id) {
    if (!remote) {
      const notes = JSON.parse(localStorage.getItem(localKey) || '[]').filter((note) => String(note.id) !== String(id));
      localStorage.setItem(localKey, JSON.stringify(notes));
      return;
    }
    const token = ownedTokens()[id];
    if (!token) throw new Error('找不到這則留言的刪除憑證。');
    const response = await fetch(`${GUESTBOOK_CONFIG.supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/delete_guestbook_note`, {
      method: 'POST', headers, body: JSON.stringify({ p_note_id: id, p_owner_token_hash: await tokenHash(token) })
    });
    if (!response.ok) throw new Error(`刪除失敗 ${response.status}`);
    const result = await response.json();
    if (result !== true) throw new Error('無法刪除此留言。');
    const tokens = ownedTokens();
    delete tokens[id];
    localStorage.setItem(ownedTokensKey, JSON.stringify(tokens));
  }

  // 初始顯示最新六則；其餘留言可由訪客展開查看。
  function renderNotes(notes) {
    guestNotes.replaceChildren();
    if (!notes.length) {
      const empty = document.createElement('p');
      empty.className = 'note-empty';
      empty.textContent = '牆上還空空的，來貼第一張便利貼吧！';
      guestNotes.append(empty);
    }
    notes.forEach((note, index) => {
      const card = document.createElement('article');
      card.className = `sticky-note ${colors[index % colors.length]}`;
      card.hidden = !expanded && index >= PREVIEW_NOTES;
      const message = document.createElement('p');
      message.textContent = note.message;
      const author = document.createElement('span');
      author.textContent = `— ${note.name || '訪客'}`;
      card.append(message, author);
      if (!remote || ownedTokens()[note.id]) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'sticky-note-delete';
        remove.dataset.deleteNote = note.id;
        remove.textContent = '刪除';
        remove.setAttribute('aria-label', '刪除自己張貼的便利貼');
        card.append(remove);
      }
      guestNotes.append(card);
    });
    expandButton.hidden = notes.length <= PREVIEW_NOTES;
    expandButton.setAttribute('aria-expanded', String(expanded));
    expandButton.textContent = expanded ? '收合留言' : `展開更多留言（還有 ${notes.length - PREVIEW_NOTES} 則）`;
  }
  let expanded = false;
  expandButton.addEventListener('click', () => {
    expanded = !expanded;
    guestNotes.querySelectorAll('.sticky-note').forEach((card, index) => {
      card.hidden = !expanded && index >= PREVIEW_NOTES;
    });
    expandButton.setAttribute('aria-expanded', String(expanded));
    expandButton.textContent = expanded ? '收合留言' : `展開更多留言（還有 ${guestNotes.querySelectorAll('.sticky-note').length - PREVIEW_NOTES} 則）`;
  });
  async function refresh() {
    try { expanded = false; renderNotes(await loadNotes()); }
    catch {
      formStatus.textContent = '留言牆暫時載入不了，請稍後再試。';
      if (!guestNotes.querySelector('.sticky-note')) guestNotes.innerHTML = '<p class="note-empty">便利貼暫時載入不了，請稍後重新整理。</p>';
    }
  }

  messageInput.addEventListener('input', () => { characterCount.textContent = `${messageInput.value.length} / 160`; });
  guestNotes.addEventListener('click', async (event) => {
    const remove = event.target.closest('[data-delete-note]');
    if (!remove || !window.confirm('確定刪除這張便利貼嗎？刪除後無法復原。')) return;
    remove.disabled = true;
    try {
      await deleteNote(remove.dataset.deleteNote);
      formStatus.textContent = '便利貼已刪除。';
      await refresh();
    } catch {
      formStatus.textContent = '目前無法刪除留言，請稍後再試。';
      remove.disabled = false;
    }
  });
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
      const deleteToken = newDeleteToken();
      const created = await addNote({ name, message }, deleteToken);
      if (remote && created?.id != null) {
        const tokens = ownedTokens();
        tokens[created.id] = deleteToken;
        localStorage.setItem(ownedTokensKey, JSON.stringify(tokens));
      }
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
