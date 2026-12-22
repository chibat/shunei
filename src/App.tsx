import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import "./styles.css";

type Problem = {
  id: number;
  japanese: string;
  english: string;
  created_at: string;
  checked: boolean;
};

type ProblemDraft = Pick<Problem, "japanese" | "english">;
type Tab = "practice" | "manage";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `通信に失敗しました (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export default function App() {
  const [problems, setProblems] = createSignal<Problem[]>([]);
  const [tab, setTab] = createSignal<Tab>("practice");
  const [currentIndex, setCurrentIndex] = createSignal(0);
  const [showAnswer, setShowAnswer] = createSignal(false);
  const [draft, setDraft] = createSignal<ProblemDraft>({ japanese: "", english: "" });
  const [editingId, setEditingId] = createSignal<number | null>(null);
  const [uncheckedOnly, setUncheckedOnly] = createSignal(false);
  const [savingCheckId, setSavingCheckId] = createSignal<number | null>(null);
  const [error, setError] = createSignal("");
  const [notice, setNotice] = createSignal("");
  const [loading, setLoading] = createSignal(true);
  const [exporting, setExporting] = createSignal(false);
  const [importing, setImporting] = createSignal(false);

  async function loadProblems(): Promise<Problem[] | null> {
    setLoading(true);
    try {
      const loaded = await request<Problem[]>("/api/problems");
      setProblems(loaded);
      setError("");
      return loaded;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "問題を読み込めませんでした。");
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function exportProblems() {
    setError("");
    setNotice("");
    setExporting(true);
    try {
      const loaded = await request<Problem[]>("/api/problems");
      const escapeCsv = (value: string) =>
        /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
      const rows = [
        ["japanese", "english", "checked"],
        ...loaded.map(({ japanese, english, checked }) => [
          japanese,
          english,
          checked ? "true" : "false",
        ]),
      ];
      const contents = `\uFEFF${rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n")}\r\n`;
      const url = URL.createObjectURL(new Blob([contents], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `shunei-problems-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`${loaded.length} 件の問題をエクスポートしました。`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "問題データをエクスポートできませんでした。");
    } finally {
      setExporting(false);
    }
  }

  async function importProblems(event: Event) {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setError("");
    setNotice("");
    setImporting(true);
    try {
      const contents = await file.text();
      if (!window.confirm("現在の問題をCSVファイルの内容で置き換えます。この操作は取り消せません。続行しますか？")) {
        return;
      }

      const result = await request<{ imported: number }>("/api/problems/import", {
        method: "POST",
        body: contents,
        headers: { "Content-Type": "text/csv; charset=utf-8" },
      });
      const loaded = await loadProblems();
      if (!loaded) {
        setError("インポートは完了しましたが、一覧を再読み込みできませんでした。ページを再読み込みしてください。");
        return;
      }
      setCurrentIndex(0);
      setShowAnswer(false);
      setNotice(`${result.imported} 件の問題をインポートしました。`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "問題データをインポートできませんでした。");
    } finally {
      setImporting(false);
    }
  }

  onSettled(() => {
    void loadProblems();
  });

  const filteredProblems = createMemo(() =>
    problems().filter((problem) => !uncheckedOnly() || !problem.checked),
  );
  const currentProblem = createMemo(() => filteredProblems()[currentIndex()]);

  function moveToNext() {
    if (filteredProblems().length < 2) {
      setShowAnswer(false);
      return;
    }
    setCurrentIndex((index) => (index + 1) % filteredProblems().length);
    setShowAnswer(false);
  }

  function startEditing(problem: Problem) {
    setEditingId(problem.id);
    setDraft({
      japanese: problem.japanese,
      english: problem.english,
    });
    setNotice("");
  }

  function clearForm() {
    setEditingId(null);
    setDraft({ japanese: "", english: "" });
  }

  async function saveProblem(event: SubmitEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const id = editingId();
      const saved = await request<Problem>(id ? `/api/problems/${id}` : "/api/problems", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(draft()),
      });
      const loaded = await loadProblems();
      const current = loaded ?? problems().map((problem) => problem.id === saved.id ? saved : problem);
      const includesSaved = current.some((problem) => problem.id === saved.id);
      const latest = includesSaved ? current : [...current, saved];
      if (!loaded || !includesSaved) {
        setProblems(latest);
      }
      clearForm();
      setNotice(id ? "問題を更新しました。" : "問題を登録しました。");
      const visible = latest.filter((problem) => !uncheckedOnly() || !problem.checked);
      setCurrentIndex(Math.max(0, visible.findIndex((problem) => problem.id === saved.id)));
      setShowAnswer(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "問題を保存できませんでした。");
    }
  }

  async function deleteProblem(problem: Problem) {
    if (!window.confirm(`「${problem.japanese}」を削除しますか？`)) return;
    setError("");
    setNotice("");
    try {
      await request<void>(`/api/problems/${problem.id}`, { method: "DELETE" });
      await loadProblems();
      if (editingId() === problem.id) clearForm();
      setCurrentIndex(0);
      setNotice("問題を削除しました。");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "問題を削除できませんでした。");
    }
  }

  async function updateChecked(problem: Problem, checked: boolean) {
    const previousIndex = currentIndex();
    const optimisticProblems = problems().map((item) =>
      item.id === problem.id ? { ...item, checked } : item,
    );
    setProblems(optimisticProblems);
    setSavingCheckId(problem.id);
    setError("");

    if (uncheckedOnly() && checked) {
      const visibleAfterUpdate = optimisticProblems.filter((item) => !item.checked);
      setCurrentIndex(Math.min(previousIndex, Math.max(0, visibleAfterUpdate.length - 1)));
      setShowAnswer(false);
    }

    try {
      const updated = await request<Problem>(`/api/problems/${problem.id}`, {
        method: "PATCH",
        body: JSON.stringify({ checked }),
      });
      setProblems((items) => items.map((item) => item.id === updated.id ? updated : item));
    } catch (caught) {
      setProblems((items) =>
        items.map((item) => item.id === problem.id ? { ...item, checked: problem.checked } : item),
      );
      setCurrentIndex(previousIndex);
      setError(caught instanceof Error ? caught.message : "チェック状態を保存できませんでした。");
    } finally {
      setSavingCheckId(null);
    }
  }

  function changeTab(nextTab: Tab) {
    setTab(nextTab);
    setError("");
    setNotice("");
  }

  onSettled(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditingText =
        target instanceof HTMLElement &&
        (target.isContentEditable || target.matches("input, textarea, select"));
      if (
        tab() !== "practice" ||
        isEditingText ||
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }

      switch (event.key.toLowerCase()) {
        case "j":
          event.preventDefault();
          setShowAnswer((visible) => !visible);
          break;
        case "l":
          event.preventDefault();
          moveToNext();
          break;
        case "n": {
          const problem = currentProblem();
          if (!showAnswer() || !problem || savingCheckId() === problem.id) return;
          event.preventDefault();
          void updateChecked(problem, !problem.checked);
          break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  return (
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="#" onClick={() => changeTab("practice")} aria-label="ホーム">
          <span class="brand-mark">瞬</span>
          <span class="brand-name">瞬間英作文<span class="brand-dot">.</span></span>
        </a>
        <div class="topbar-right">
          <span class="private-badge"><span /> PRIVATE STUDY</span>
          <div class="avatar">S</div>
        </div>
      </header>

      <main>

        <nav class="tabs" aria-label="メインメニュー">
          <button class={tab() === "practice" ? "tab active" : "tab"} onClick={() => changeTab("practice")}>
            <span class="tab-icon">01</span> 練習する
          </button>
          <button class={tab() === "manage" ? "tab active" : "tab"} onClick={() => changeTab("manage")}>
            <span class="tab-icon">02</span> 問題を管理
            <span class="tab-count">{problems().length}</span>
          </button>
        </nav>

        <Show when={error() || notice()}>
          <div class={error() ? "feedback error" : "feedback success"} role="status">
            <span>{error() || notice()}</span>
            <Show when={error()}>
              <button onClick={() => setError("")} aria-label="エラーを閉じる">×</button>
            </Show>
          </div>
        </Show>

        <Show
          when={tab() === "practice"}
          fallback={
            <section class="manage-layout">
              <div class="practice-heading">
                <div>
                  <p class="eyebrow">BUILD YOUR OWN LIBRARY</p>
                  <h2>問題を管理</h2>
                </div>
                <div class="total-count"><strong>{problems().length}</strong><span>登録済み</span></div>
              </div>
              <div class="manage-grid">
                <form class="editor-card" onSubmit={(event) => void saveProblem(event)}>
                  <div class="editor-title">
                    <span class="editor-icon">{editingId() ? "✎" : "+"}</span>
                    <div><h3>{editingId() ? "問題を編集" : "新しい問題"}</h3><p>日本語と英語のペアを登録</p></div>
                  </div>
                  <label class="field-label" for="japanese">日本語 <span>必須</span></label>
                  <textarea
                    id="japanese"
                    rows={3}
                    maxlength={1000}
                    required
                    placeholder="例：私は毎朝コーヒーを飲みます。"
                    value={draft().japanese}
                    onInput={(event) => setDraft({ ...draft(), japanese: event.currentTarget.value })}
                  />
                  <label class="field-label" for="english">英語 <span>必須</span></label>
                  <textarea
                    id="english"
                    rows={3}
                    maxlength={1000}
                    required
                    placeholder="例：I drink coffee every morning."
                    value={draft().english}
                    onInput={(event) => setDraft({ ...draft(), english: event.currentTarget.value })}
                  />
                  <div class="form-actions">
                    <Show when={editingId() !== null}>
                      <button type="button" class="button button-quiet" onClick={clearForm}>キャンセル</button>
                    </Show>
                    <button type="submit" class="button button-primary">{editingId() ? "変更を保存" : "問題を登録"} <span class="button-arrow">→</span></button>
                  </div>
                </form>

                <div class="problem-list-card">
                  <div class="list-heading"><div><h3>登録した問題</h3><p>編集または削除できます</p></div><span class="list-count">{problems().length}</span></div>
                  <div class="data-tools">
                    <button
                      type="button"
                      class="button button-secondary"
                      disabled={exporting() || importing()}
                      onClick={() => void exportProblems()}
                    >
                      {exporting() ? "準備中…" : "CSVをエクスポート"}
                    </button>
                    <label class="button button-secondary import-file-button">
                      {importing() ? "インポート中…" : "CSVをインポート"}
                      <input
                        class="file-input"
                        type="file"
                        accept=".csv,text/csv"
                        aria-label="インポートするCSVファイル"
                        disabled={exporting() || importing()}
                        onChange={(event) => void importProblems(event)}
                      />
                    </label>
                    <span>インポートすると現在の問題が置き換わります。</span>
                  </div>
                  <Show when={!loading()} fallback={<div class="list-empty">読み込み中…</div>}>
                    <Show when={problems().length > 0} fallback={<div class="list-empty"><span>ここに登録した問題が表示されます。</span></div>}>
                      <div class="problem-list">
                        <For each={problems()}>
                          {(problem, index) => (
                            <article class={editingId() === problem.id ? "problem-row selected" : "problem-row"}>
                              <span class="row-number">{String(index() + 1).padStart(2, "0")}</span>
                              <div class="row-content">
                                <p class="row-japanese">{problem.japanese}</p>
                                <p class="row-english">{problem.english}</p>
                              </div>
                              <div class="row-actions">
                                <button aria-label="問題を編集" title="編集" onClick={() => startEditing(problem)}>✎</button>
                                <button class="delete-action" aria-label="問題を削除" title="削除" onClick={() => void deleteProblem(problem)}>×</button>
                              </div>
                            </article>
                          )}
                        </For>
                      </div>
                    </Show>
                  </Show>
                </div>
              </div>
            </section>
          }
        >
          <section class="practice-layout">
            <div class="practice-heading">
              <div>
                <p class="eyebrow">YOUR DAILY PRACTICE</p>
                <h2>英作文の練習</h2>
              </div>
              <Show when={problems().length > 0}>
                <div class="practice-controls">
                  <label class="unchecked-filter">
                    <input
                      type="checkbox"
                      checked={uncheckedOnly()}
                      onChange={(event) => {
                        setUncheckedOnly(event.currentTarget.checked);
                        setCurrentIndex(0);
                        setShowAnswer(false);
                      }}
                    />
                    <span>未チェックのみ</span>
                  </label>
                </div>
              </Show>
            </div>

            <Show when={!loading()} fallback={<div class="empty-card"><span class="loader" />問題を読み込んでいます…</div>}>
              <Show
                when={currentProblem()}
                fallback={
                  <div class="empty-card">
                    <span class="empty-icon">✳</span>
                    <h3>{problems().length === 0 ? "問題を登録して始めましょう" : "未チェックの問題はありません"}</h3>
                    <p>{problems().length === 0 ? "管理画面から自分の例文を追加できます。" : "チェックを外すか、未チェックフィルターを解除してください。"}</p>
                    <Show when={problems().length === 0}>
                      <button class="button button-primary" onClick={() => changeTab("manage")}>問題を登録する <span class="button-arrow">→</span></button>
                    </Show>
                  </div>
                }
              >
                <article class="question-card">
                  <div class="card-topline">
                    <span class="card-label"><span class="label-dot" /> TRANSLATE THIS</span>
                    <span class="question-count">{String(currentIndex() + 1).padStart(2, "0")} <i>/</i> {String(filteredProblems().length).padStart(2, "0")}</span>
                  </div>
                  <div class="question-content">
                    <p class="japanese-sentence">{currentProblem()?.japanese}</p>
                    <p class="prompt-hint">この文を英語にしてみましょう。</p>
                  </div>
                  <div class={showAnswer() ? "answer-panel revealed" : "answer-panel"}>
                    <Show when={showAnswer()} fallback={<span class="answer-placeholder"><span />答えはまだ表示されていません</span>}>
                      <span class="answer-label">SUGGESTED ANSWER</span>
                      <p>{currentProblem()?.english}</p>
                    </Show>
                  </div>
                  <Show when={showAnswer()}>
                    <label class="answer-check">
                      <input
                        type="checkbox"
                        aria-keyshortcuts="N"
                        checked={currentProblem()?.checked ?? false}
                        disabled={savingCheckId() === currentProblem()?.id}
                        onChange={(event) => {
                          const problem = currentProblem();
                          if (problem) void updateChecked(problem, event.currentTarget.checked);
                        }}
                      />
                      <span>この問題をチェック済みにする</span>
                      <kbd>N</kbd>
                      <Show when={savingCheckId() === currentProblem()?.id}>
                        <span class="saving-check">保存中…</span>
                      </Show>
                    </label>
                  </Show>
                  <div class="card-actions">
                    <button
                      class="button button-secondary"
                      aria-keyshortcuts="J"
                      onClick={() => setShowAnswer((visible) => !visible)}
                    >
                      {showAnswer() ? "答えを隠す" : "答えを見る"}
                      <kbd>J</kbd>
                      <span class="button-arrow">{showAnswer() ? "↗" : "↓"}</span>
                    </button>
                    <button class="button button-primary" aria-keyshortcuts="L" onClick={moveToNext}>
                      次の問題へ <kbd>L</kbd> <span class="button-arrow">→</span>
                    </button>
                  </div>
                </article>
                <div class="practice-tip"><span class="tip-star">✳</span> まず声に出してから、答えを確認してみましょう。</div>
              </Show>
            </Show>
          </section>
        </Show>
      </main>

      <footer><span>一文ずつ、確かな一歩。</span><span>YOUR OWN SENTENCES, YOUR OWN PACE.</span></footer>
    </div>
  );
}
