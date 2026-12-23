import { createRemoteJWKSet, errors, jwtVerify } from "jose";

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
}

interface ProblemRow {
  id: number;
  japanese: string;
  english: string;
  created_at: string;
  checked: number;
}

interface Problem extends Omit<ProblemRow, "checked"> {
  checked: boolean;
}

interface ProblemInput {
  japanese: string;
  english: string;
}

interface ImportedProblem extends ProblemInput {
  checked: boolean;
}

const MAX_IMPORTED_PROBLEMS = 5000;
const remoteJwks = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

function toProblem(row: ProblemRow): Problem {
  return { ...row, checked: row.checked === 1 };
}

function accessIssuer(teamDomain: string): string | null {
  try {
    const url = new URL(teamDomain);
    if (
      url.protocol !== "https:" ||
      !url.hostname.endsWith(".cloudflareaccess.com") ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function getRemoteJwks(issuer: string) {
  let jwks = remoteJwks.get(issuer);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer));
    remoteJwks.set(issuer, jwks);
  }
  return jwks;
}

function isLoopbackRequest(request: Request): boolean {
  const hostname = new URL(request.url).hostname;
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

async function authenticateAccess(request: Request, env: Env): Promise<string | Response> {
  if (!env.CF_ACCESS_TEAM_DOMAIN || !env.CF_ACCESS_AUD) {
    return new Response("Cloudflare Access の設定がありません。", { status: 503 });
  }

  const issuer = accessIssuer(env.CF_ACCESS_TEAM_DOMAIN);
  if (!issuer) {
    return new Response("Cloudflare Access のチームドメイン設定が不正です。", { status: 503 });
  }

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) {
    return new Response("Cloudflare Access による認証が必要です。", { status: 403 });
  }

  try {
    const { payload } = await jwtVerify(token, getRemoteJwks(issuer), {
      issuer,
      audience: env.CF_ACCESS_AUD,
    });
    if (typeof payload.email !== "string" || payload.email.trim().length === 0) {
      console.warn("Cloudflare Access JWT does not contain an email claim.");
      return new Response("認証情報からメールアドレスを取得できません。", { status: 403 });
    }

    const email = payload.email.trim().toLowerCase();
    console.info("Cloudflare Access authenticated.", { email });
    return email;
  } catch (caught) {
    if (caught instanceof errors.JOSEError) {
      if (caught.code === "ERR_JWKS_TIMEOUT") {
        console.error("Cloudflare Access signing-key request timed out.");
        return new Response("認証サービスがタイムアウトしました。", { status: 503 });
      }
      console.warn("Cloudflare Access JWT rejected.", caught.code);
      return new Response("Cloudflare Access による認証が必要です。", { status: 403 });
    }

    console.error(
      "Cloudflare Access signing-key verification failed.",
      caught instanceof Error ? caught.message : "Unknown verification error",
    );
    return new Response("認証サービスを利用できません。", { status: 503 });
  }
}

async function hashEmail(email: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(email.trim().toLowerCase()),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function parseProblemInput(body: unknown): ProblemInput | null {
  if (typeof body !== "object" || body === null) return null;
  const input = body as Record<string, unknown>;
  if (
    typeof input.japanese !== "string" ||
    typeof input.english !== "string"
  ) {
    return null;
  }

  const japanese = input.japanese.trim();
  const english = input.english.trim();
  if (
    japanese.length === 0 ||
    english.length === 0 ||
    japanese.length > 1000 ||
    english.length > 1000
  ) {
    return null;
  }
  return { japanese, english };
}

function parseImportCsv(csv: string): ImportedProblem[] | null {
  const source = csv.startsWith("\uFEFF") ? csv.slice(1) : csv;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let quoteClosed = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === ",") {
      row.push(field);
      field = "";
      quoteClosed = false;
    } else if (character === "\r" || character === "\n") {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      quoteClosed = false;
    } else if (character === '"') {
      if (field.length > 0 || quoteClosed) return null;
      quoted = true;
    } else {
      if (quoteClosed) return null;
      field += character;
    }
  }

  if (quoted) return null;
  if (field.length > 0 || row.length > 0 || quoteClosed) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length === 0 || rows[0].join(",") !== "japanese,english,checked") {
    return null;
  }

  const records = rows.slice(1);
  if (records.length > MAX_IMPORTED_PROBLEMS) return null;

  const problems: ImportedProblem[] = [];
  for (const record of records) {
    if (record.length !== 3 || (record[2] !== "true" && record[2] !== "false")) return null;
    const input = parseProblemInput({ japanese: record[0], english: record[1] });
    if (!input) return null;
    problems.push({ ...input, checked: record[2] === "true" });
  }
  return problems;
}

async function readProblemInput(request: Request): Promise<ProblemInput | null> {
  return parseProblemInput(await request.json().catch(() => null));
}

