import type { Handle } from "remix/component";

function LegalHeader(_handle: Handle) {
  return () => (
    <header class="topbar">
      <a class="brand" href="/" data-rmx-document aria-label="Shunei ホーム">
        <span class="brand-mark" aria-hidden="true">S</span>
        <span class="brand-lockup">
          <span class="brand-name">Shunei</span>
          <span class="brand-subtitle">瞬間英作文 Web</span>
        </span>
      </a>
    </header>
  );
}

function LegalFooter(_handle: Handle) {
  return () => (
    <footer class="app-footer">
      <span>SHUNEI · 瞬間英作文 Web</span>
      <div class="footer-links">
        <a href="/terms" data-rmx-document>利用規約</a>
        <a href="/privacy" data-rmx-document>プライバシーポリシー</a>
        <a
          href="https://github.com/chibat/shunei"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Shunei の GitHub リポジトリ（新しいタブで開く）"
        >
          GitHub
        </a>
      </div>
    </footer>
  );
}

export function TermsPage(_handle: Handle) {
  return () => (
    <div class="app-shell">
      <LegalHeader />
      <main class="legal-main">
        <article class="legal-card">
          <p class="eyebrow">TERMS OF SERVICE</p>
          <h1>利用規約</h1>
          <p class="legal-updated">制定日：2026年12月31日</p>

          <p>
            この利用規約（以下「本規約」といいます）は、Shunei（以下「本サービス」といいます）の利用条件を定めるものです。
            本サービスを利用する場合は、本規約に同意したものとして扱います。
          </p>

          <section>
            <h2>第1条（適用）</h2>
            <p>本規約は、本サービスの利用に関する運営者と利用者との間の一切の関係に適用されます。</p>
          </section>

          <section>
            <h2>第2条（アカウント）</h2>
            <ol>
              <li>本サービスの利用にはGoogleログインを利用できます。利用者は、利用するアカウントに関する情報を正しく管理してください。</li>
              <li>利用者は、自分に関係する利用について責任を負います。第三者のアカウントを不正に利用してはなりません。</li>
            </ol>
          </section>

          <section>
            <h2>第3条（禁止事項）</h2>
            <p>利用者は、本サービスの利用にあたり、次の行為をしてはなりません。</p>
            <ul>
              <li>不正アクセス、改ざん、その他本サービスの運営を妨害する行為</li>
              <li>他の利用者または第三者の権利を侵害する行為</li>
              <li>法令または公序良俗に反する行為</li>
              <li>本サービスで生成されたコンテンツを不正な目的に利用する行為</li>
              <li>本サービスの利用制限を回避する行為</li>
            </ul>
          </section>

          <section>
            <h2>第4条（ユーザーコンテンツ）</h2>
            <ol>
              <li>利用者が登録・インポートした問題文、チェック状態その他のコンテンツ（以下「ユーザーコンテンツ」といいます）は、利用者または正当な権利者に帰属します。</li>
              <li>利用者は、ユーザーコンテンツが第三者の権利を侵害しないことを保証してください。</li>
              <li>運営者は、本サービスの提供・維持・改善に必要な範囲で、ユーザーコンテンツを保存、処理、表示できます。</li>
            </ol>
          </section>

          <section>
            <h2>第5条（AI生成機能）</h2>
            <p>
              本サービスにはAIを利用した問題生成機能があります。生成結果の正確性、自然さ、適法性を保証するものではありません。
              利用者は生成結果を確認し、必要に応じて修正した上で利用してください。
            </p>
          </section>

          <section>
            <h2>第6条（サービスの変更・停止）</h2>
            <p>
              運営者は、保守、障害、その他の理由により、利用者への事前通知なく本サービスの全部または一部を変更、停止または終了できるものとします。
            </p>
          </section>

          <section>
            <h2>第7条（免責）</h2>
            <ol>
              <li>運営者は、本サービスの内容・正確性・継続性について、明示または黙示を問わず保証しません。</li>
              <li>運営者は、本サービスの利用により利用者に生じた損害について責任を負いません。</li>
            </ol>
          </section>

          <section>
            <h2>第8条（規約の変更）</h2>
            <p>運営者は、必要と判断した場合、本規約を変更できます。変更後の規約は、本ページに掲載した時点から効力を生じます。</p>
          </section>

          <section>
            <h2>第9条（準拠法・管轄）</h2>
            <p>本規約は日本法に準拠し、本サービスに関して紛争が生じた場合は、運営者の所在地を管轄する裁判所を第一審の専属的合意管轄裁判所とします。</p>
          </section>
        </article>
      </main>
      <LegalFooter />
    </div>
  );
}

