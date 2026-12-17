# 作品集內容管理後台

## GitHub Pages 後台（可從一般瀏覽器開啟）

部署本專案後，使用 `https://yuqingla14-suny.github.io/Portfolio/Backend/` 開啟後台。第一次使用前，請在 GitHub 的 Settings → Developer settings → Personal access tokens → Fine-grained tokens 建立一組只授權 `yuqingla14-suny/Portfolio`、Repository permissions 的 `Contents: Read and write` 權杖。後台登入時貼上權杖；權杖僅存在目前瀏覽器分頁的 `sessionStorage`，不會寫入網站或 Git。

後台上傳圖片會提交圖片檔，按「提交更新到 GitHub」會再提交 `Backend/data/site-content.json`。GitHub Pages 完成自動部署後，網站會顯示新版內容；部署通常需要一點時間。GitHub Contents API 需要具有該儲存庫 `Contents: write` 權限的權杖。[GitHub 官方 API 文件](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)

## 本機後台

在專案根目錄執行：

```sh
node Backend/server.mjs
```

然後開啟 <http://127.0.0.1:4173/Backend/>。第一次進入時建立管理帳號；帳號需為 3–40 個英數字元，密碼至少 12 個字元。這是本機編輯模式，內容儲存在專案檔案中。後台不需要安裝額外套件。

## 可管理內容

- 關於我：人物標籤、個人標籤、內文、近期分享一句話。
- 精選作品：影片、照片、平面設計、繪畫；中英文標題、媒介、內文、影片連結與多張圖片。
- 專案作品：現有專案和新增專案的中英文標題、標籤、年份、選填外部連結、介紹與多張圖片。設定外部連結後，首頁作品圖片會在新分頁開啟該連結；未設定時則前往專案詳細頁。多張圖片會在案例頁顯示輪播。
- 文章：主標題、副標題（可留空）、日期、分類、摘要，可新增多組小標題與內文，並上傳多張文末圖片（每列兩張）。

內容儲存在 `Backend/data/site-content.json`，上傳圖片存在 `images/uploads/`。本機伺服器只監聽 `127.0.0.1`，不會直接暴露到外部網路。圖片限制為 JPG、PNG、WEBP、GIF，單張上限 15MB。

GitHub Pages 只提供靜態檔案，因此遠端後台透過 GitHub API 提交網站資料，並不在 Pages 上執行 Node 伺服器。若選擇本機模式，變更需由使用者另外推送到 GitHub。

## 留言便利貼（共享留言牆）

首頁的留言便利貼存放在 [Supabase](https://supabase.com)（免費方案即可），所有訪客看到同一面牆。GitHub Pages 無法執行 Node 伺服器，`server.mjs` 又只在本機運作，所以留言改由 Supabase 保存。

1. 到 Supabase 建立一個新專案。
2. 打開專案的 **SQL Editor**，貼上 `Backend/guestbook.sql` 全部內容並執行。這會建立 `guestbook_notes` 資料表與權限規則。新留言附有只保存在張貼者瀏覽器的刪除憑證；訪客不能刪除其他人的留言。若資料表已經存在，請另外執行 `Backend/guestbook-owner-delete.sql`，為既有留言表加入此功能並重新載入 API schema cache（修復 `PGRST204`）。
3. 到 **Project Settings → API**，複製 `Project URL` 和 `anon public` key，填進 `Backend/guestbook.js` 最上方的 `GUESTBOOK_CONFIG`。anon key 本來就是設計給前端公開使用的；真正的權限由 RLS 規則控管。**千萬不要填 `service_role` key。**
4. 提交並推送到 GitHub，部署完成後留言牆就會共享。

5. **防洗版**：再到 SQL Editor 執行 `Backend/guestbook-rate-limit.sql`。同一位訪客 10 分鐘內最多 3 則、全站 10 分鐘內最多 30 則，超過時資料庫會拒絕。訪客 IP 只以加鹽雜湊保存。想調整次數，修改檔案中的 `3`、`30` 和 `10 minutes` 後重新執行即可。

管理留言：留言者可在張貼留言的同一瀏覽器刪除自己的新留言；清除瀏覽器資料後，該留言的刪除憑證也會消失。既有留言沒有個人刪除憑證，請依照下方「後台管理留言」設定，由管理者刪除。首頁預覽最新 6 則，更多留言可展開。

在 `GUESTBOOK_CONFIG` 還沒填寫之前，留言牆會暫時退回瀏覽器 localStorage，只有留言者自己看得到。

### 後台管理留言

留言資料庫和作品集後台分開，因此要在 Supabase 設定一次受管理密鑰保護的管理 API：

1. 在 Supabase **SQL Editor** 執行 `Backend/guestbook-admin.sql`。這會刪除內容完全符合「留言牆連線測試」的留言，並產生一組管理密鑰，請先複製保存。
2. 將 SQL 檔最後的 `PASTE_GENERATED_TOKEN_HERE` 換成剛才的密鑰，取消最後三行註解，**只選取並執行最後的 `insert` 陳述式**，將密鑰雜湊存進私有資料表。不要重新執行產生 token 的查詢。
3. 進入作品集後台的「留言便利貼」，貼上管理密鑰並載入留言。密鑰只存在目前分頁的 `sessionStorage`；關閉分頁或按「清除密鑰」即可清除。

管理功能可隱藏留言、恢復顯示或永久刪除。不要把管理密鑰放進網站程式碼或提交到 Git；若密鑰外洩，請在 SQL Editor 重新產生並更新私有設定表中的雜湊。
