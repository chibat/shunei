# 瞬間英作文

自分で登録した日本語・英語の例文で練習する SPA です。フロントエンドは Remix 3 のクライアントルーターとコンポーネントランタイム、開発・ビルドは Vite と Cloudflare Vite plugin、API は Cloudflare Worker、データ保存には D1 を使用します。書籍の問題文は含みません。

## セットアップ

Node.js 24.3 以上を使用してください。

```sh
npm install
npx wrangler d1 create shunei
```

`wrangler.jsonc` の `database_id` を作成された ID に置き換えます。ローカル開発では Cloudflare Access 認証を要求しません。Vite の開発 Worker は `localhost`、`127.0.0.1`、`[::1]` からのリクエストに限り認証を迂回します。開発サーバーを外部ネットワークへ公開しないでください。

```sh
npx wrangler d1 migrations apply shunei --local
```

## 開発

```sh
npm run dev
```

Remix 3 の SPA と Cloudflare Worker が `http://localhost:5173` で起動します。フロントエンドの変更は Vite HMR で反映されます。

## PWA

Web App Manifestを設定しています。Service Workerは使用していないため、オフライン動作には対応しません。インストール可否や手順はブラウザーによって異なります。

## Cloudflare Access の設定

メールのワンタイム PIN は Cloudflare Zero Trust の Access で認証します。

1. Zero Trust の **Settings > Authentication > Login methods** で **One-time PIN** を有効にします。
2. **Workers & Pages > shunei > Access** から Worker を Access で保護し、許可するメールアドレスを指定した Allow ポリシーを作成します。アプリ全体と `workers.dev`・プレビュー URL の両方を保護してください。
3. [`wrangler.jsonc`](./wrangler.jsonc) の `vars` に次の値を設定します。これらは秘密情報ではなく、Worker の設定値です。
   - `CF_ACCESS_TEAM_DOMAIN`: `https://<team-name>.cloudflareaccess.com`
   - `CF_ACCESS_AUD`: Access アプリの **Application Audience (AUD) Tag**

Worker は `Cf-Access-Jwt-Assertion` の署名、発行元、有効期限、AUD を検証します。Access を通さず Worker に直接アクセスした場合も拒否されます。2つの環境変数が未設定・不正の場合は Worker が 503 を返し、認証を迂回させません。旧 `BASIC_AUTH_USERNAME` / `BASIC_AUTH_PASSWORD` は不要なので、Workers secrets とローカル `.dev.vars` から削除してください。
アプリのヘッダーにある **ログアウト** から、Cloudflare Access の認証セッションを終了できます。

Access と環境変数を設定した後、デプロイします。

```sh
npx wrangler d1 migrations apply shunei --remote
npm run deploy
```

## 使い方

- 「練習する」で日本語の問題を表示し、英語の答えを確認できます。
- 出題方向を「英語 → 日本語」に切り替えると、英文を先に表示して日本語を答える練習ができます。
- 答えを表示するとチェックボックスが現れ、チェック状態は D1 に保存されます。「未チェックのみ」で未チェックの問題に絞り込めます。
- 練習画面では1つのボタンで「答えを見る」と「次の問題へ」を交互に実行できます。英文表示中は読み上げボタンまたは `H` で英語音声を再生できます（音声や発音はブラウザ・端末に依存します）。`J` でも同じ操作、答え表示中に `N` でチェック状態を切り替えられます。入力欄にフォーカスがある間はショートカットは無効です。
- 現在選択中の問題と出題方向はブラウザーの `localStorage` に保存され、次回開いたときに復元されます。
- 「問題を管理」で日本語・英語の問題を登録、編集、削除できます。
- 管理画面の「CSVをエクスポート」で問題とチェック状態をダウンロードできます。「CSVをインポート」は `japanese`, `english`, `checked` 列の CSV を読み込み、現在の問題を全置換します。置換前に確認が表示されます。UTF-8 BOM、カンマ・引用符・セル内改行に対応しています。
- 問題はログインメールアドレスを正規化してSHA-256でハッシュ化した値ごとに `problems` テーブルへ保存され、別ユーザーの問題は表示・変更できません。既存のユーザー未割り当て問題は、マイグレーション後に最初にAPIへアクセスしたユーザーへ一括で引き継がれます。
- 未チェックの問題に絞り込めます。
