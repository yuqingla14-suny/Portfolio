const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const authPanel = $('#authPanel');
const dashboard = $('#dashboard');
const authForm = $('#authForm');
const statusMessage = $('#statusMessage');
let content;
// 打開後台時 GitHub 上網站資料的版本編號；存檔時用來確認期間沒有被別處修改，避免舊資料蓋掉新資料。
let loadedContentSha = null;
let setupMode = false;
let githubMode = false;
const REPOSITORY_OWNER = 'yuqingla14-suny';
const REPOSITORY_NAME = 'Portfolio';
const REPOSITORY_BRANCH = 'main';
const CONTENT_PATH = 'Backend/data/site-content.json';
const GITHUB_TOKEN_KEY = 'sunny-portfolio-github-token';
const GUESTBOOK_ADMIN_TOKEN_KEY = 'sunny-guestbook-admin-token';
const GUESTBOOK_SUPABASE_URL = 'https://ekhvwigfbfxcgvaaxxdu.supabase.co';
const GUESTBOOK_SUPABASE_KEY = 'sb_publishable_K2V6hWR0gHlQoJQHDUVsuw_XWKYJXRF';

// 各區塊可修改的標題文字；這裡的文字與 index.html 相同，尚未在後台儲存過時用來預先填入。
const SECTION_DEFAULTS = {
  about: { label: '關於我', nav: '關於', title: '關於我', subtitle: 'About Me', intro: '' },
  highlights: { label: '近期亮點', title: '近期亮點', subtitle: 'Recent Highlights', intro: '' },
  gallery: { label: '精選作品', nav: '影像', title: '精選作品', subtitle: 'Featured Gallery', intro: '' },
  projects: { label: '專案作品', nav: '專案', title: '專案作品', subtitle: 'Selected Projects', intro: '' },
  journal: { label: '最新文章', nav: '文章', title: '最新文章', subtitle: 'Latest Stories', intro: '' },
  guestbook: { label: '留言便利貼', nav: '便利貼', title: '留言便利貼', subtitle: 'Leave a Sticky Note', intro: '隨意留下你的想法或想說的話，我會把它貼在這面牆上。' },
  contact: { label: '聯絡我', nav: '聯絡我', title: '一起做點\n有趣的事吧。', subtitle: "Let's make something fun together!", intro: '' }
};

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function lines(value) { return (Array.isArray(value) ? value : []).join('\n'); }
// 標籤：文章（content.articleTags）與精選作品（content.galleryTags）各自記錄所有開過的標籤，
// 每個項目用勾選的方式挑選（可多選），新標籤輸入一次之後就能直接點選。
const DEFAULT_ARTICLE_TAGS = ['報導', '筆記', '觀點'];
const TAG_KEYS = { articles: 'articleTags', gallery: 'galleryTags' };
const TAG_UNITS = { articles: '篇', gallery: '件' };
function tagList(kind) {
  const key = TAG_KEYS[kind];
  if (!Array.isArray(content[key])) content[key] = kind === 'articles' ? [...DEFAULT_ARTICLE_TAGS] : [];
  return content[key];
}
function tagChipsMarkup(kind, selected = []) {
  const registry = tagList(kind);
  // 項目用過、但標籤清單裡沒有的標籤也要列出來，避免勾選狀態被默默丟掉。
  const all = [...registry, ...selected.filter((tag) => !registry.includes(tag))];
  return all.map((tag) => `<label class="tag-chip"><input type="checkbox" data-item-tag value="${escapeHtml(tag)}" ${selected.includes(tag) ? 'checked' : ''}><span>${escapeHtml(tag)}</span></label>`).join('')
    || '<span class="muted">還沒有標籤，請在下方新增。</span>';
}
function tagPickerMarkup(kind, selected, title, placeholder) {
  return `<div class="article-tags wide"><strong>${title}</strong><div class="tag-chip-list" data-tag-chips>${tagChipsMarkup(kind, selected)}</div><div class="tag-add"><input type="text" data-new-tag maxlength="30" placeholder="${placeholder}"><button class="button light" type="button" data-add-tag>＋ 新增並勾選</button></div></div>`;
}
function renderTagRegistry() {
  for (const [kind, selector] of [['articles', '#tagRegistry'], ['gallery', '#galleryTagRegistry']]) {
    const holder = $(selector);
    if (!holder) continue;
    const used = (tag) => content[kind].filter((item) => (item.tags || []).includes(tag)).length;
    holder.innerHTML = tagList(kind).map((tag) => `<span class="tag-registry-item"><strong>${escapeHtml(tag)}</strong><small>${used(tag)} ${TAG_UNITS[kind]}</small><button type="button" data-remove-tag="${escapeHtml(tag)}" data-tag-kind="${kind}" aria-label="刪除標籤 ${escapeHtml(tag)}" title="從標籤清單刪除">×</button></span>`).join('') || '<span class="muted">目前沒有標籤。</span>';
  }
}
function field(label, name, value, options = {}) {
  const className = options.wide ? 'wide' : '';
  if (options.select) {
    const choices = options.select.map(([key, text]) => `<option value="${key}" ${value === key ? 'selected' : ''}>${text}</option>`).join('');
    return `<label class="${className}">${label}<select name="${name}">${choices}</select></label>`;
  }
  const control = options.multiline
    ? `<textarea name="${name}" rows="${options.rows || 4}">${escapeHtml(value)}</textarea>`
    : `<input name="${name}" value="${escapeHtml(value)}" ${options.type ? `type="${options.type}"` : ''}>`;
  return `<label class="${className}">${label}${control}</label>`;
}
// 圖片可能是舊格式的純路徑，統一轉成「圖片＋說明」。
const imageEntry = (entry) => typeof entry === 'string' ? { image: entry, description: '' } : { image: entry.image, description: entry.description || '' };
function imageList(images = []) {
  return `<ul class="image-list highlight-image-list">${images.map(imageEntry).map(({ image, description }, index) => `<li class="image-item highlight-image-item" data-highlight-image="${index}"><img src="../${escapeHtml(image)}" alt="已上傳的圖片 ${index + 1}"><button type="button" class="highlight-drag-handle" draggable="true" data-drag-highlight="${index}" aria-label="拖曳調整第 ${index + 1} 張圖片順序" title="拖曳調整順序">⠿</button><button type="button" data-remove-image="${index}" aria-label="移除圖片">×</button><label class="highlight-caption-field">圖片說明<textarea rows="2" data-highlight-caption="${index}" maxlength="240" placeholder="補充這張照片的活動、角色或亮點">${escapeHtml(description)}</textarea></label></li>`).join('')}</ul>`;
}
// 圖片編輯區：近期亮點、精選作品與專案作品共用，圖片資料暫存在外層的 data-images。
const imageOwner = (node) => node.closest('.editor-card, [data-image-owner]');
const readImages = (owner) => JSON.parse(owner.dataset.images || '[]').map(imageEntry);
function writeImages(owner, images) {
  owner.dataset.images = JSON.stringify(images);
  owner.querySelector('.image-list').outerHTML = imageList(images);
}
function guestbookAdminHeaders() {
  return {
    apikey: GUESTBOOK_SUPABASE_KEY,
    'Content-Type': 'application/json',
    ...(GUESTBOOK_SUPABASE_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${GUESTBOOK_SUPABASE_KEY}` } : {})
  };
}
async function guestbookAdminRpc(functionName, body) {
  const response = await fetch(`${GUESTBOOK_SUPABASE_URL}/rest/v1/rpc/${functionName}`, {
    method: 'POST', headers: guestbookAdminHeaders(), body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || `留言管理失敗（${response.status}）。`);
  return result;
}
function renderGuestbookAdminNotes(notes) {
  const holder = $('#guestbookAdminList');
  holder.replaceChildren();
  if (!notes.length) {
    holder.innerHTML = '<p class="muted">目前沒有留言。</p>';
    return;
  }
  const dateFormat = new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeStyle: 'short' });
  notes.forEach((note) => {
    const item = document.createElement('article');
    item.className = `guestbook-admin-item${note.hidden ? ' is-hidden' : ''}`;
    const copy = document.createElement('div');
    copy.className = 'guestbook-admin-copy';
    const message = document.createElement('p');
    message.textContent = note.message;
    const metadata = document.createElement('small');
    metadata.textContent = `— ${note.name || '訪客'} · ${dateFormat.format(new Date(note.created_at))} · ${note.hidden ? '已隱藏' : '公開顯示'}`;
    copy.append(message, metadata);
    const actions = document.createElement('div');
    actions.className = 'guestbook-admin-actions';
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.className = 'button secondary';
    toggle.dataset.guestbookAction = note.hidden ? 'show' : 'hide';
    toggle.dataset.noteId = note.id;
    toggle.textContent = note.hidden ? '恢復顯示' : '隱藏';
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'button danger';
    remove.dataset.guestbookAction = 'delete';
    remove.dataset.noteId = note.id;
    remove.textContent = '永久刪除';
    actions.append(toggle, remove);
    item.append(copy, actions);
    holder.append(item);
  });
}
async function loadGuestbookAdminNotes() {
  const token = $('#guestbookAdminToken').value.trim() || sessionStorage.getItem(GUESTBOOK_ADMIN_TOKEN_KEY) || '';
  const status = $('#guestbookAdminStatus');
  if (!token) { status.textContent = '請輸入留言管理密鑰。'; return; }
  status.textContent = '正在載入留言…';
  try {
    const notes = await guestbookAdminRpc('admin_list_guestbook', { p_token: token });
    if (!Array.isArray(notes)) throw new Error('留言管理 API 回傳格式錯誤。');
    sessionStorage.setItem(GUESTBOOK_ADMIN_TOKEN_KEY, token);
    $('#guestbookAdminToken').value = token;
    renderGuestbookAdminNotes(notes);
    status.textContent = `已載入 ${notes.length} 則留言。`;
  } catch (error) {
    status.textContent = error.message.includes('管理密鑰錯誤')
      ? '管理密鑰錯誤，請確認已完成 Supabase 管理設定。'
      : error.message;
  }
}
function sectionImageList(images = []) {
  return `<ul class="article-section-image-list" data-section-image-list>${images.map((src, index) => `<li class="article-section-image-item" draggable="true" data-image-src="${escapeHtml(src)}" data-section-image="${index}" title="拖曳可移動或排序圖片"><img src="../${escapeHtml(src)}" alt="段落圖片 ${index + 1}"><button type="button" data-remove-section-image="${index}" aria-label="移除此段落圖片">×</button></li>`).join('')}</ul>`;
}
function articleSectionMarkup(section = {}, index = 0) {
  const images = section.images || [];
  return `<div class="article-section-editor" data-article-section draggable="false">
    <div class="article-section-editor-heading"><button class="section-drag-handle" type="button" draggable="true" data-drag-section title="拖曳可調整段落順序">⠿ 文章段落 ${index + 1}</button><button class="remove-button" type="button" data-remove-section>移除此段</button></div>
    ${field('小標題（可留空）','sectionHeading',section.heading || '')}
    ${field('內文','sectionBody',section.body || '',{multiline:true,wide:true,rows:5})}
    <div class="article-section-image-tools" data-section-images="${escapeHtml(JSON.stringify(images))}">
      <div class="article-section-image-heading"><strong>此段落圖片</strong><label class="button secondary upload-button">上傳圖片（可多選）<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden data-upload-section></label></div>
      ${sectionImageList(images)}
    </div>
  </div>`;
}
function cardMarkup(kind, item, index) {
  const names = { gallery: '精選作品', projects: '專案作品', articles: '文章' };
  const images = kind === 'articles' ? (item.images || (item.image ? [item.image] : [])) : (item.images || []).map(imageEntry);
  const imageHelp = kind === 'gallery'
    ? '第一張是首頁封面；影片作品的其他圖片會排在影片後面。拖曳左上角的 ⠿ 可調整順序。'
    : '第一張是首頁封面，其他圖片會在專案頁輪播。拖曳左上角的 ⠿ 可調整順序。';
  let fields = '';
  if (kind === 'gallery') {
    fields = field('作品中文標題','title',item.title) + field('作品英文標題','englishTitle',item.englishTitle)
      + field('作品類型','type',item.type,{select:[['video','影片'],['photo','照片'],['design','平面設計'],['painting','繪畫']]})
      + tagPickerMarkup('gallery', item.tags || [], '作品標籤（可多選；會顯示成作品視窗裡的粉色小字，也能被首頁搜尋找到）', '新增標籤，例如：紀錄片、水彩、導演') + field('滑過圖片時的一句故事（選填，建議 25 字內）','hook',item.hook || '',{wide:true}) + field('作品內文','description',item.description,{multiline:true,wide:true,rows:4})
      + field('YouTube 內嵌連結（影片作品）','videoUrl',item.videoUrl || '',{wide:true});
  } else if (kind === 'projects') {
    fields = field('作品中文標題','title',item.title) + field('作品英文標題','englishTitle',item.englishTitle)
      + field('標籤（每行一個）','tags',lines(item.tags),{multiline:true,rows:2}) + field('年份','year',item.year)
      + field('專案連結（選填，需含 http:// 或 https://）','link',item.link || '',{type:'url',wide:true})
      + field('首頁卡片的一句開場（選填，建議 40 字內）','hook',item.hook || '',{wide:true})
      + field('作品介紹','description',item.description,{multiline:true,wide:true,rows:5})
      + `<label class="checkbox-field wide"><input type="checkbox" name="visible" ${item.visible !== false ? 'checked' : ''}>顯示於首頁專案區</label>`;
  } else {
    fields = field('文章標題','title',item.title) + field('文章副標題','subtitle',item.subtitle)
      + field('日期（顯示在文章頁左側，建議 2026.08）','date',item.date) + field('列表小標（顯示在首頁文章列表，自己輸入，例如：專題報導）','category',item.category)
      + tagPickerMarkup('articles', item.tags || [], '文章標籤（可多選；只在首頁篩選與文章頁左側顯示）', '新增標籤，例如：訪談')
      + field('列表摘要','summary',item.summary,{wide:true})
      + `<div class="article-sections wide"><div class="article-sections-heading"><strong>文章段落與圖片</strong><button class="button light" type="button" data-add-section>＋ 新增小標題與內文</button></div><div class="article-sections-list">${(() => {
        const sections = (item.sections || (item.content ? [{ heading: '', body: item.content }] : [{ heading: '', body: '' }])).map((section) => ({ ...section, images: section.images || [] }));
        const legacyImages = item.images || (item.image ? [item.image] : []);
        if (legacyImages.length && !sections.some((section) => section.images.length)) sections[0].images = legacyImages;
        return sections.map((section, sectionIndex) => articleSectionMarkup(section, sectionIndex)).join('');
      })()}</div></div>`;
  }
  const heading = item.title || `${names[kind]} ${index + 1}`;
  return `<article class="editor-card" data-kind="${kind}" data-id="${escapeHtml(item.id)}" data-images="${escapeHtml(JSON.stringify(images))}">
    <div class="card-top"><h3>${escapeHtml(heading)}</h3><button class="remove-button" type="button" data-remove-card>刪除此${names[kind]}</button></div>
    <div class="card-fields">${fields}</div>
    ${kind === 'articles' ? '' : `<div class="image-tools"><strong class="image-editor-title">作品圖片</strong><p class="muted">${imageHelp}</p><label class="button secondary upload-button">上傳圖片（可多選）<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden data-upload></label>${imageList(images)}</div>`}
  </article>`;
}
function hashtagMarkup(entry = {}) {
  const { text = '', note = '' } = typeof entry === 'string' ? { text: entry } : entry;
  return `<div class="hashtag-editor" data-hashtag>
    <label>Hashtag（不用輸入 #）<input data-hashtag-text maxlength="180" value="${escapeHtml(text)}"></label>
    <label>點擊後跳出的說明<textarea data-hashtag-note rows="3" maxlength="500" placeholder="留空的話，這個 hashtag 就不能點">${escapeHtml(note)}</textarea></label>
    <div class="hashtag-editor-actions"><button class="button light" type="button" data-move-hashtag>↑ 上移</button><button class="remove-button" type="button" data-remove-hashtag>刪除</button></div>
  </div>`;
}
// 我的工具與能力：分組列出工具，每個工具可附一段點擊後顯示的說明。
const DEFAULT_TOOLBOX = { title: '我的工具與能力', groups: [
  { title: '影像與設計', tools: ['Photoshop', 'Illustrator', 'Premiere'].map((name) => ({ name, note: '' })) },
  { title: '內容與企劃', tools: ['採訪', '文字編輯', '企劃提案'].map((name) => ({ name, note: '' })) },
  { title: '數位創作', tools: ['AI 應用', '網頁設計'].map((name) => ({ name, note: '' })) }
] };
function toolMarkup(tool = {}) {
  return `<div class="tool-editor" data-tool>
    <label>工具／能力名稱<input data-tool-name maxlength="60" value="${escapeHtml(tool.name || '')}"></label>
    <label>點擊後跳出的說明<textarea data-tool-note rows="2" maxlength="500" placeholder="留空的話，這個項目就不能點">${escapeHtml(tool.note || '')}</textarea></label>
    <div class="hashtag-editor-actions"><button class="button light" type="button" data-move-tool>↑ 上移</button><button class="remove-button" type="button" data-remove-tool>刪除</button></div>
  </div>`;
}
function toolGroupMarkup(group = {}) {
  return `<div class="tool-group-editor" data-tool-group>
    <div class="tool-group-heading"><label>分類名稱<input data-tool-group-title maxlength="60" value="${escapeHtml(group.title || '')}"></label>
      <div class="hashtag-editor-actions"><button class="button light" type="button" data-move-tool-group>↑ 上移分類</button><button class="remove-button" type="button" data-remove-tool-group>刪除分類</button></div></div>
    <div class="tool-list" data-tool-list>${(group.tools || []).map(toolMarkup).join('')}</div>
    <button class="button secondary" type="button" data-add-tool>＋ 新增工具</button>
  </div>`;
}
function sectionTextMarkup(key) {
  const { label, ...defaults } = SECTION_DEFAULTS[key];
  const value = { ...defaults, ...content.sections?.[key] };
  return `<div class="editor-card" data-section-text="${key}">
    <div class="card-top"><h3>${label}</h3></div>
    <div class="card-fields">
      ${field('標題（可換行）', 'title', value.title, { multiline: true, rows: 2 })}
      ${field('英文副標', 'subtitle', value.subtitle)}
      ${'nav' in defaults ? field('導覽列名稱', 'nav', value.nav) : ''}
      ${field('標題下的引言（留空就不顯示）', 'intro', value.intro, { multiline: true, wide: true, rows: 2 })}
    </div>
  </div>`;
}
function render() {
  $('#aboutName').value = content.about.name || '';
  $('#announcement').value = content.about.announcement || '';
  $('#announcementVisible').checked = content.about.announcementVisible !== false;
  $('#aboutLabels').value = lines(content.about.labels);
  $('#aboutHashtags').innerHTML = (content.about.hashtags || []).map(hashtagMarkup).join('');
  const toolbox = content.toolbox || DEFAULT_TOOLBOX;
  $('#toolboxTitle').value = toolbox.title || '';
  $('#toolboxGroups').innerHTML = (toolbox.groups || []).map(toolGroupMarkup).join('');
  $('#sectionTextCards').innerHTML = Object.keys(SECTION_DEFAULTS).map(sectionTextMarkup).join('');
  $('#aboutBio').value = content.about.bio || '';
  writeImages($('#aboutHighlightImages'), (content.about.highlights || []).map(imageEntry));
  for (const kind of ['gallery', 'projects', 'articles']) {
    const holder = $(`#${kind === 'gallery' ? 'galleryCards' : kind === 'projects' ? 'projectCards' : 'articleCards'}`);
    holder.innerHTML = content[kind].map((item, index) => cardMarkup(kind, item, index)).join('') || '<p class="muted">目前沒有內容，按右上方按鈕新增。</p>';
  }
  renderTagRegistry();
}
function collect() {
  const next = structuredClone(content);
  next.about.name = $('#aboutName').value.trim();
  next.about.announcement = $('#announcement').value.trim();
  next.about.announcementVisible = $('#announcementVisible').checked;
  next.about.labels = $('#aboutLabels').value.split('\n').map((value) => value.trim()).filter(Boolean);
  next.about.hashtags = $$('[data-hashtag]').map((row) => ({
    text: $('[data-hashtag-text]', row).value.trim().replace(/^#\s*/, ''),
    note: $('[data-hashtag-note]', row).value.trim()
  })).filter((entry) => entry.text);
  next.toolbox = {
    title: $('#toolboxTitle').value.trim(),
    groups: $$('[data-tool-group]').map((group) => ({
      title: $('[data-tool-group-title]', group).value.trim(),
      tools: $$('[data-tool]', group).map((row) => ({ name: $('[data-tool-name]', row).value.trim(), note: $('[data-tool-note]', row).value.trim() })).filter((tool) => tool.name)
    })).filter((group) => group.title || group.tools.length)
  };
  next.sections = Object.fromEntries($$('[data-section-text]').map((card) => [
    card.dataset.sectionText,
    Object.fromEntries($$('input[name],textarea[name]', card).map((node) => [node.name, node.value.trim()]))
  ]));
  next.about.bio = $('#aboutBio').value.trim();
  next.about.highlights = readImages($('#aboutHighlightImages'));
  for (const kind of ['gallery', 'projects', 'articles']) {
    next[kind] = $$(`.editor-card[data-kind="${kind}"]`).map((card) => {
      const item = { id: card.dataset.id };
      const formControls = $$('input[name],textarea[name],select[name]', card).filter((node) => !node.closest('[data-article-section]'));
      const values = Object.fromEntries(formControls.map((node) => [node.name, node.type === 'checkbox' ? node.checked : node.value.trim()]));
      Object.assign(item, values);
      if (kind !== 'articles') item.images = readImages(card);
      if (kind === 'gallery') { item.tags = $$('[data-item-tag]:checked', card).map((node) => node.value); item.medium = item.tags.join('、'); }
      if (kind === 'projects') { item.tags = (values.tags || '').split('\n').map((v) => v.trim()).filter(Boolean); }
      if (kind === 'articles') {
        item.tags = $$('[data-item-tag]:checked', card).map((node) => node.value);
        item.images = [];
        item.sections = $$('[data-article-section]', card).map((section) => ({
          heading: $('[name="sectionHeading"]', section).value.trim(),
          body: $('[name="sectionBody"]', section).value.trim(),
          images: JSON.parse(section.querySelector('[data-section-images]').dataset.sectionImages || '[]')
        }));
      }
      return item;
    });
  }
  next.articleTags = [...tagList('articles')];
  next.galleryTags = [...tagList('gallery')];
  return next;
}
function validateProjectLinks() {
  for (const input of $$('.editor-card[data-kind="projects"] input[name="link"]')) {
    const value = input.value.trim();
    if (!value) continue;
    let url;
    try { url = new URL(value); } catch {}
    if (url && ['http:', 'https:'].includes(url.protocol)) continue;
    showTab('#projectEditor');
    input.setCustomValidity('請輸入有效的 HTTP 或 HTTPS 網址。');
    input.reportValidity();
    input.setCustomValidity('');
    return false;
  }
  return true;
}
function setStatus(message, error = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle('error', error);
  if (message) setTimeout(() => { if (statusMessage.textContent === message) statusMessage.textContent = ''; }, 4500);
}
async function api(path, options = {}) {
  const response = await fetch(path, { credentials: 'same-origin', ...options });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || '連線失敗，請稍後再試。');
  return result;
}
function githubHeaders(token = sessionStorage.getItem(GITHUB_TOKEN_KEY)) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json'
  };
}
function githubFileUrl(filePath) {
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  return `https://api.github.com/repos/${REPOSITORY_OWNER}/${REPOSITORY_NAME}/contents/${encodedPath}`;
}
async function githubRequest(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...githubHeaders(), ...options.headers } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('GitHub 權杖無效或沒有此儲存庫的 Contents 讀寫權限。');
    if (response.status === 404) throw new Error('找不到 GitHub 檔案或儲存庫，請確認儲存庫名稱與 main 分支。');
    if (response.status === 409) throw new Error('GitHub 上的網站資料在你打開後台之後已經被修改過（可能是其他分頁、其他裝置或直接改程式）。為了避免蓋掉新內容，這次沒有儲存。請先把剛才改的文字複製起來，重新整理後台頁面，再修改一次並提交。');
    throw new Error(result.message || `GitHub 回應錯誤（${response.status}）。`);
  }
  return result;
}
async function githubReadFile(filePath) {
  const result = await githubRequest(`${githubFileUrl(filePath)}?ref=${encodeURIComponent(REPOSITORY_BRANCH)}`);
  const binary = atob(result.content.replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return { sha: result.sha, text: new TextDecoder().decode(bytes) };
}
function base64FromBytes(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}
// 上傳前在瀏覽器壓縮：長邊縮到 2000px、轉 WebP（不支援時 JPG 改用 JPG 壓縮），GIF 保留動畫不處理。
const MAX_IMAGE_EDGE = 2000;
function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
async function compressImage(file) {
  if (file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    let blob = await canvasToBlob(canvas, 'image/webp', 0.8);
    if (blob?.type !== 'image/webp') blob = file.type === 'image/jpeg' ? await canvasToBlob(canvas, 'image/jpeg', 0.82) : null;
    if (!blob || blob.size >= file.size) return file;
    const extension = blob.type === 'image/webp' ? '.webp' : '.jpg';
    return new File([blob], file.name.replace(/\.[^.]*$/, '') + extension, { type: blob.type });
  } catch {
    return file;
  }
}
// 首頁卡片用的縮圖（長邊 900px）：前台會自動找 images/thumbs/（原圖檔名換成 .webp），找不到就用原圖。
async function makeThumbnail(file) {
  if (file.type === 'image/gif') return null;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await canvasToBlob(canvas, 'image/webp', 0.78);
    return blob?.type === 'image/webp' ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch { return null; }
}
async function compressImages(fileList) {
  setStatus('正在壓縮圖片…');
  return Promise.all([...fileList].map(compressImage));
}
async function githubWriteFile(filePath, contentBase64, message, expectedSha) {
  // 有 expectedSha 時只接受「打開後台時的那個版本」，GitHub 上的檔案若已被改過會回傳 409 並拒絕覆蓋。
  let sha = expectedSha;
  if (!sha) {
    try { sha = (await githubReadFile(filePath)).sha; }
    catch (error) { if (!error.message.startsWith('找不到 GitHub 檔案')) throw error; }
  }
  const payload = { message, content: contentBase64, branch: REPOSITORY_BRANCH };
  if (sha) payload.sha = sha;
  return githubRequest(githubFileUrl(filePath), { method: 'PUT', body: JSON.stringify(payload) });
}
function showGitHubAuth(errorMessage = '') {
  githubMode = true;
  setupMode = false;
  authPanel.hidden = false;
  dashboard.hidden = true;
  $('#authTitle').textContent = '連結 GitHub 管理後台';
  $('#authHelp').textContent = `後台將更新 ${REPOSITORY_OWNER}/${REPOSITORY_NAME} 的 main 分支。請輸入只授權此儲存庫 Contents 讀寫權限的 Fine-grained personal access token。`;
  $('#authSecurityNote').innerHTML = '權杖只保留在目前瀏覽器分頁，登出或關閉分頁後即清除。<a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">建立 Fine-grained token</a>';
  $('#authSubmit').textContent = '登入並載入網站內容';
  $('#confirmPasswordRow').hidden = true;
  const usernameLabel = authForm.elements.username.closest('label');
  usernameLabel.childNodes[0].textContent = 'GitHub 帳號';
  authForm.elements.username.value = REPOSITORY_OWNER;
  authForm.elements.username.readOnly = true;
  const tokenLabel = authForm.elements.password.closest('label');
  tokenLabel.childNodes[0].textContent = 'GitHub 權杖';
  authForm.elements.password.value = '';
  authForm.elements.password.placeholder = 'github_pat_…';
  authForm.elements.password.minLength = 20;
  $('#authError').textContent = errorMessage;
  authForm.hidden = false;
}
async function showDashboard() {
  let loadedContent;
  if (githubMode) {
    const file = await githubReadFile(CONTENT_PATH);
    loadedContentSha = file.sha;
    try { loadedContent = JSON.parse(file.text); }
    catch { throw new Error('GitHub 上的網站資料格式錯誤，請先修復 Backend/data/site-content.json。'); }
  } else {
    loadedContent = await api('/api/content');
  }
  if (!loadedContent?.about || !Array.isArray(loadedContent.gallery) || !Array.isArray(loadedContent.projects) || !Array.isArray(loadedContent.articles)) {
    throw new Error('網站資料缺少必要欄位，請確認 Backend/data/site-content.json。');
  }
  content = loadedContent;
  render();
  authPanel.hidden = true;
  dashboard.hidden = false;
  $('#saveButton').textContent = githubMode ? '提交更新到 GitHub' : '儲存並更新網站';
}
function showAuth(configured) {
  setupMode = !configured;
  githubMode = false;
  authPanel.hidden = false;
  dashboard.hidden = true;
  $('#authTitle').textContent = setupMode ? '建立管理帳號' : '登入後台';
  $('#authHelp').textContent = setupMode ? '設定專屬帳號與密碼，完成後即可管理作品集。' : '請使用管理員帳號登入。';
  $('#authSubmit').textContent = setupMode ? '建立帳號並登入' : '登入';
  $('#confirmPasswordRow').hidden = !setupMode;
  $('#authSecurityNote').textContent = '首次使用請建立管理帳號。密碼會以雜湊形式儲存在本機。';
  authForm.elements.password.autocomplete = setupMode ? 'new-password' : 'current-password';
  authForm.elements.password.minLength = setupMode ? 12 : 1;
  authForm.elements.confirmPassword.required = setupMode;
}

async function start() {
  const isLocalServer = ['127.0.0.1', 'localhost'].includes(location.hostname) && location.port === '4173';
  if (!isLocalServer) {
    githubMode = true;
    const token = sessionStorage.getItem(GITHUB_TOKEN_KEY);
    if (token) {
      try { await showDashboard(); return; }
      catch (error) { sessionStorage.removeItem(GITHUB_TOKEN_KEY); showGitHubAuth(error.message); return; }
    }
    showGitHubAuth();
    return;
  }
  try {
    const session = await api('/api/session');
    if (session.authenticated) await showDashboard();
    else showAuth(session.configured);
  } catch (error) {
    authPanel.hidden = false;
    $('#authTitle').textContent = '無法連接後台服務';
    $('#authHelp').textContent = '請先在專案資料夾啟動 Node 服務，再重新整理此頁。';
    authForm.hidden = true;
    $('#authError').textContent = error.message;
  }
}

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const username = authForm.elements.username.value.trim();
  const password = authForm.elements.password.value;
  $('#authError').textContent = '';
  try {
    if (githubMode) {
      sessionStorage.setItem(GITHUB_TOKEN_KEY, password);
      await githubReadFile(CONTENT_PATH);
      await showDashboard();
      return;
    }
    if (setupMode && password !== authForm.elements.confirmPassword.value) throw new Error('兩次輸入的密碼不一致。');
    await api(setupMode ? '/api/setup' : '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    await showDashboard();
  } catch (error) { $('#authError').textContent = error.message; }
});

