# Shunei

瞬間英作文 Web

自分で登録した日本語・英語の例文で練習する SPA です。フロントエンドは Remix 3 のクライアントルーターとコンポーネントランタイム、開発・ビルドは Vite と Cloudflare Vite plugin、API は Cloudflare Worker、データ保存には D1 を使用します。書籍の問題文は含みません。

## セットアップ

Node.js 24.3 以上を使用してください。

```sh
npm install
npx wrangler d1 create shunei
```

`wrangler.jsonc` の `database_id` を作成された ID に置き換えます。

```sh
npx wrangler d1 migrations apply shunei --local
```

新しいD1データベースを作成する場合は、既存migrationを順番に適用する代わりに、現在のスキーマをまとめた [`schema.sql`](./schema.sql) を一度だけ実行できます。これは**空の新規DB専用**です。既存のローカル／本番DBには実行しないでください。これまでのmigration履歴も記録するため、その後も通常どおり新しいmigrationを追加して適用できます。

```sh
npx wrangler d1 execute shunei --local --file=./schema.sql
```

既存DBは引き続き `npx wrangler d1 migrations apply shunei --local`（本番は `--remote`）で管理します。新しいmigrationを追加したときは、空DB用の [`schema.sql`](./schema.sql) にも最終スキーマとmigration履歴を反映してください。

ローカルでGoogle認証を試すには、Google Cloud Consoleに `http://localhost:5173/auth/callback` を承認済みリダイレクトURIとして登録し、`.dev.vars.example` を `.dev.vars` にコピーしてOAuthクライアントID・シークレットと32バイト以上の `SESSION_SECRET` を設定します。既存の `.dev.vars` がある場合は上書きせず、必要な値を追記してください。Google OAuth同意画面がテスト中の場合は、ログインするGoogleアカウントをテストユーザーに追加してください。

## 開発

```sh
npm run dev
```

Remix 3 の SPA とCloudflare Workerが `http://localhost:5173` で起動します。`http://localhost:5173/auth/login` からGoogleログインを試せます。フロントエンドの変更は Vite HMR で反映されます。Google Cloud Consoleにもこのローカル用リダイレクトURIを登録してください。Workers AIはローカルシミュレーターを持たず、AI生成を試す場合もCloudflareアカウントに接続して実際の推論を行い、利用枠を消費します。

## PWA

Web App Manifestを設定しています。Service Workerは使用していないため、オフライン動作には対応しません。インストール可否や手順はブラウザーによって異なります。

## Google OAuth の本番設定

このアプリはCloudflare Accessを使わず、WorkerがGoogleのOAuth 2.0 Authorization Code + PKCEを処理します。要求するOAuth scopeは `openid` のみで、メールアドレスは取得・保存しません。IDトークンの署名・issuer・audience・nonceを検証し、GoogleのOIDC `sub` を `problems.google_id` と署名付きHttpOnlyセッションCookieに使います。Googleアカウント自体の制限は設けず、OAuth同意画面でログイン可能なアカウントを管理します。セッションは7日で期限切れになります。以前の形式でメールアドレスを含むセッションCookieは、次の認証確認時に削除されるため、再ログインが必要です。

1. Google Cloud ConsoleでOAuth同意画面を設定し、OAuth client ID（Web application）を作成します。承認済みリダイレクトURIに `https://shunei.chibat.workers.dev/auth/callback` を追加します。独自ドメインを使う場合は [`wrangler.jsonc`](./wrangler.jsonc) の `GOOGLE_REDIRECT_URI` とGoogle側のURIを同じ値にします。
2. Workerのホスト名を保護しているCloudflare Accessの設定・ポリシーを無効にします。認証はアプリ内のGoogle OAuthとセッションCookieで行います。
3. OAuthクライアントID、クライアントシークレット、セッション署名鍵をWorker secretsとして登録します。`SESSION_SECRET` は32バイト以上のランダム値（例: `openssl rand -base64 48` の出力）にしてください。

```sh
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET
```

以前のメールハッシュで所有されていた問題は、メールを取得しないためGoogle IDへ自動で引き継げません。これらの行はD1に残りますが、`google_id` が設定されるまでアプリからは表示・編集できません。必要な場合は、信頼できる所有者情報をもとにデプロイ前に手動で移行してください。

```sh
npx wrangler d1 migrations apply shunei --remote
npm run deploy
```

アプリの **ログアウト** はアプリのセッションCookieを削除します。Google自体のログイン状態は終了しないため、再ログイン時にGoogleアカウント選択を求められないことがあります。

## 使い方

- GoogleログインボタンにはGoogle公式のGロゴを使用しています（[ブランドガイドライン](https://developers.google.com/identity/branding-guidelines)）。
- 「問題を管理」からQwen3.8-27Bを使って日本語・英語の問題候補を生成できます。テーマ・難易度・問題数を指定し、候補を確認して個別に追加します。1ユーザー1日3回、1回5問までです。AI生成はCloudflare上で実行され、Workers AIの無料枠・利用量制限の対象です。
- 「練習する」で日本語の問題を表示し、英語の答えを確認できます。
- 未ログイン時も「練習する」と「問題を管理」を表示します。「問題を管理」を選ぶとGoogleログインへ進みます。
- 出題方向を「英語 → 日本語」に切り替えると、英文を先に表示して日本語を答える練習ができます。
- 答えを表示するとチェックボックスが現れ、チェック状態はログイン時は D1、未ログイン時のプリセット問題はブラウザーの `localStorage` に保存されます。「未チェックのみ」で未チェックの問題に絞り込めます。
- 練習画面では1つのボタンで「答えを見る」と「次の問題へ」を交互に実行できます。未ログインのプリセット練習中も含め、英文表示中は読み上げボタンまたは `H` で英語音声を再生でき、`J` で答え表示・次の問題へ進めます（音声や発音はブラウザ・端末に依存します）。答え表示中の `N` でチェック状態を切り替えられます。入力欄にフォーカスがある間はショートカットは無効です。
- 現在選択中の問題と出題方向はブラウザーの `localStorage` に保存され、次回開いたときに復元されます。
- 「問題を管理」で日本語・英語の問題を登録、編集、削除できます。
- 「問題を管理」の「問題集」で問題集を作成・名前変更・削除し、各問題の所属をチェックで設定できます。練習画面の「問題集」で選択すると、その問題集に含まれる問題だけを表示します。
- 未ログインでも、オリジナルのプリセット10問を読み取り専用で練習できます。Googleアカウントの初回利用時に、プリセット10問をそのユーザーの問題として登録します。既に問題データがあるアカウントには追加しません。
- 管理画面の「CSVをエクスポート」で問題とチェック状態をダウンロードできます。「CSVをインポート」は `japanese`, `english`, `checked` 列の CSV を読み込み、現在の問題を全置換します。置換前に確認が表示されます。UTF-8 BOM、カンマ・引用符・セル内改行に対応しています。
- 問題はGoogleのOIDC `sub` ごとに `problems` テーブルへ保存され、別ユーザーの問題は表示・変更できません。メールアドレスは認証時に要求・保存しません。
- 未チェックの問題に絞り込めます。