export function PrivacyPage(_handle: Handle) {
  return () => (
    <div class="app-shell">
      <LegalHeader />
      <main class="legal-main">
        <article class="legal-card">
          <p class="eyebrow">PRIVACY POLICY</p>
          <h1>プライバシーポリシー</h1>
          <p class="legal-updated">制定日：2026年12月31日</p>

          <p>
            Shunei（以下「本サービス」といいます）は、利用者の個人情報を適切に取り扱います。
            本ポリシーは、本サービスにおける情報の取得、利用、保存、削除について定めます。
          </p>

          <section>
            <h2>1.取得する情報</h2>
            <h3>Googleログイン</h3>
            <p>
              本サービスはGoogle OAuthを利用します。ログイン時にGoogleのOpenID Connectを介して、Googleアカウントの識別子（<code>sub</code>）を取得します。
              メールアドレス、氏名、プロフィール画像は取得・保存しません。
            </p>
            <h3>ユーザーが登録する情報</h3>
            <p>問題文（日本語・英語）、チェック状態、問題集名、問題集と問題の関連情報を保存します。</p>
            <h3>AI生成機能</h3>
            <p>
              AI生成のリクエストで指定されたテーマ、難易度、生成数が処理に送信されます。利用回数の制限をユーザー識別子と日付とともに保存します。
            </p>
            <h3>ブラウザーに保存する情報</h3>
            <p>
              未ログイン時のプリセット問題のチェック状態、現在の問題、出題方向、選択中の問題集などをブラウザーのローカルストレージに保存する場合があります。
            </p>
          </section>

          <section>
            <h2>2.利用目的</h2>
            <ul>
              <li>ログイン・本人確認および利用者ごとのデータ表示・更新</li>
              <li>問題、チェック状態、問題集の保存と練習機能の提供</li>
              <li>AIによる問題候補の生成</li>
              <li>不正利用の防止、利用制限、障害対応およびサービス運用</li>
            </ul>
          </section>

          <section>
            <h2>3.保存先・第三者提供</h2>
            <p>
              登録データはCloudflare D1データベースに保存され、セッションは署名付きのHttpOnly Cookieとしてブラウザーに保持されます。
              セッションCookieの有効期間は原則7日間です。
            </p>
            <p>
              GoogleログインおよびAI生成にはGoogle、Cloudflareのサービスを利用します。これらのサービスへの情報提供は、各機能の提供に必要な範囲で行われます。
              法令に基づく場合を除き、利用者の個人情報を第三者に販売することはありません。
            </p>
          </section>

          <section>
            <h2>4.Cookie</h2>
            <p>
              本サービスはログインセッションとOAuth処理にCookieを使用します。ブラウザーの設定でCookieを無効にすると、ログインやセッション関連機能が利用できない場合があります。
            </p>
          </section>

          <section>
            <h2>5.外部送信・ログ</h2>
            <p>
              本サービスはCloudflare Workers上で動作し、運用上必要なアクセスログまたはエラー情報が記録される場合があります。
              利用者はGoogleアカウントの認証画面において、Google側のポリシーにも従って利用してください。
            </p>
          </section>

          <section>
            <h2>6.保存期間・削除</h2>
            <p>
              登録した問題・問題集・チェック状態は、利用者が削除するまで保存されます。
              CSVインポートは現在の問題を置換します。データの削除またはアカウントデータに関する問い合わせは、GitHubリポジトリのIssueからご連絡ください。
            </p>
          </section>

          <section>
            <h2>7.セキュリティ</h2>
            <p>
              本サービスはデータへのアクセスをGoogleの識別子に基づいて制限し、セッションCookieの署名、OAuth state、PKCEなどの仕組みを利用します。
              ただし、インターネット上の通信に完全な安全性を保証するものではありません。
            </p>
          </section>

          <section>
            <h2>8.ポリシーの変更</h2>
            <p>本ポリシーは必要に応じて変更されることがあります。重要な変更がある場合、本ページでお知らせします。</p>
          </section>

          <section>
            <h2>9.お問い合わせ</h2>
            <p>
              個人情報の取扱いに関するお問い合わせは、<a href="https://github.com/chibat/shunei/issues" target="_blank" rel="noopener noreferrer">GitHubリポジトリのIssue</a>からお願いします。
            </p>
          </section>
        </article>
      </main>
      <LegalFooter />
    </div>
  );
}