$('#saveButton').addEventListener('click', async () => {
  if (!validateProjectLinks()) return;
  const button = $('#saveButton');
  button.disabled = true;
  button.textContent = '正在儲存…';
  try {
    content = collect();
    if (githubMode) {
      const result = await githubWriteFile(CONTENT_PATH, base64FromBytes(new TextEncoder().encode(`${JSON.stringify(content, null, 2)}\n`)), '更新作品集網站內容', loadedContentSha);
      loadedContentSha = result.content?.sha || null;
      setStatus('內容已提交到 GitHub。GitHub Pages 部署完成後，網站就會顯示更新。');
    } else {
      await api('/api/content', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(content) });
      setStatus('已儲存，重新整理網站即可看到更新。');
    }
  } catch (error) { setStatus(error.message, true); }
  finally { button.disabled = false; button.textContent = githubMode ? '提交更新到 GitHub' : '儲存並更新網站'; }
});

$('#loadGuestbookButton').addEventListener('click', loadGuestbookAdminNotes);
$('#refreshGuestbookButton').addEventListener('click', loadGuestbookAdminNotes);
$('#guestbookAdminToken').value = sessionStorage.getItem(GUESTBOOK_ADMIN_TOKEN_KEY) || '';
$('#clearGuestbookTokenButton').addEventListener('click', () => {
  sessionStorage.removeItem(GUESTBOOK_ADMIN_TOKEN_KEY);
  $('#guestbookAdminToken').value = '';
  $('#guestbookAdminList').replaceChildren();
  $('#guestbookAdminStatus').textContent = '已清除本分頁的留言管理密鑰。';
});
$('#guestbookAdminList').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-guestbook-action]');
  if (!button) return;
  const action = button.dataset.guestbookAction;
  if (action === 'delete' && !window.confirm('確定要永久刪除這則留言嗎？此操作無法復原。')) return;
  const token = $('#guestbookAdminToken').value.trim() || sessionStorage.getItem(GUESTBOOK_ADMIN_TOKEN_KEY) || '';
  const status = $('#guestbookAdminStatus');
  button.disabled = true;
  status.textContent = action === 'delete' ? '正在刪除留言…' : '正在更新留言顯示狀態…';
  try {
    await guestbookAdminRpc('admin_manage_guestbook', { p_token: token, p_note_id: Number(button.dataset.noteId), p_action: action });
    await loadGuestbookAdminNotes();
  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
  }
});

