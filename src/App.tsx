import { on } from "remix/component";
import type { Handle } from "remix/component";
import "./styles.css";

type Problem = {
  id: number;
  japanese: string;
  english: string;
  created_at: string;
  checked: boolean;
};

type ProblemDraft = Pick<Problem, "japanese" | "english">;
type ProblemSuggestion = ProblemDraft;
type Tab = "practice" | "manage";
type ProblemSet = {
  id: number;
  name: string;
  created_at: string;
  problem_ids: number[];
  problem_count: number;
};

const CURRENT_PROBLEM_STORAGE_KEY = "shunei.currentProblemId";
const PRESET_CURRENT_PROBLEM_STORAGE_KEY = "shunei.presetCurrentProblemId";
const PRESET_CHECKED_IDS_STORAGE_KEY = "shunei.presetCheckedIds";
const REVERSE_MODE_STORAGE_KEY = "shunei.reverseMode";
const SELECTED_PROBLEM_SET_STORAGE_KEY = "shunei.selectedProblemSetId";

class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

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
    throw new HttpError(body?.error || `通信に失敗しました (${response.status})`, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function LoadingIndicator(_handle: Handle) {
  return () => (
    <div class="app-shell">
      <div class="empty-card"><span class="loader" />アプリを読み込んでいます…</div>
    </div>
  );
}

export function App(handle: Handle) {
  let authenticated = false;
  let problems: Problem[] = [];
  let tab: Tab = "practice";
  let currentIndex = 0;
  let hasRestoredLocalState = false;
  let reverseMode = false;
  let showAnswer = false;
  let draft: ProblemDraft = { japanese: "", english: "" };
  let editingId: number | null = null;
  let uncheckedOnly = false;
  let savingCheckId: number | null = null;
  let error = "";
  let notice = "";
  let loading = true;
  let exporting = false;
  let importing = false;
  let aiTopic = "";
  let aiLevel: "beginner" | "intermediate" | "advanced" = "beginner";
  let aiCount = 3;
  let aiGenerating = false;
  let aiSuggestions: ProblemSuggestion[] = [];
  let aiSaved: boolean[] = [];
  let aiSavingIndex: number | null = null;
  let problemSets: ProblemSet[] = [];
  let selectedSetId: number | null = null;
  let hasRestoredProblemSet = false;
  let newSetName = "";
  let setSavingId: number | null = null;

  function filteredProblems() {
    const selectedSet = selectedSetId === null
      ? null
      : problemSets.find((set) => set.id === selectedSetId);
    return problems.filter((problem) =>
      (!selectedSet || selectedSet.problem_ids.includes(problem.id)) &&
      (!uncheckedOnly || !problem.checked),
    );
  }

  function currentProblem() {
    return filteredProblems()[currentIndex];
  }

  function currentProblemStorageKey() {
    return authenticated ? CURRENT_PROBLEM_STORAGE_KEY : PRESET_CURRENT_PROBLEM_STORAGE_KEY;
  }

  function readSavedCurrentProblemId(key: string): number | null {
    try {
      const savedId = window.localStorage.getItem(key);
      if (!savedId || !/^[1-9]\d*$/.test(savedId)) return null;
      const id = Number(savedId);
      return Number.isSafeInteger(id) ? id : null;
    } catch {
      error = "保存した問題を読み込めませんでした。";
      return null;
    }
  }

  function readPresetCheckedIds(): Set<number> {
    try {
      const saved = window.localStorage.getItem(PRESET_CHECKED_IDS_STORAGE_KEY);
      if (!saved) return new Set();
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error("Invalid saved preset check state");
      const ids: number[] = [];
      for (const id of parsed) {
        if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || id > 10) {
          throw new Error("Invalid saved preset check state");
        }
        ids.push(id);
      }
      return new Set(ids);
    } catch {
      error = "プリセットのチェック状態を読み込めませんでした。";
      return new Set();
    }
  }

  function saveCurrentProblem() {
    try {
      const problem = currentProblem();
      if (problem) {
        window.localStorage.setItem(currentProblemStorageKey(), String(problem.id));
      } else {
        window.localStorage.removeItem(currentProblemStorageKey());
      }
    } catch {
      error = "現在の問題を保存できませんでした。";
    }
  }

  function readSavedReverseMode(): boolean {
    try {
      return window.localStorage.getItem(REVERSE_MODE_STORAGE_KEY) === "en-ja";
    } catch {
      error = "出題方向を読み込めませんでした。";
      return false;
    }
  }

  function saveReverseMode() {
    try {
      window.localStorage.setItem(REVERSE_MODE_STORAGE_KEY, reverseMode ? "en-ja" : "ja-en");
    } catch {
      error = "出題方向を保存できませんでした。";
    }
  }

  function readSavedSelectedSetId(): number | null {
    try {
      const saved = window.localStorage.getItem(SELECTED_PROBLEM_SET_STORAGE_KEY);
      if (!saved) return null;
      const id = Number(saved);
      return Number.isSafeInteger(id) && id > 0 ? id : null;
    } catch {
      error = "選択した問題集を読み込めませんでした。";
      return null;
    }
  }

  function saveSelectedSetId() {
    try {
      if (selectedSetId === null) {
        window.localStorage.removeItem(SELECTED_PROBLEM_SET_STORAGE_KEY);
      } else {
        window.localStorage.setItem(SELECTED_PROBLEM_SET_STORAGE_KEY, String(selectedSetId));
      }
    } catch {
      error = "選択した問題集を保存できませんでした。";
    }
  }

  async function loadProblemSets(): Promise<ProblemSet[] | null> {
    if (!authenticated) return null;
    try {
      const loaded = await request<ProblemSet[]>("/api/problem-sets");
      problemSets = loaded;
      if (!problemSets.some((set) => set.id === selectedSetId)) {
        selectedSetId = null;
      }
      if (!hasRestoredProblemSet) {
        const savedSetId = readSavedSelectedSetId();
        selectedSetId = problemSets.some((set) => set.id === savedSetId) ? savedSetId : null;
        saveSelectedSetId();
        hasRestoredProblemSet = true;
      }
      return loaded;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題集を読み込めませんでした。";
      return null;
    }
  }

  async function loadProblems(endpoint = "/api/problems"): Promise<Problem[] | null> {
    loading = true;
    handle.update();
    try {
      const loaded = await request<Problem[]>(endpoint);
      error = "";
      if (endpoint === "/api/presets") {
        const checkedIds = readPresetCheckedIds();
        problems = loaded.map((problem) => ({ ...problem, checked: checkedIds.has(problem.id) }));
      } else {
        problems = loaded;
      }
      if (!hasRestoredLocalState) {
        reverseMode = readSavedReverseMode();
        saveReverseMode();
        const savedId = readSavedCurrentProblemId(currentProblemStorageKey());
        const savedIndex = filteredProblems().findIndex((problem) => problem.id === savedId);
        currentIndex = savedIndex >= 0 ? savedIndex : 0;
        hasRestoredLocalState = true;
        saveCurrentProblem();
      }
      return loaded;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題を読み込めませんでした。";
      return null;
    } finally {
      loading = false;
      handle.update();
    }
  }

  async function initialize() {
    loading = true;
    handle.update();
    try {
      await request<{ authenticated: boolean }>("/api/session");
      authenticated = true;
      await loadProblems();
      await loadProblemSets();
    } catch (caught) {
      authenticated = false;
      if (caught instanceof HttpError && caught.status === 401) {
        error = "";
        await loadProblems("/api/presets");
        return;
      }
      loading = false;
      error = caught instanceof Error ? caught.message : "ログイン状態を確認できませんでした。";
      handle.update();
    }
  }

  async function exportProblems() {
    error = "";
    notice = "";
    exporting = true;
    handle.update();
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
      notice = `${loaded.length} 件の問題をエクスポートしました。`;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題データをエクスポートできませんでした。";
    } finally {
      exporting = false;
      handle.update();
    }
  }

  async function importProblems(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    error = "";
    notice = "";
    importing = true;
    handle.update();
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
        error = "インポートは完了しましたが、一覧を再読み込みできませんでした。ページを再読み込みしてください。";
        return;
      }
      currentIndex = 0;
      showAnswer = false;
      saveCurrentProblem();
      notice = `${result.imported} 件の問題をインポートしました。`;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題データをインポートできませんでした。";
    } finally {
      importing = false;
      handle.update();
    }
  }

  function moveToNext() {
    const visible = filteredProblems();
    if (visible.length < 2) {
      showAnswer = false;
      saveCurrentProblem();
      return;
    }
    currentIndex = (currentIndex + 1) % visible.length;
    showAnswer = false;
    saveCurrentProblem();
  }

  function stopSpeech() {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function speakAnswer() {
    const answer = currentProblem()?.english;
    if (!answer) return;
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      error = "このブラウザは音声読み上げに対応していません。";
      handle.update();
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(answer);
    utterance.lang = "en-US";
    utterance.onerror = (event) => {
      if (event.error === "canceled" || event.error === "interrupted") return;
      error = "音声を再生できませんでした。";
      handle.update();
    };
    window.speechSynthesis.speak(utterance);
  }

  function renderSpeechButton() {
    return (
      <button
        type="button"
        class="speech-button"
        aria-keyshortcuts="H"
        aria-label="英文を音声で再生"
        title="英文を音声で再生"
        mix={on("click", speakAnswer)}
      >
        <span aria-hidden="true">▶</span> 読み上げ <kbd>H</kbd>
      </button>
    );
  }

  function setReverseMode(enabled: boolean) {
    if (reverseMode === enabled) return;
    stopSpeech();
    reverseMode = enabled;
    showAnswer = false;
    saveReverseMode();
    handle.update();
  }

  function advancePractice() {
    stopSpeech();
    if (showAnswer) {
      moveToNext();
    } else {
      showAnswer = true;
    }
    handle.update();
  }

  function startEditing(problem: Problem) {
    editingId = problem.id;
    draft = { japanese: problem.japanese, english: problem.english };
    notice = "";
    handle.update();
  }

  function clearForm() {
    editingId = null;
    draft = { japanese: "", english: "" };
    handle.update();
  }

  async function saveProblem(event: SubmitEvent) {
    event.preventDefault();
    error = "";
    notice = "";
    handle.update();
    try {
      const id = editingId;
      const saved = await request<Problem>(id ? `/api/problems/${id}` : "/api/problems", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(draft),
      });
      const loaded = await loadProblems();
      const current = loaded ?? problems.map((problem) => problem.id === saved.id ? saved : problem);
      const includesSaved = current.some((problem) => problem.id === saved.id);
      const latest = includesSaved ? current : [...current, saved];
      if (!loaded || !includesSaved) problems = latest;

      editingId = null;
      draft = { japanese: "", english: "" };
      notice = id ? "問題を更新しました。" : "問題を登録しました。";
      const visible = latest.filter((problem) => !uncheckedOnly || !problem.checked);
      currentIndex = Math.max(0, visible.findIndex((problem) => problem.id === saved.id));
      showAnswer = false;
      saveCurrentProblem();
      handle.update();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題を保存できませんでした。";
      handle.update();
    }
  }

  async function generateProblems(event: SubmitEvent) {
    event.preventDefault();
    error = "";
    notice = "";
    aiGenerating = true;
    aiSuggestions = [];
    aiSaved = [];
    handle.update();
    try {
      const result = await request<{ problems: ProblemSuggestion[] }>("/api/problems/generate", {
        method: "POST",
        body: JSON.stringify({ topic: aiTopic, level: aiLevel, count: aiCount }),
      });
      aiSuggestions = result.problems;
      aiSaved = result.problems.map(() => false);
      notice = `${result.problems.length}件の候補を生成しました。内容を確認してから追加してください。`;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "AIで問題を生成できませんでした。";
    } finally {
      aiGenerating = false;
      handle.update();
    }
  }

  async function saveAiSuggestion(index: number) {
    const suggestion = aiSuggestions[index];
    if (!suggestion || aiSavingIndex !== null || aiSaved[index]) return;
    error = "";
    notice = "";
    aiSavingIndex = index;
    handle.update();
    try {
      const saved = await request<Problem>("/api/problems", {
        method: "POST",
        body: JSON.stringify(suggestion),
      });
      const loaded = await loadProblems();
      if (!loaded) {
        problems = [saved, ...problems.filter((problem) => problem.id !== saved.id)];
        error = "問題は追加されましたが、一覧を再読み込みできませんでした。ページを再読み込みしてください。";
      } else {
        notice = "問題を追加しました。";
      }
      aiSaved = aiSaved.map((isSaved, savedIndex) => savedIndex === index || isSaved);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "生成した問題を追加できませんでした。";
    } finally {
      aiSavingIndex = null;
      handle.update();
    }
  }

  async function deleteProblem(problem: Problem) {
    if (!window.confirm(`「${problem.japanese}」を削除しますか？`)) return;
    error = "";
    notice = "";
    handle.update();
    try {
      await request<void>(`/api/problems/${problem.id}`, { method: "DELETE" });
      await loadProblems();
      if (editingId === problem.id) {
        editingId = null;
        draft = { japanese: "", english: "" };
      }
      currentIndex = 0;
      saveCurrentProblem();
      notice = "問題を削除しました。";
      handle.update();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題を削除できませんでした。";
      handle.update();
    }
  }

  async function updateChecked(problem: Problem, checked: boolean) {
    const previousIndex = currentIndex;
    const optimisticProblems = problems.map((item) =>
      item.id === problem.id ? { ...item, checked } : item,
    );
    if (!authenticated) {
      try {
        window.localStorage.setItem(
          PRESET_CHECKED_IDS_STORAGE_KEY,
          JSON.stringify(optimisticProblems.filter((item) => item.checked).map((item) => item.id)),
        );
      } catch {
        error = "プリセットのチェック状態を保存できませんでした。";
        handle.update();
        return;
      }
      problems = optimisticProblems;
      error = "";
      if (uncheckedOnly && checked) {
        const visibleAfterUpdate = optimisticProblems.filter((item) => !item.checked);
        currentIndex = Math.min(previousIndex, Math.max(0, visibleAfterUpdate.length - 1));
        stopSpeech();
        showAnswer = false;
        saveCurrentProblem();
      }
      handle.update();
      return;
    }

    problems = optimisticProblems;
    savingCheckId = problem.id;
    error = "";

    if (uncheckedOnly && checked) {
      const visibleAfterUpdate = optimisticProblems.filter((item) => !item.checked);
      currentIndex = Math.min(previousIndex, Math.max(0, visibleAfterUpdate.length - 1));
      stopSpeech();
      showAnswer = false;
      saveCurrentProblem();
    }
    handle.update();

    try {
      const updated = await request<Problem>(`/api/problems/${problem.id}`, {
        method: "PATCH",
        body: JSON.stringify({ checked }),
      });
      problems = problems.map((item) => item.id === updated.id ? updated : item);
    } catch (caught) {
      problems = problems.map((item) =>
        item.id === problem.id ? { ...item, checked: problem.checked } : item,
      );
      currentIndex = previousIndex;
      saveCurrentProblem();
      error = caught instanceof Error ? caught.message : "チェック状態を保存できませんでした。";
    } finally {
      savingCheckId = null;
      handle.update();
    }
  }

  async function createProblemSet(event: SubmitEvent) {
    event.preventDefault();
    if (!newSetName.trim() || setSavingId !== null) return;
    error = "";
    setSavingId = -1;
    handle.update();
    try {
      const created = await request<ProblemSet>("/api/problem-sets", {
        method: "POST",
        body: JSON.stringify({ name: newSetName }),
      });
      problemSets = [...problemSets, created];
      newSetName = "";
      notice = "問題集を作成しました。";
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題集を作成できませんでした。";
    } finally {
      setSavingId = null;
      handle.update();
    }
  }

  async function renameProblemSet(set: ProblemSet) {
    const name = window.prompt("問題集名を変更", set.name)?.trim();
    if (!name || name === set.name || setSavingId !== null) return;
    if (name.length > 100) {
      error = "問題集名は100文字以内で入力してください。";
      handle.update();
      return;
    }
    error = "";
    setSavingId = set.id;
    handle.update();
    try {
      const updated = await request<ProblemSet>(`/api/problem-sets/${set.id}`, {
        method: "PUT",
        body: JSON.stringify({ name }),
      });
      problemSets = problemSets.map((item) => item.id === updated.id ? updated : item);
      notice = "問題集名を変更しました。";
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題集名を変更できませんでした。";
    } finally {
      setSavingId = null;
      handle.update();
    }
  }

  async function deleteProblemSet(set: ProblemSet) {
    if (!window.confirm(`「${set.name}」を削除しますか？`)) return;
    error = "";
    setSavingId = set.id;
    handle.update();
    try {
      await request<void>(`/api/problem-sets/${set.id}`, { method: "DELETE" });
      problemSets = problemSets.filter((item) => item.id !== set.id);
      if (selectedSetId === set.id) {
        selectedSetId = null;
        saveSelectedSetId();
        currentIndex = 0;
      }
      notice = "問題集を削除しました。";
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "問題集を削除できませんでした。";
    } finally {
      setSavingId = null;
      handle.update();
    }
  }

  async function updateProblemSetMembership(set: ProblemSet, problemId: number, included: boolean) {
    if (setSavingId !== null) return;
    const previous = set;
    const problemIds = included
      ? [...set.problem_ids, problemId]
      : set.problem_ids.filter((id) => id !== problemId);
    const optimistic = { ...set, problem_ids: problemIds, problem_count: problemIds.length };
    problemSets = problemSets.map((item) => item.id === set.id ? optimistic : item);
    setSavingId = set.id;
    error = "";
    handle.update();
    try {
      const result = await request<{ problem_ids: number[]; problem_count: number }>(
        `/api/problem-sets/${set.id}/problems`,
        { method: "PUT", body: JSON.stringify({ problem_ids: problemIds }) },
      );
      const updated = { ...optimistic, ...result };
      problemSets = problemSets.map((item) => item.id === set.id ? updated : item);
      if (selectedSetId === set.id) {
        currentIndex = 0;
        showAnswer = false;
        saveCurrentProblem();
      }
    } catch (caught) {
      problemSets = problemSets.map((item) => item.id === set.id ? previous : item);
      error = caught instanceof Error ? caught.message : "問題集の問題を更新できませんでした。";
    } finally {
      setSavingId = null;
      handle.update();
    }
  }

  function selectProblemSet(setId: number | null) {
    stopSpeech();
    selectedSetId = setId;
    currentIndex = 0;
    showAnswer = false;
    saveSelectedSetId();
    saveCurrentProblem();
    handle.update();
  }

  function changeTab(nextTab: Tab) {
    stopSpeech();
    tab = nextTab;
    error = "";
    notice = "";
    handle.update();
  }

  function handleKeyDown(event: KeyboardEvent) {
    const target = event.target;
    const isEditingText =
      target instanceof HTMLElement &&
      (target.isContentEditable || target.matches("input, textarea, select"));
    if (
      tab !== "practice" ||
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
        if (!currentProblem()) return;
        event.preventDefault();
        advancePractice();
        break;
      case "h":
        if ((!reverseMode && !showAnswer) || !currentProblem()) return;
        event.preventDefault();
        speakAnswer();
        break;
      case "n": {
        const problem = currentProblem();
        if (!showAnswer || !problem || savingCheckId === problem.id) return;
        event.preventDefault();
        void updateChecked(problem, !problem.checked);
        break;
      }
    }
  }

  handle.queueTask(() => {
    window.addEventListener("keydown", handleKeyDown);
    handle.signal.addEventListener("abort", () => {
      window.removeEventListener("keydown", handleKeyDown);
      stopSpeech();
    }, { once: true });
    void initialize();
  });

  return () => (
    <div class="app-shell">
      <header class="topbar">
        <a
          class="brand"
          href="#"
          aria-label="Shunei ホーム"
          mix={on("click", (event) => {
            event.preventDefault();
            changeTab("practice");
          })}
        >
          <span class="brand-mark" aria-hidden="true">S</span>
          <span class="brand-lockup">
            <span class="brand-name">Shunei</span>
            <span class="brand-subtitle">瞬間英作文 Web</span>
          </span>
        </a>
        <div class="topbar-right">
          {authenticated ? (
            <>
              <a class="logout-link" href="/auth/logout" data-rmx-document>ログアウト</a>
              <div class="avatar">S</div>
            </>
          ) : (
            <a class="google-signin-button" href="/auth/login" data-rmx-document>
              <img src="/icons/google-g-logo.png" alt="" />
              <span>Googleでログイン</span>
            </a>
          )}
        </div>
      </header>

      <main>
        <nav class="tabs" aria-label="メインメニュー">
          <button
            type="button"
            class={tab === "practice" ? "tab active" : "tab"}
            mix={on("click", () => changeTab("practice"))}
          >
            <span class="tab-icon">01</span> 練習する
          </button>
          <button
            type="button"
            class={tab === "manage" ? "tab active" : "tab"}
            mix={on("click", () => {
              if (!authenticated) {
                window.location.assign("/auth/login");
                return;
              }
              changeTab("manage");
            })}
          >
            <span class="tab-icon">02</span> 問題を管理
            {authenticated && <span class="tab-count">{problems.length}</span>}
          </button>
        </nav>

        {authenticated && (error || notice) && (
          <div class={error ? "feedback error" : "feedback success"} role="status">
            <span>{error || notice}</span>
            {error && (
              <button type="button" mix={on("click", () => { error = ""; handle.update(); })} aria-label="エラーを閉じる">
                ×
              </button>
            )}
          </div>
        )}

        {!authenticated && (
          <section class="public-preview-banner">
            <div>
              <p>ログインせずに練習できます。ログインすると、自分の英作文問題を登録・編集して、チェック内容も保存できます。</p>
              {error && <div class="feedback error" role="alert">{error}</div>}
            </div>
          </section>
        )}

        {authenticated && tab === "manage" ? (
          <section class="manage-layout">
            <div class="practice-heading">
              <div>
                <p class="eyebrow">BUILD YOUR OWN LIBRARY</p>
                <h2>問題を管理</h2>
              </div>
              <div class="total-count"><strong>{problems.length}</strong><span>登録済み</span></div>
            </div>
            <section class="problem-set-manager" aria-label="問題集">
              <div class="problem-set-heading">
                <div>
                  <h3>問題集</h3>
                  <p>問題をグループにまとめて練習できます</p>
                </div>
                <form class="problem-set-create" mix={on("submit", (event) => void createProblemSet(event))}>
                  <input
                    type="text"
                    maxlength={100}
                    required
                    placeholder="新しい問題集名"
                    value={newSetName}
                    disabled={setSavingId !== null}
                    mix={on("input", (event) => {
                      newSetName = event.currentTarget.value;
                      handle.update();
                    })}
                  />
                  <button
                    type="submit"
                    class="button button-secondary"
                    disabled={setSavingId !== null || !newSetName.trim()}
                  >
                    作成
                  </button>
                </form>
              </div>
              {problemSets.length > 0 ? (
                <div class="problem-set-list">
                  {problemSets.map((set) => (
                    <article class="problem-set-card" key={set.id}>
                      <div class="problem-set-card-heading">
                        <div>
                          <h4>{set.name}</h4>
                          <p>{set.problem_count}問</p>
                        </div>
                        <div class="problem-set-actions">
                          <button
                            type="button"
                            disabled={setSavingId !== null}
                            mix={on("click", () => void renameProblemSet(set))}
                          >
                            名前変更
                          </button>
                          <button
                            type="button"
                            class="delete-action"
                            disabled={setSavingId !== null}
                            mix={on("click", () => void deleteProblemSet(set))}
                          >
                            削除
                          </button>
                        </div>
                      </div>
                      {problems.length > 0 ? (
                        <div class="problem-set-members">
                          {problems.map((problem) => (
                            <label key={problem.id}>
                              <input
                                type="checkbox"
                                checked={set.problem_ids.includes(problem.id)}
                                disabled={setSavingId !== null}
                                mix={on("change", (event) =>
                                  void updateProblemSetMembership(set, problem.id, event.currentTarget.checked),
                                )}
                              />
                              <span>{problem.japanese}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <p class="problem-set-empty">問題を登録するとこの問題集に追加できます。</p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p class="problem-set-empty">まだ問題集がありません。上の欄から作成してください。</p>
              )}
            </section>
            <div class="manage-grid">
              <form class="editor-card" mix={on("submit", (event) => void saveProblem(event))}>
                <div class="editor-title">
                  <span class="editor-icon">{editingId !== null ? "✎" : "+"}</span>
                  <div>
                    <h3>{editingId !== null ? "問題を編集" : "新しい問題"}</h3>
                    <p>日本語と英語のペアを登録</p>
                  </div>
                </div>
                <label class="field-label" for="japanese">日本語 <span>必須</span></label>
                <textarea
                  id="japanese"
                  rows={3}
                  maxLength={1000}
                  required
                  placeholder="例：私は毎朝コーヒーを飲みます。"
                  value={draft.japanese}
                  mix={on("input", (event) => {
                    draft = { ...draft, japanese: event.currentTarget.value };
                    handle.update();
                  })}
                />
                <label class="field-label" for="english">英語 <span>必須</span></label>
                <textarea
                  id="english"
                  rows={3}
                  maxLength={1000}
                  required
                  placeholder="例：I drink coffee every morning."
                  value={draft.english}
                  mix={on("input", (event) => {
                    draft = { ...draft, english: event.currentTarget.value };
                    handle.update();
                  })}
                />
                <div class="form-actions">
                  {editingId !== null && (
                    <button type="button" class="button button-quiet" mix={on("click", clearForm)}>
                      キャンセル
                    </button>
                  )}
                  <button type="submit" class="button button-primary">
                    {editingId !== null ? "変更を保存" : "問題を登録"} <span class="button-arrow">→</span>
                  </button>
                </div>
              </form>

              <div class="problem-list-card">
                <section class="ai-generator">
                  <div class="ai-generator-heading">
                    <div><h3>AIで問題を作る</h3><p>日本語に強いQwenモデルで候補を生成します。生成内容を確認してから追加できます。</p></div>
                  </div>
                  <form class="ai-generator-form" mix={on("submit", (event) => void generateProblems(event))}>
                    <label class="ai-topic-field">
                      テーマ（任意）
                      <input
                        type="text"
                        maxlength={100}
                        placeholder="例：旅行、レストランでの会話"
                        value={aiTopic}
                        disabled={aiGenerating || aiSavingIndex !== null}
                        mix={on("input", (event) => {
                          aiTopic = event.currentTarget.value;
                          handle.update();
                        })}
                      />
                    </label>
                    <fieldset class="ai-option-group">
                      <legend>難易度</legend>
                      {([
                        ["beginner", "初級"],
                        ["intermediate", "中級"],
                        ["advanced", "上級"],
                      ] as const).map(([level, label]) => (
                        <button
                          type="button"
                          key={level}
                          class={aiLevel === level ? "ai-option active" : "ai-option"}
                          aria-pressed={aiLevel === level}
                          disabled={aiGenerating || aiSavingIndex !== null}
                          mix={on("click", () => { aiLevel = level; handle.update(); })}
                        >
                          {label}
                        </button>
                      ))}
                    </fieldset>
                    <fieldset class="ai-option-group">
                      <legend>問題数</legend>
                      {([1, 3, 5] as const).map((count) => (
                        <button
                          type="button"
                          key={count}
                          class={aiCount === count ? "ai-option active" : "ai-option"}
                          aria-pressed={aiCount === count}
                          disabled={aiGenerating || aiSavingIndex !== null}
                          mix={on("click", () => { aiCount = count; handle.update(); })}
                        >
                          {count}
                        </button>
                      ))}
                    </fieldset>
                    <button
                      type="submit"
                      class="button button-primary"
                      disabled={aiGenerating || aiSavingIndex !== null}
                    >
                      {aiGenerating ? "生成中…" : "問題を生成"}
                    </button>
                  </form>
                  <p class="ai-generator-limit">1日3回まで・1回最大5問（UTC 0時にリセット）</p>
                  {aiSuggestions.length > 0 && (
                    <div class="ai-suggestions" aria-label="AIが生成した問題">
                      {aiSuggestions.map((suggestion, index) => (
                        <article class="ai-suggestion" key={`${index}-${suggestion.japanese}`}>
                          <div>
                            <p>{suggestion.japanese}</p>
                            <p>{suggestion.english}</p>
                          </div>
                          <button
                            type="button"
                            class="button button-secondary"
                            disabled={aiSaved[index] || aiSavingIndex !== null}
                            mix={on("click", () => void saveAiSuggestion(index))}
                          >
                            {aiSaved[index] ? "追加済み" : aiSavingIndex === index ? "追加中…" : "この問題を追加"}
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
                <div class="list-heading">
                  <div><h3>登録した問題</h3><p>編集または削除できます</p></div>
                  <span class="list-count">{problems.length}</span>
                </div>
                <div class="data-tools">
                  <button
                    type="button"
                    class="button button-secondary"
                    disabled={exporting || importing}
                    mix={on("click", () => void exportProblems())}
                  >
                    {exporting ? "準備中…" : "CSVをエクスポート"}
                  </button>
                  <label class="button button-secondary import-file-button">
                    {importing ? "インポート中…" : "CSVをインポート"}
                    <input
                      class="file-input"
                      type="file"
                      accept=".csv,text/csv"
                      aria-label="インポートするCSVファイル"
                      disabled={exporting || importing}
                      mix={on("change", (event) => void importProblems(event.currentTarget))}
                    />
                  </label>
                  <span>インポートすると現在の問題が置き換わります。</span>
                </div>
                {loading ? (
                  <div class="list-empty">読み込み中…</div>
                ) : problems.length > 0 ? (
                  <div class="problem-list">
                    {problems.map((problem, index) => (
                      <article
                        key={problem.id}
                        class={editingId === problem.id ? "problem-row selected" : "problem-row"}
                      >
                        <span class="row-number">{String(index + 1).padStart(2, "0")}</span>
                        <div class="row-content">
                          <p class="row-japanese">{problem.japanese}</p>
                          <p class="row-english">{problem.english}</p>
                        </div>
                        <div class="row-actions">
                          <button
                            type="button"
                            aria-label="問題を編集"
                            title="編集"
                            mix={on("click", () => startEditing(problem))}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            class="delete-action"
                            aria-label="問題を削除"
                            title="削除"
                            mix={on("click", () => void deleteProblem(problem))}
                          >
                            ×
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div class="list-empty"><span>ここに登録した問題が表示されます。</span></div>
                )}
              </div>
            </div>
          </section>
        ) : (
          <section class="practice-layout">
            <div class="practice-heading">
              <div>
                <h2>英作文の練習</h2>
              </div>
              {problems.length > 0 && (
                <div class="practice-controls">
                  {problemSets.length > 0 && (
                    <div class="set-filter" role="group" aria-label="問題集で絞り込み">
                      <span>問題集</span>
                      <button
                        type="button"
                        class={selectedSetId === null ? "set-option active" : "set-option"}
                        aria-pressed={selectedSetId === null}
                        mix={on("click", () => selectProblemSet(null))}
                      >
                        すべて
                      </button>
                      {problemSets.map((set) => (
                        <button
                          type="button"
                          key={set.id}
                          class={selectedSetId === set.id ? "set-option active" : "set-option"}
                          aria-pressed={selectedSetId === set.id}
                          mix={on("click", () => selectProblemSet(set.id))}
                        >
                          {set.name}（{set.problem_count}）
                        </button>
                      ))}
                    </div>
                  )}
                  <div class="direction-control" role="group" aria-label="出題方向">
                    <span>出題方向</span>
                    <button
                      type="button"
                      class={!reverseMode ? "direction-option active" : "direction-option"}
                      aria-pressed={!reverseMode}
                      mix={on("click", () => setReverseMode(false))}
                    >
                      日 → 英
                    </button>
                    <button
                      type="button"
                      class={reverseMode ? "direction-option active" : "direction-option"}
                      aria-pressed={reverseMode}
                      mix={on("click", () => setReverseMode(true))}
                    >
                      英 → 日
                    </button>
                  </div>
                  <label class="unchecked-filter">
                    <input
                      type="checkbox"
                      checked={uncheckedOnly}
                      mix={on("change", (event) => {
                        uncheckedOnly = event.currentTarget.checked;
                        stopSpeech();
                        currentIndex = 0;
                        showAnswer = false;
                        saveCurrentProblem();
                        handle.update();
                      })}
                    />
                    <span>未チェックのみ</span>
                  </label>
                </div>
              )}
            </div>

            {loading ? (
              <div class="empty-card"><span class="loader" />問題を読み込んでいます…</div>
            ) : currentProblem() ? (
              <article class="question-card">
                <div class="card-topline">
                  <span class="card-label"><span class="label-dot" /> TRANSLATE THIS</span>
                  <span class="question-count">
                    {String(currentIndex + 1).padStart(2, "0")} <i>/</i> {String(filteredProblems().length).padStart(2, "0")}
                  </span>
                </div>
                <div class="question-content">
                  {reverseMode ? (
                    <div class="answer-content">
                      <p class="english-sentence">{currentProblem()?.english}</p>
                      {renderSpeechButton()}
                    </div>
                  ) : (
                    <p class="japanese-sentence">{currentProblem()?.japanese}</p>
                  )}
                  <p class="prompt-hint">
                    {reverseMode ? "この英文の意味を日本語で考えてみましょう。" : "この文を英語にしてみましょう。"}
                  </p>
                </div>
                <div class={showAnswer ? "answer-panel revealed" : "answer-panel"}>
                  {showAnswer ? (
                    <>
                      <span class="answer-label">{reverseMode ? "JAPANESE ANSWER" : "SUGGESTED ANSWER"}</span>
                      <div class="answer-content">
                        <p>{reverseMode ? currentProblem()?.japanese : currentProblem()?.english}</p>
                        {!reverseMode && renderSpeechButton()}
                      </div>
                    </>
                  ) : (
                    <span class="answer-placeholder"><span />答えはまだ表示されていません</span>
                  )}
                </div>
                {showAnswer && (
                  <label class="answer-check">
                    <input
                      type="checkbox"
                      aria-keyshortcuts="N"
                      checked={currentProblem()?.checked ?? false}
                      disabled={savingCheckId === currentProblem()?.id}
                      mix={on("change", (event) => {
                        const problem = currentProblem();
                        if (problem) void updateChecked(problem, event.currentTarget.checked);
                      })}
                    />
                    <span>この問題をチェック済みにする</span>
                    <kbd>N</kbd>
                    {savingCheckId === currentProblem()?.id && <span class="saving-check">保存中…</span>}
                  </label>
                )}
                <div class="card-actions">
                  <button
                    type="button"
                    class="button button-primary"
                    aria-keyshortcuts="J"
                    mix={on("click", advancePractice)}
                  >
                    {showAnswer ? "次の問題へ" : "答えを見る"}
                    <kbd>J</kbd>
                    <span class="button-arrow">{showAnswer ? "→" : "↓"}</span>
                  </button>
                </div>
              </article>
            ) : (
              <div class="empty-card">
                <span class="empty-icon">✳</span>
                <h3>
                  {!authenticated && problems.length === 0
                    ? "プリセットを読み込めませんでした"
                    : problems.length === 0
                      ? "問題を登録して始めましょう"
                      : "未チェックの問題はありません"}
                </h3>
                <p>
                  {!authenticated && problems.length === 0
                    ? "時間をおいて再読み込みしてください。"
                    : problems.length === 0
                      ? "管理画面から自分の例文を追加できます。"
                      : "チェックを外すか、未チェックフィルターを解除してください。"}
                </p>
                {authenticated && problems.length === 0 && (
                  <button type="button" class="button button-primary" mix={on("click", () => changeTab("manage"))}>
                    問題を登録する <span class="button-arrow">→</span>
                  </button>
                )}
              </div>
            )}
            {!loading && currentProblem() && (
              <div class="practice-tip"><span class="tip-star">✳</span> まず声に出してから、答えを確認してみましょう。</div>
            )}
          </section>
        )}
      </main>
      <footer class="app-footer">
        <span>SHUNEI · 瞬間英作文 Web</span>
        <div class="footer-links">
          <a href="/terms" data-rmx-document>利用規約</a>
          <a href="/privacy" data-rmx-document>プライバシーポリシー</a>
        </div>
        <a
          href="https://github.com/chibat/shunei"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Shunei の GitHub リポジトリ（新しいタブで開く）"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              fill="currentColor"
              d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
            />
          </svg>
          <span>GitHub</span>
        </a>
      </footer>
    </div>
  );
}