async function handleApi(request: Request, env: Env, emailHash: string): Promise<Response> {
  const { pathname } = new URL(request.url);

  await env.DB.prepare(
    "UPDATE problems SET user_email_hash = ? WHERE user_email_hash IS NULL",
  )
    .bind(emailHash)
    .run();

  if (pathname === "/api/problems/import") {
    if (request.method !== "POST") {
      return jsonError("この HTTP メソッドには対応していません。", 405);
    }

    const imported = parseImportCsv(await request.text().catch(() => ""));
    if (!imported) {
      return jsonError("CSV形式または問題データが不正です。最大5000件まで登録できます。", 400);
    }

    await env.DB.batch([
      env.DB.prepare("DELETE FROM problems WHERE user_email_hash = ?").bind(emailHash),
      env.DB.prepare(
        `INSERT INTO problems (user_email_hash, japanese, english, checked)
         SELECT ?,
                json_extract(value, '$.japanese'),
                json_extract(value, '$.english'),
                json_extract(value, '$.checked')
         FROM json_each(?)`,
      ).bind(emailHash, JSON.stringify(imported)),
    ]);
    return Response.json({ imported: imported.length });
  }

  if (pathname === "/api/problems") {
    if (request.method !== "GET" && request.method !== "POST") {
      return jsonError("この HTTP メソッドには対応していません。", 405);
    }

    if (request.method === "GET") {
      const { results } = await env.DB.prepare(
        `SELECT id, japanese, english, created_at, checked
         FROM problems WHERE user_email_hash = ? ORDER BY id ASC`,
      ).bind(emailHash).all<ProblemRow>();
      return Response.json(results.map(toProblem));
    }

    const input = await readProblemInput(request);
    if (!input) return jsonError("日本語・英語は必須です。入力内容も確認してください。", 400);

    const result = await env.DB.prepare(
      "INSERT INTO problems (user_email_hash, japanese, english) VALUES (?, ?, ?)",
    )
      .bind(emailHash, input.japanese, input.english)
      .run();
    const problem = await env.DB.prepare(
      `SELECT id, japanese, english, created_at, checked
       FROM problems WHERE id = ? AND user_email_hash = ?`,
    )
      .bind(result.meta.last_row_id, emailHash)
      .first<ProblemRow>();
    if (!problem) return jsonError("登録した問題を取得できませんでした。", 500);
    return Response.json(toProblem(problem), { status: 201 });
  }

  const match = pathname.match(/^\/api\/problems\/(\d+)$/);
  if (!match) return jsonError("API が見つかりません。", 404);

  const id = Number(match[1]);
  if (!Number.isSafeInteger(id) || id < 1) return jsonError("問題 ID が不正です。", 400);

  if (request.method === "PATCH") {
    const body = await request.json().catch(() => null);
    const checked =
      typeof body === "object" && body !== null
        ? (body as Record<string, unknown>).checked
        : undefined;
    if (typeof checked !== "boolean") {
      return jsonError("チェック状態が不正です。", 400);
    }

    const result = await env.DB.prepare(
      "UPDATE problems SET checked = ? WHERE id = ? AND user_email_hash = ?",
    )
      .bind(checked ? 1 : 0, id, emailHash)
      .run();
    if (result.meta.changes === 0) return jsonError("問題が見つかりません。", 404);

    const problem = await env.DB.prepare(
      `SELECT id, japanese, english, created_at, checked
       FROM problems WHERE id = ? AND user_email_hash = ?`,
    )
      .bind(id, emailHash)
      .first<ProblemRow>();
    if (!problem) return jsonError("更新した問題を取得できませんでした。", 500);
    return Response.json(toProblem(problem));
  }

  if (request.method === "PUT") {
    const input = await readProblemInput(request);
    if (!input) return jsonError("日本語・英語は必須です。入力内容も確認してください。", 400);

    const result = await env.DB.prepare(
      `UPDATE problems SET japanese = ?, english = ?
       WHERE id = ? AND user_email_hash = ?`,
    )
      .bind(input.japanese, input.english, id, emailHash)
      .run();
    if (result.meta.changes === 0) return jsonError("問題が見つかりません。", 404);

    const problem = await env.DB.prepare(
      `SELECT id, japanese, english, created_at, checked
       FROM problems WHERE id = ? AND user_email_hash = ?`,
    )
      .bind(id, emailHash)
      .first<ProblemRow>();
    if (!problem) return jsonError("更新した問題を取得できませんでした。", 500);
    return Response.json(toProblem(problem));
  }

  if (request.method === "DELETE") {
    const result = await env.DB.prepare(
      "DELETE FROM problems WHERE id = ? AND user_email_hash = ?",
    ).bind(id, emailHash).run();
    if (result.meta.changes === 0) return jsonError("問題が見つかりません。", 404);
    return new Response(null, { status: 204 });
  }

  return jsonError("この HTTP メソッドには対応していません。", 405);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    let email: string;
    if (import.meta.env.DEV && isLoopbackRequest(request)) {
      email = "local-development";
    } else {
      const authenticationResult = await authenticateAccess(request, env);
      if (authenticationResult instanceof Response) return authenticationResult;
      email = authenticationResult;
    }

    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) {
      return handleApi(request, env, await hashEmail(email));
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