// 後台分頁：一次只顯示一個區塊。其他區塊只是隱藏，未儲存的文字都還在，按儲存時會一起送出。
const adminTabs = $$('.admin-tabs a');
function showTab(hash) {
  const active = adminTabs.find((tab) => tab.hash === hash) || adminTabs[0];
  adminTabs.forEach((tab) => {
    const selected = tab === active;
    if (selected) tab.setAttribute('aria-current', 'true'); else tab.removeAttribute('aria-current');
    $(tab.hash).hidden = !selected;
  });
  return $(active.hash);
}
adminTabs.forEach((tab) => tab.addEventListener('click', (event) => {
  event.preventDefault();
  const panel = showTab(tab.hash);
  history.replaceState(null, '', tab.hash);
  // 已經往下捲時，切換後回到新區塊的開頭。
  if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ behavior: 'instant' });
}));
showTab(location.hash);

$('#addToolGroupButton').addEventListener('click', () => {
  $('#toolboxGroups').insertAdjacentHTML('beforeend', toolGroupMarkup({ tools: [{}] }));
  $('#toolboxGroups [data-tool-group]:last-child [data-tool-group-title]').focus();
});
$('#toolboxGroups').addEventListener('click', (event) => {
  const group = event.target.closest('[data-tool-group]');
  const row = event.target.closest('[data-tool]');
  if (event.target.closest('[data-add-tool]')) {
    group.querySelector('[data-tool-list]').insertAdjacentHTML('beforeend', toolMarkup());
    group.querySelector('[data-tool-list] [data-tool]:last-child [data-tool-name]').focus();
  }
  if (event.target.closest('[data-remove-tool]')) row.remove();
  if (event.target.closest('[data-move-tool]')) row.previousElementSibling?.before(row);
  if (event.target.closest('[data-remove-tool-group]') && confirm('確定要刪除這個分類和裡面的所有工具嗎？')) group.remove();
  if (event.target.closest('[data-move-tool-group]')) group.previousElementSibling?.before(group);
});
$('#addHashtagButton').addEventListener('click', () => {
  $('#aboutHashtags').insertAdjacentHTML('beforeend', hashtagMarkup());
  $('#aboutHashtags [data-hashtag]:last-child [data-hashtag-text]').focus();
});
$('#aboutHashtags').addEventListener('click', (event) => {
  const row = event.target.closest('[data-hashtag]');
  if (event.target.closest('[data-remove-hashtag]')) row.remove();
  if (event.target.closest('[data-move-hashtag]')) row.previousElementSibling?.before(row);
});

