interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  BASIC_AUTH_USERNAME: string;
  BASIC_AUTH_PASSWORD: string;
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

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

function toProblem(row: ProblemRow): Problem {
  return { ...row, checked: row.checked === 1 };
}

function unauthorized(): Response {
  return new Response("認証が必要です。", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Sentence Practice", charset="UTF-8"',
    },
  });
}

async function matchesCredentials(
  authorization: string | null,
  username: string,
  password: string,
): Promise<boolean> {
  if (!authorization?.startsWith("Basic ")) return false;

  let provided: string;
  try {
    provided = new TextDecoder().decode(
      Uint8Array.from(atob(authorization.slice(6)), (character) => character.charCodeAt(0)),
    );
  } catch {
    return false;
  }

  const expected = `${username}:${password}`;
  const [providedDigest, expectedDigest] = await Promise.all(
    [provided, expected].map((value) =>
      crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
  const providedBytes = new Uint8Array(providedDigest);
  const expectedBytes = new Uint8Array(expectedDigest);
  let difference = 0;
  for (let index = 0; index < providedBytes.length; index += 1) {
    difference |= providedBytes[index] ^ expectedBytes[index];
  }
  return difference === 0;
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

async function handleApi(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/problems/import") {
    if (request.method !== "POST") {
      return jsonError("この HTTP メソッドには対応していません。", 405);
    }

    const imported = parseImportCsv(await request.text().catch(() => ""));
    if (!imported) {
      return jsonError("CSV形式または問題データが不正です。最大5000件まで登録できます。", 400);
    }

    await env.DB.batch([
      env.DB.prepare("DELETE FROM problems"),
      env.DB.prepare(
        `INSERT INTO problems (japanese, english, checked)
         SELECT json_extract(value, '$.japanese'),
                json_extract(value, '$.english'),
                json_extract(value, '$.checked')
         FROM json_each(?)`,
      ).bind(JSON.stringify(imported)),
    ]);
    return Response.json({ imported: imported.length });
  }

  if (pathname === "/api/problems") {
    if (request.method !== "GET" && request.method !== "POST") {
      return jsonError("この HTTP メソッドには対応していません。", 405);
    }

    if (request.method === "GET") {
      const { results } = await env.DB.prepare(
        "SELECT id, japanese, english, created_at, checked FROM problems ORDER BY id ASC",
      ).all<ProblemRow>();
      return Response.json(results.map(toProblem));
    }

    const input = await readProblemInput(request);
    if (!input) return jsonError("日本語・英語は必須です。入力内容も確認してください。", 400);

    const result = await env.DB.prepare(
      "INSERT INTO problems (japanese, english) VALUES (?, ?)",
    )
      .bind(input.japanese, input.english)
      .run();
    const problem = await env.DB.prepare(
      "SELECT id, japanese, english, created_at, checked FROM problems WHERE id = ?",
    )
      .bind(result.meta.last_row_id)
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

    const result = await env.DB.prepare("UPDATE problems SET checked = ? WHERE id = ?")
      .bind(checked ? 1 : 0, id)
      .run();
    if (result.meta.changes === 0) return jsonError("問題が見つかりません。", 404);

    const problem = await env.DB.prepare(
      "SELECT id, japanese, english, created_at, checked FROM problems WHERE id = ?",
    )
      .bind(id)
      .first<ProblemRow>();
    if (!problem) return jsonError("更新した問題を取得できませんでした。", 500);
    return Response.json(toProblem(problem));
  }

  if (request.method === "PUT") {
    const input = await readProblemInput(request);
    if (!input) return jsonError("日本語・英語は必須です。入力内容も確認してください。", 400);

    const result = await env.DB.prepare(
      "UPDATE problems SET japanese = ?, english = ? WHERE id = ?",
    )
      .bind(input.japanese, input.english, id)
      .run();
    if (result.meta.changes === 0) return jsonError("問題が見つかりません。", 404);

    const problem = await env.DB.prepare(
      "SELECT id, japanese, english, created_at, checked FROM problems WHERE id = ?",
    )
      .bind(id)
      .first<ProblemRow>();
    if (!problem) return jsonError("更新した問題を取得できませんでした。", 500);
    return Response.json(toProblem(problem));
  }

  if (request.method === "DELETE") {
    const result = await env.DB.prepare("DELETE FROM problems WHERE id = ?").bind(id).run();
    if (result.meta.changes === 0) return jsonError("問題が見つかりません。", 404);
    return new Response(null, { status: 204 });
  }

  return jsonError("この HTTP メソッドには対応していません。", 405);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { BASIC_AUTH_USERNAME, BASIC_AUTH_PASSWORD } = env;
    if (!BASIC_AUTH_USERNAME || !BASIC_AUTH_PASSWORD) {
      return new Response("Basic 認証の環境変数が設定されていません。", { status: 503 });
    }
    if (
      !(await matchesCredentials(
        request.headers.get("Authorization"),
        BASIC_AUTH_USERNAME,
        BASIC_AUTH_PASSWORD,
      ))
    ) {
      return unauthorized();
    }

    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) return handleApi(request, env);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
