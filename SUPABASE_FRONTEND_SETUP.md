# Supabase 前端串接版

## 已串接
- 註冊：呼叫 Supabase Auth signUp。若專案開啟 Email Confirmation，註冊後需先收信驗證。
- 登入：沿用既有 signInWithPassword。
- 個人行程：新增時寫入 `events`，登入後從資料庫讀取。
- 類別：首次登入時自動建立「學習／工作／娛樂」預設類別；新增自訂類別會寫入 `categories`。
- AI 排程：按下確認後才批次寫入 `events`；尚未確認的提案不會寫入。
- 建立小組：寫入 `groups` 並建立建立者的 `group_members` 成員資料。

## 尚未完成
- 小組行程寫入 `group_events`、邀請連結、其他成員的小組清單與隱私遮罩同步尚未完成。
- 小組模式目前不能把個人行程當成共享資料；小組 AI 提案也不會寫入資料庫。

## 安裝與啟動
1. 解壓縮此資料夾。
2. 將你原本專案的 `.env.local` 複製到此資料夾根目錄。
3. 確認包含 `NEXT_PUBLIC_SUPABASE_URL` 與 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`。不要把 service_role/secret key 放在 NEXT_PUBLIC 變數。
4. 在專案資料夾執行 `npm install`。
5. 執行 `npm run dev`，開啟終端機顯示的本機網址。

## 資料表欄位假設
此版本依照專案既有資料表設計使用：
- `categories`: `id`, `owner_id`, `name`, `color`, `is_default`, `created_at`
- `events`: `id`, `owner_id`, `category_id`, `title`, `start_at`, `end_at`, `is_group_public`, `created_at`
- `groups`: `id`, `owner_id`, `name`, `created_at`
- `group_members`: `group_id`, `user_id`, `role`, `joined_at`

如果資料表欄位名稱與以上不同，Supabase 會回傳欄位不存在的錯誤，需依實際 schema 調整。