$$('[data-add]').forEach((button) => button.addEventListener('click', () => {
  content = collect();
  const kind = button.dataset.add;
  const id = `${kind}-${crypto.randomUUID().slice(0, 8)}`;
  const defaults = kind === 'gallery'
    ? { id, type: 'photo', title: '', englishTitle: '', medium: '', tags: [], description: '', images: [] }
    : kind === 'projects'
      ? { id, title: '', englishTitle: '', tags: [], year: '', link: '', description: '', images: [], visible: true }
      : { id, title: '', subtitle: '', date: '', category: '文章', summary: '', tags: [], sections: [{ heading: '', body: '' }], images: [] };
  content[kind].push(defaults);
  render();
  $(`#${kind === 'gallery' ? 'galleryCards' : kind === 'projects' ? 'projectCards' : 'articleCards'} .editor-card:last-child`).scrollIntoView({ behavior: 'smooth', block: 'center' });
}));

$$('.card-list').forEach((holder) => holder.addEventListener('click', (event) => {
  const remove = event.target.closest('[data-remove-card]');
  const removeSectionImage = event.target.closest('[data-remove-section-image]');
  const addSection = event.target.closest('[data-add-section]');
  const addTag = event.target.closest('[data-add-tag]');
  const removeSection = event.target.closest('[data-remove-section]');
  if (remove) {
    content = collect();
    const card = remove.closest('.editor-card');
    content[card.dataset.kind] = content[card.dataset.kind].filter((item) => item.id !== card.dataset.id);
    render();
  }
  if (addTag) {
    const card = addTag.closest('.editor-card');
    const input = card.querySelector('[data-new-tag]');
    const tag = input.value.trim().replace(/^#\s*/, '');
    if (!tag) { input.focus(); return; }
    const scrollY = window.scrollY;
    content = collect();
    const kind = card.dataset.kind;
    if (!tagList(kind).includes(tag)) tagList(kind).push(tag);
    const item = content[kind].find((entry) => entry.id === card.dataset.id);
    if (item && !(item.tags || []).includes(tag)) item.tags = [...(item.tags || []), tag];
    render();
    window.scrollTo(0, scrollY);
    return;
  }
  if (removeSectionImage) {
    const section = removeSectionImage.closest('[data-article-section]');
    const imageTools = section.querySelector('[data-section-images]');
    const images = JSON.parse(imageTools.dataset.sectionImages || '[]');
    images.splice(Number(removeSectionImage.dataset.removeSectionImage), 1);
    imageTools.dataset.sectionImages = JSON.stringify(images);
    imageTools.querySelector('[data-section-image-list]').outerHTML = sectionImageList(images);
  }
  if (addSection) {
    const card = addSection.closest('.editor-card');
    const list = card.querySelector('.article-sections-list');
    list.insertAdjacentHTML('beforeend', articleSectionMarkup({}, list.querySelectorAll('[data-article-section]').length));
  }
  if (removeSection) {
    const section = removeSection.closest('[data-article-section]');
    const list = section.parentElement;
    section.remove();
    list.querySelectorAll('[data-article-section]').forEach((item, index) => { item.querySelector('[data-drag-section]').textContent = `⠿ 文章段落 ${index + 1}`; });
  }
}));

dashboard.addEventListener('click', (event) => {
  const removeImage = event.target.closest('[data-remove-image]');
  if (!removeImage) return;
  const owner = imageOwner(removeImage);
  const images = readImages(owner);
  images.splice(Number(removeImage.dataset.removeImage), 1);
  writeImages(owner, images);
});

dashboard.addEventListener('input', (event) => {
  const caption = event.target.closest('[data-highlight-caption]');
  if (!caption) return;
  const owner = imageOwner(caption);
  const images = readImages(owner);
  images[Number(caption.dataset.highlightCaption)].description = caption.value;
  // 只更新資料、不重畫清單，避免打字時游標跳掉。
  owner.dataset.images = JSON.stringify(images);
});

document.addEventListener('change', async (event) => {
  const sectionInput = event.target.closest('[data-upload-section]');
  if (sectionInput) {
    if (!sectionInput.files.length) return;
    const section = sectionInput.closest('[data-article-section]');
    const imageTools = section.querySelector('[data-section-images]');
    sectionInput.disabled = true;
    try {
      const files = await compressImages(sectionInput.files);
      const form = new FormData();
      files.forEach((file) => form.append('images', file));
      let uploadedFiles;
      if (githubMode) {
        uploadedFiles = [];
        for (const file of files) {
          const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 12)}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
          const bytes = new Uint8Array(await file.arrayBuffer());
          await githubWriteFile(`images/uploads/${fileName}`, base64FromBytes(bytes), `上傳文章段落圖片 ${fileName}`);
          uploadedFiles.push(`images/uploads/${fileName}`);
        }
      } else {
        const result = await api('/api/upload', { method: 'POST', body: form });
        uploadedFiles = result.files;
      }
      const images = JSON.parse(imageTools.dataset.sectionImages || '[]');
      const nextImages = [...images, ...uploadedFiles];
      imageTools.dataset.sectionImages = JSON.stringify(nextImages);
      imageTools.querySelector('[data-section-image-list]').outerHTML = sectionImageList(nextImages);
      setStatus(githubMode ? `已提交 ${uploadedFiles.length} 張段落圖片到 GitHub；編輯完成後請再提交內容。` : `已上傳 ${uploadedFiles.length} 張段落圖片，請記得儲存內容。`);
    } catch (error) { setStatus(error.message, true); }
    finally { sectionInput.disabled = false; sectionInput.value = ''; }
    return;
  }
  const input = event.target.closest('[data-upload]');
  if (!input) return;
  if (!input.files.length) return;
  const card = imageOwner(input);
  input.disabled = true;
  try {
    const files = await compressImages(input.files);
    const form = new FormData();
    files.forEach((file) => form.append('images', file));
    let uploadedFiles;
    if (githubMode) {
      uploadedFiles = [];
      for (const file of files) {
        const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 12)}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
        const bytes = new Uint8Array(await file.arrayBuffer());
        await githubWriteFile(`images/uploads/${fileName}`, base64FromBytes(bytes), `上傳作品圖片 ${fileName}`);
        uploadedFiles.push(`images/uploads/${fileName}`);
        const thumb = await makeThumbnail(file);
        if (thumb) {
          try { await githubWriteFile(`images/thumbs/${fileName.replace(/\.[^.]*$/, '')}.webp`, base64FromBytes(thumb), `上傳作品縮圖 ${fileName}`); }
          catch { /* 縮圖失敗不影響原圖，前台會自動改用原圖 */ }
        }
      }
    } else {
      const result = await api('/api/upload', { method: 'POST', body: form });
      uploadedFiles = result.files;
    }
    writeImages(card, [...readImages(card), ...uploadedFiles.map(imageEntry)]);
    setStatus(githubMode ? `已提交 ${uploadedFiles.length} 張圖片到 GitHub；編輯完成後請再提交內容。` : `已上傳 ${uploadedFiles.length} 張圖片，請記得儲存內容。`);
  } catch (error) { setStatus(error.message, true); }
  finally { input.disabled = false; input.value = ''; }
});

