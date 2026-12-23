# 瞬間英作文

自分で登録した日本語・英語の例文で練習する SPA です。フロントエンドは Remix 3 のクライアントルーターとコンポーネントランタイム、開発・ビルドは Vite と Cloudflare Vite plugin、API は Cloudflare Worker、データ保存には D1 を使用します。書籍の問題文は含みません。

## セットアップ

Node.js 24.3 以上を使用してください。

```sh
npm install
npx wrangler d1 create shunei
```

`wrangler.jsonc` の `database_id` を作成された ID に置き換えます。開発用の認証情報を設定してから、スキーマを適用します。

```sh
cp .dev.vars.example .dev.vars
# .dev.vars のパスワードを変更
npx wrangler d1 migrations apply shunei --local
```

## 開発・デプロイ

```sh
npm run dev
```

Remix 3 の SPA と Cloudflare Worker が `http://localhost:5173` で起動します。フロントエンドの変更は Vite HMR で反映されます。デプロイ用の認証情報は Cloudflare Workers secrets に登録してください。

```sh
npx wrangler secret put BASIC_AUTH_USERNAME
npx wrangler secret put BASIC_AUTH_PASSWORD
npx wrangler d1 migrations apply shunei --remote
npm run deploy
```

`BASIC_AUTH_USERNAME` と `BASIC_AUTH_PASSWORD` は開発時には `.dev.vars`、本番では Workers secrets から読み込みます。どちらかが未設定の場合、Worker は 503 を返して起動を拒否します。Basic 認証は SPA、API ともに保護します。

## 使い方

- 「練習する」で日本語の問題を表示し、英語の答えを確認できます。
- 答えを表示するとチェックボックスが現れ、チェック状態は D1 に保存されます。「未チェックのみ」で未チェックの問題に絞り込めます。
- 練習画面では1つのボタンで「答えを見る」と「次の問題へ」を交互に実行できます。`J` でも同じ操作、答え表示中に `N` でチェック状態を切り替えられます。入力欄にフォーカスがある間はショートカットは無効です。
- 「問題を管理」で日本語・英語の問題を登録、編集、削除できます。
- 管理画面の「CSVをエクスポート」で問題とチェック状態をダウンロードできます。「CSVをインポート」は `japanese`, `english`, `checked` 列の CSV を読み込み、現在の問題を全置換します。置換前に確認が表示されます。UTF-8 BOM、カンマ・引用符・セル内改行に対応しています。
- 問題は `problems` テーブルに保存され、未チェックの問題に絞り込めます。