// 拖曳中的圖片屬於哪個編輯區；只能在同一件作品內調整順序。
let draggedImageOwner = null;
document.addEventListener('dragstart', (event) => {
  const highlightHandle = event.target.closest('[data-drag-highlight]');
  if (highlightHandle) {
    draggedImageOwner = imageOwner(highlightHandle);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', JSON.stringify({ type: 'highlight-image', sourceIndex: Number(highlightHandle.dataset.dragHighlight) }));
    highlightHandle.closest('.highlight-image-item')?.classList.add('dragging');
    return;
  }
  const imageItem = event.target.closest('.article-section-image-item');
  if (imageItem) {
    const sourceSection = imageItem.closest('[data-article-section]');
    const sourceSectionIndex = [...sourceSection.parentElement.children].indexOf(sourceSection);
    const sourceImageIndex = [...sourceSection.querySelectorAll('.article-section-image-item')].indexOf(imageItem);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', JSON.stringify({
      type: 'article-image',
      src: imageItem.dataset.imageSrc,
      sourceSectionIndex,
      sourceImageIndex
    }));
    imageItem.classList.add('dragging');
    return;
  }
  const sectionHandle = event.target.closest('[data-drag-section]');
  if (sectionHandle) {
    const section = sectionHandle.closest('[data-article-section]');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', JSON.stringify({
      type: 'article-section',
      sourceIndex: [...section.parentElement.children].indexOf(section)
    }));
  }
});

document.addEventListener('dragend', (event) => {
  draggedImageOwner = null;
  event.target.closest('.article-section-image-item')?.classList.remove('dragging');
  event.target.closest('.highlight-image-item')?.classList.remove('dragging');
  document.querySelectorAll('.drag-over').forEach((element) => element.classList.remove('drag-over'));
});

document.addEventListener('dragover', (event) => {
  const hoveredList = event.target.closest('.highlight-image-list');
  const highlightList = hoveredList && imageOwner(hoveredList) === draggedImageOwner ? hoveredList : null;
  const imageList = event.target.closest('[data-section-image-list]');
  const section = event.target.closest('[data-article-section]');
  if (highlightList || imageList || section) {
    event.preventDefault();
    (highlightList || imageList || section).classList.add('drag-over');
  }
});

document.addEventListener('drop', (event) => {
  const targetHighlightList = event.target.closest('.highlight-image-list');
  const targetImageList = event.target.closest('[data-section-image-list]');
  const targetSection = event.target.closest('[data-article-section]');
  if (!targetHighlightList && !targetImageList && !targetSection) return;
  event.preventDefault();

  let payload;
  try { payload = JSON.parse(event.dataTransfer.getData('text/plain')); } catch { return; }

  if (payload.type === 'highlight-image') {
    if (!targetHighlightList || imageOwner(targetHighlightList) !== draggedImageOwner) return;
    const images = readImages(draggedImageOwner);
    // 拖到某張圖片上就佔用它的位置，拖到空白處則排到最後。
    const targetItem = event.target.closest('[data-highlight-image]');
    const targetIndex = targetItem ? Number(targetItem.dataset.highlightImage) : images.length;
    const [moved] = images.splice(payload.sourceIndex, 1);
    if (!moved) return;
    images.splice(targetIndex, 0, moved);
    writeImages(draggedImageOwner, images);
    return;
  }

  if (payload.type === 'article-image') {
    const card = targetSection?.closest('.editor-card');
    if (!card) return;
    const sections = [...card.querySelectorAll('[data-article-section]')];
    const sourceSection = sections[payload.sourceSectionIndex];
    if (!sourceSection) return;
    const destinationSection = targetSection || targetImageList.closest('[data-article-section]');
    const destinationTools = destinationSection.querySelector('[data-section-images]');
    const targetItem = event.target.closest('.article-section-image-item');
    const targetIndex = targetItem
      ? [...destinationTools.querySelectorAll('.article-section-image-item')].indexOf(targetItem)
      : JSON.parse(destinationTools.dataset.sectionImages || '[]').length;

    const sourceTools = sourceSection.querySelector('[data-section-images]');
    const sourceImages = JSON.parse(sourceTools.dataset.sectionImages || '[]');
    const [movedImage] = sourceImages.splice(payload.sourceImageIndex, 1);
    sourceTools.dataset.sectionImages = JSON.stringify(sourceImages);
    sourceTools.querySelector('[data-section-image-list]').outerHTML = sectionImageList(sourceImages);

    const destinationImages = JSON.parse(destinationTools.dataset.sectionImages || '[]');
    let insertIndex = targetIndex < 0 ? destinationImages.length : targetIndex;
    if (sourceSection === destinationSection && payload.sourceImageIndex < insertIndex) insertIndex -= 1;
    destinationImages.splice(insertIndex, 0, movedImage);
    destinationTools.dataset.sectionImages = JSON.stringify(destinationImages);
    destinationTools.querySelector('[data-section-image-list]').outerHTML = sectionImageList(destinationImages);
  }

  if (payload.type === 'article-section') {
    const sectionList = targetSection?.parentElement;
    if (!sectionList) return;
    const sections = [...sectionList.children];
    const sourceSection = sections[payload.sourceIndex];
    if (!sourceSection || sourceSection === targetSection) return;
    sectionList.insertBefore(sourceSection, targetSection);
    [...sectionList.children].forEach((item, index) => {
      item.querySelector('[data-drag-section]').textContent = `⠿ 文章段落 ${index + 1}`;
    });
  }
});

$('#logoutButton').addEventListener('click', async () => {
  if (githubMode) {
    sessionStorage.removeItem(GITHUB_TOKEN_KEY);
    showGitHubAuth();
  } else {
    await api('/api/logout', { method: 'POST' });
    showAuth(true);
  }
});

start();

// 從標籤清單刪除標籤：同時從所有項目拿掉，先確認再動手。
$$('#tagRegistry, #galleryTagRegistry').forEach((holder) => holder.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove-tag]');
  if (!button) return;
  const tag = button.dataset.removeTag;
  const kind = button.dataset.tagKind;
  const count = content[kind].filter((item) => (item.tags || []).includes(tag)).length;
  const noun = kind === 'gallery' ? '件作品' : '篇文章';
  if (!confirm(count ? `「${tag}」目前用在 ${count} ${noun}，刪除後這些${kind === 'gallery' ? '作品' : '文章'}會拿掉這個標籤。確定要刪除嗎？` : `確定要刪除標籤「${tag}」嗎？`)) return;
  const scrollY = window.scrollY;
  content = collect();
  content[TAG_KEYS[kind]] = content[TAG_KEYS[kind]].filter((entry) => entry !== tag);
  content[kind].forEach((item) => {
    item.tags = (item.tags || []).filter((entry) => entry !== tag);
    if (kind === 'gallery') item.medium = item.tags.join('、');
  });
  render();
  window.scrollTo(0, scrollY);
}));
