(() => {
  "use strict";

  const STORAGE_KEY = "tin12_mastery_state_v1";
  const INAPP_DISMISSED_KEY = "tin12_inapp_banner_dismissed";
  const DATA_URL = "./data/questions.json?v=3";
  const HTML_TAG_REGEX = /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[^<>]*)?\/?>/g;
  const CODE_FENCE_REGEX = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  const INAPP_UA_REGEX = /FBAN|FBAV|FB_IAB|Messenger|Zalo|Instagram|Line/i;

  const DEFAULT_STORE = {
    theme: "light",
    settings: {
      filterType: "all",
      shuffleQuestions: false,
      shuffleOptions: false,
      autoNext: false,
    },
    mastered: {},
    missed: {},
    firstTry: {},
    streak: 0,
    bestStreak: 0,
    activeSession: null,
  };

  let bank = null;
  let sectionMap = new Map();
  let questionMap = new Map();
  let store = loadStore();
  let selectedSectionIds = new Set();
  let session = null;
  let toastTimer = null;

  // ---------- DOM Cache ----------
  const dom = {
    loadingOverlay: document.getElementById("loading-overlay"),
    loadingText: document.getElementById("loading-text"),

    inappBanner: document.getElementById("inapp-banner"),
    btnCopyLink: document.getElementById("btn-copy-link"),
    btnInappDismiss: document.getElementById("btn-inapp-dismiss"),

    resumeBanner: document.getElementById("resume-banner"),
    resumeBannerTitle: document.getElementById("resume-banner-title"),
    resumeBannerMeta: document.getElementById("resume-banner-meta"),
    btnResumeSession: document.getElementById("btn-resume-session"),
    btnDiscardSession: document.getElementById("btn-discard-session"),

    quizToast: document.getElementById("quiz-toast"),

    viewLobby: document.getElementById("view-lobby"),
    viewQuiz: document.getElementById("view-quiz"),
    viewSummary: document.getElementById("view-summary"),

    themeButtons: [
      document.getElementById("theme-toggle-lobby"),
      document.getElementById("theme-toggle-quiz"),
      document.getElementById("theme-toggle-summary"),
    ],

    lobbyStreakPillText: document.getElementById("lobby-streak-pill-text"),
    lobbyMasteryPillText: document.getElementById("lobby-mastery-pill-text"),
    heroHeading: document.getElementById("hero-heading"),
    statMastered: document.getElementById("stat-mastered"),
    statMasteredBar: document.getElementById("stat-mastered-bar"),
    statAccuracy: document.getElementById("stat-accuracy"),
    statAccuracySub: document.getElementById("stat-accuracy-sub"),
    statStreakLine: document.getElementById("stat-streak-line"),
    statMissed: document.getElementById("stat-missed"),

    filterSegmented: document.getElementById("filter-segmented"),
    optShuffleQuestions: document.getElementById("opt-shuffle-questions"),
    optShuffleOptions: document.getElementById("opt-shuffle-options"),
    optAutoNext: document.getElementById("opt-auto-next"),
    btnResetProgress: document.getElementById("btn-reset-progress"),

    presetGrid: document.getElementById("preset-grid"),
    lessonGroups: document.getElementById("lesson-groups"),
    btnSelectAll: document.getElementById("btn-select-all"),
    btnClearSelect: document.getElementById("btn-clear-select"),

    selectionDock: document.getElementById("selection-dock"),
    selectionCountText: document.getElementById("selection-count-text"),
    selectionQuestionsText: document.getElementById("selection-questions-text"),
    dockClearBtn: document.getElementById("dock-clear-btn"),
    dockStartBtn: document.getElementById("dock-start-btn"),

    btnBackLobby: document.getElementById("btn-back-lobby"),
    quizSessionTitle: document.getElementById("quiz-session-title"),
    quizProgressText: document.getElementById("quiz-progress-text"),
    quizProgressBar: document.getElementById("quiz-progress-bar"),
    quizStreakBadge: document.getElementById("quiz-streak-badge"),
    quizAccBadge: document.getElementById("quiz-acc-badge"),
    quizAutoNext: document.getElementById("quiz-auto-next"),
    btnToggleNav: document.getElementById("btn-toggle-nav"),
    navMasteredCount: document.getElementById("nav-mastered-count"),
    navTotalCount: document.getElementById("nav-total-count"),
    navDrawer: document.getElementById("nav-drawer"),
    btnCloseNav: document.getElementById("btn-close-nav"),
    navGrid: document.getElementById("nav-grid"),

    questionCard: document.getElementById("question-card"),
    qNumBadge: document.getElementById("q-num-badge"),
    qSectionBadge: document.getElementById("q-section-badge"),
    qTypeBadge: document.getElementById("q-type-badge"),
    qStatusPill: document.getElementById("q-status-pill"),
    qStem: document.getElementById("q-stem"),
    mcqContainer: document.getElementById("mcq-container"),
    tfContainer: document.getElementById("tf-container"),
    feedbackBanner: document.getElementById("feedback-banner"),
    explanationBox: document.getElementById("explanation-box"),
    explanationBody: document.getElementById("explanation-body"),
    btnTfCheck: document.getElementById("btn-tf-check"),
    shortcutHint: document.getElementById("shortcut-hint"),
    btnNextQuestion: document.getElementById("btn-next-question"),

    summarySessionTitle: document.getElementById("summary-session-title"),
    summarySubtitle: document.getElementById("summary-subtitle"),
    sumMastered: document.getElementById("sum-mastered"),
    sumAccuracy: document.getElementById("sum-accuracy"),
    sumFirstTryCount: document.getElementById("sum-first-try-count"),
    sumRetries: document.getElementById("sum-retries"),
    sumBestStreak: document.getElementById("sum-best-streak"),
    btnRetryMissed: document.getElementById("btn-retry-missed"),
    btnRestartSession: document.getElementById("btn-restart-session"),
    btnSummaryLobby: document.getElementById("btn-summary-lobby"),

    modalBackdrop: document.getElementById("modal-backdrop"),
    modalCancel: document.getElementById("modal-cancel"),
    modalConfirm: document.getElementById("modal-confirm"),
  };

  // ---------- Safe Storage ----------
  function loadStore() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredCloneCompat(DEFAULT_STORE);
      const parsed = JSON.parse(raw);
      const firstTry = isPlainObj(parsed.firstTry) ? parsed.firstTry : {};
      let streak = 0;
      let bestStreak = 0;
      if (parsed.streak === undefined) {
        let passCount = 0;
        let failCount = 0;
        for (const v of Object.values(firstTry)) {
          if (v === "pass") passCount++;
          else if (v === "fail") failCount++;
        }
        if (passCount > 0 && failCount === 0) {
          streak = passCount;
          bestStreak = passCount;
        }
      } else {
        streak = Number.isFinite(parsed.streak) ? Math.max(0, Math.floor(parsed.streak)) : 0;
        bestStreak = Number.isFinite(parsed.bestStreak)
          ? Math.max(streak, Math.floor(parsed.bestStreak))
          : streak;
      }

      return {
        theme: parsed.theme === "dark" ? "dark" : "light",
        settings: {
          filterType: ["all", "mcq", "true_false"].includes(parsed.settings?.filterType)
            ? parsed.settings.filterType
            : "all",
          shuffleQuestions: Boolean(parsed.settings?.shuffleQuestions),
          shuffleOptions: Boolean(parsed.settings?.shuffleOptions),
          autoNext: Boolean(parsed.settings?.autoNext),
        },
        mastered: isPlainObj(parsed.mastered) ? parsed.mastered : {},
        missed: isPlainObj(parsed.missed) ? parsed.missed : {},
        firstTry,
        streak,
        bestStreak,
        activeSession:
          isPlainObj(parsed.activeSession) && Array.isArray(parsed.activeSession.questionIds)
            ? parsed.activeSession
            : null,
      };
    } catch {
      return structuredCloneCompat(DEFAULT_STORE);
    }
  }

  function saveStore() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage quota or private mode failures
    }
  }

  function isPlainObj(v) {
    return Boolean(v) && typeof v === "object" && !Array.isArray(v);
  }

  function structuredCloneCompat(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // ---------- Safe DOM Formatting (Zero innerHTML) ----------
  function appendInlineWithChips(parent, text) {
    const str = String(text ?? "");
    if (!str) return;
    HTML_TAG_REGEX.lastIndex = 0;
    let lastIndex = 0;
    let match;
    while ((match = HTML_TAG_REGEX.exec(str)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
      }
      const codeEl = document.createElement("code");
      codeEl.className = "code-chip";
      codeEl.textContent = match[0];
      parent.appendChild(codeEl);
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < str.length) {
      parent.appendChild(document.createTextNode(str.slice(lastIndex)));
    }
  }

  function appendProseWithBreaks(parent, text) {
    const lines = String(text ?? "").split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (idx > 0) parent.appendChild(document.createElement("br"));
      appendInlineWithChips(parent, line);
    });
  }

  function renderFormattedText(container, text) {
    container.textContent = "";
    const str = String(text ?? "");
    if (!str) return;

    if (!str.includes("```")) {
      appendProseWithBreaks(container, str);
      return;
    }

    CODE_FENCE_REGEX.lastIndex = 0;
    let lastIndex = 0;
    let match;
    while ((match = CODE_FENCE_REGEX.exec(str)) !== null) {
      if (match.index > lastIndex) {
        let before = str.slice(lastIndex, match.index);
        if (lastIndex > 0) before = before.replace(/^\r?\n/, "");
        before = before.replace(/\r?\n$/, "");
        if (before) appendProseWithBreaks(container, before);
      }

      const lang = (match[1] || "").trim();
      const codeText = (match[2] || "").replace(/\r?\n$/, "");

      const wrap = document.createElement("div");
      wrap.className = "code-block-wrap";

      if (lang) {
        const header = document.createElement("div");
        header.className = "code-block-header";
        const langBadge = document.createElement("span");
        langBadge.className = "code-block-lang";
        langBadge.textContent = lang.toUpperCase();
        header.appendChild(langBadge);
        wrap.appendChild(header);
      }

      const pre = document.createElement("pre");
      pre.className = "code-block";
      const code = document.createElement("code");
      code.textContent = codeText;
      pre.appendChild(code);
      wrap.appendChild(pre);
      container.appendChild(wrap);

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < str.length) {
      const after = str.slice(lastIndex).replace(/^\r?\n/, "");
      if (after) appendProseWithBreaks(container, after);
    }
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // ---------- Theme ----------
  function applyTheme(theme) {
    store.theme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", store.theme);
    const iconChar = store.theme === "dark" ? "☀" : "☾";
    dom.themeButtons.forEach((btn) => {
      if (!btn) return;
      const iconSpan = btn.querySelector(".theme-icon");
      if (iconSpan) iconSpan.textContent = iconChar;
    });
    saveStore();
  }

  function toggleTheme() {
    applyTheme(store.theme === "dark" ? "light" : "dark");
  }

  // ---------- View Switching ----------
  function showView(name) {
    clearAutoNextTimer();
    dom.viewLobby.classList.toggle("hidden", name !== "lobby");
    dom.viewQuiz.classList.toggle("hidden", name !== "quiz");
    dom.viewSummary.classList.toggle("hidden", name !== "summary");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function clearAutoNextTimer() {
    if (session && session.autoNextTimer) {
      window.clearTimeout(session.autoNextTimer);
      session.autoNextTimer = null;
    }
  }

  function showQuizToast(message) {
    if (!dom.quizToast) return;
    if (toastTimer) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (!message) {
      dom.quizToast.classList.add("hidden");
      dom.quizToast.textContent = "";
      return;
    }
    dom.quizToast.textContent = `✓ ${message}`;
    dom.quizToast.classList.remove("hidden");
    toastTimer = window.setTimeout(() => {
      dom.quizToast.classList.add("hidden");
      toastTimer = null;
    }, 5200);
  }

  // ---------- Active Session Persistence ----------
  function persistActiveSession() {
    if (!session || !Array.isArray(session.items) || session.items.length === 0) return;

    const optionOrders = {};
    const passedIds = [];
    const missedInSessionIds = [];
    const inProgress = {};

    for (const it of session.items) {
      const qid = it.question.id;
      if (it.displayOptions) {
        const keys = it.displayOptions.map((o) => o.origKey);
        if (keys.join("") !== "ABCD") {
          optionOrders[qid] = keys;
        }
      }
      if (it.passed) passedIds.push(qid);
      if (it.missedFirstTry) missedInSessionIds.push(qid);

      const hasPartial =
        !it.passed &&
        (it.attempts > 0 ||
          it.wrongOrigKeys.length > 0 ||
          it.tfSelected.some((v) => v !== null) ||
          it.tfLocked.some(Boolean));
      if (hasPartial) {
        inProgress[qid] = {
          wrongOrigKeys: it.wrongOrigKeys.slice(),
          tfSelected: it.tfSelected.slice(),
          tfLocked: it.tfLocked.slice(),
          tfWrongRows: it.tfWrongRows.slice(),
          tfLastWrongPick: it.tfLastWrongPick.slice(),
          attempts: it.attempts,
        };
      }
    }

    store.activeSession = {
      title: session.title,
      config: session.config,
      questionIds: session.items.map((it) => it.question.id),
      optionOrders,
      currentIndex: session.currentIndex,
      passedIds,
      missedInSessionIds,
      inProgress,
      streak: session.streak,
      bestStreak: session.bestStreak,
      totalRetries: session.totalRetries,
      updatedAt: Date.now(),
    };
    saveStore();
  }

  function clearActiveSession() {
    store.activeSession = null;
    saveStore();
  }

  function buildRestoredSession(saved) {
    if (!isPlainObj(saved) || !Array.isArray(saved.questionIds) || saved.questionIds.length === 0) {
      return null;
    }

    const passedSet = new Set(Array.isArray(saved.passedIds) ? saved.passedIds : []);
    const missedSet = new Set(Array.isArray(saved.missedInSessionIds) ? saved.missedInSessionIds : []);
    const optionOrders = isPlainObj(saved.optionOrders) ? saved.optionOrders : {};
    const inProgress = isPlainObj(saved.inProgress) ? saved.inProgress : {};

    const items = [];
    for (const qid of saved.questionIds) {
      const q = questionMap.get(qid);
      if (!q) continue;

      let displayOptions = null;
      if (q.type === "mcq") {
        const orderKeys = Array.isArray(optionOrders[qid]) ? optionOrders[qid] : null;
        let ordered = q.options.slice();
        if (orderKeys && orderKeys.length === q.options.length) {
          const byKey = new Map(q.options.map((o) => [o.key, o]));
          const mapped = orderKeys.map((k) => byKey.get(k)).filter(Boolean);
          if (mapped.length === q.options.length) ordered = mapped;
        }
        displayOptions = ordered.map((opt, idx) => ({
          displayKey: "ABCD"[idx],
          origKey: opt.key,
          text: opt.text,
          isCorrect: opt.key === q.answer,
        }));
      }

      const passed = passedSet.has(qid);
      const missedFirstTry = missedSet.has(qid);
      const partial = !passed && isPlainObj(inProgress[qid]) ? inProgress[qid] : null;

      const safeBoolOrNull4 = (arr) =>
        Array.isArray(arr) && arr.length === 4
          ? arr.map((v) => (v === true ? true : v === false ? false : null))
          : [null, null, null, null];
      const safeBool4 = (arr) =>
        Array.isArray(arr) && arr.length === 4 ? arr.map(Boolean) : [false, false, false, false];

      let tfSelected = partial ? safeBoolOrNull4(partial.tfSelected) : [null, null, null, null];
      let tfLocked = partial ? safeBool4(partial.tfLocked) : [false, false, false, false];
      if (passed && q.type === "true_false") {
        tfSelected = q.sub_items.map((sub) => sub.isTrue);
        tfLocked = [true, true, true, true];
      }

      items.push({
        question: q,
        displayOptions,
        wrongOrigKeys: partial && Array.isArray(partial.wrongOrigKeys) ? partial.wrongOrigKeys.slice() : [],
        tfSelected,
        tfLocked,
        tfWrongRows: partial ? safeBool4(partial.tfWrongRows) : [false, false, false, false],
        tfLastWrongPick: partial ? safeBoolOrNull4(partial.tfLastWrongPick) : [null, null, null, null],
        attempts: partial && Number.isFinite(partial.attempts) ? Math.max(0, partial.attempts) : 0,
        missedFirstTry,
        passed,
        visited: passed || Boolean(partial),
      });
    }

    if (items.length === 0) return null;
    const passedCount = items.reduce((acc, it) => acc + (it.passed ? 1 : 0), 0);
    if (passedCount >= items.length) return null;

    let currentIndex = Number.isInteger(saved.currentIndex) ? saved.currentIndex : 0;
    if (currentIndex < 0 || currentIndex >= items.length) {
      const firstUnpassed = items.findIndex((it) => !it.passed);
      currentIndex = firstUnpassed >= 0 ? firstUnpassed : 0;
    }

    return {
      title: String(saved.title || "Bài đang làm"),
      config: isPlainObj(saved.config) ? saved.config : { title: String(saved.title || "Bài đang làm"), mode: "explicit", questionIds: items.map((it) => it.question.id) },
      items,
      currentIndex,
      streak: store.streak,
      bestStreak: Math.max(
        store.bestStreak,
        Number.isFinite(saved.bestStreak) ? Math.max(0, saved.bestStreak) : 0
      ),
      totalRetries: Number.isFinite(saved.totalRetries) ? Math.max(0, saved.totalRetries) : 0,
      autoNextTimer: null,
    };
  }

  function resumeFromSavedSession(toastPrefix) {
    const restored = buildRestoredSession(store.activeSession);
    if (!restored) {
      clearActiveSession();
      renderLobby();
      return false;
    }
    session = restored;
    dom.navDrawer.classList.add("hidden");
    dom.btnToggleNav.setAttribute("aria-expanded", "false");
    dom.quizAutoNext.checked = store.settings.autoNext;

    showView("quiz");
    renderCurrentQuestion({ animate: false });
    persistActiveSession();
    showQuizToast(`${toastPrefix} — tiếp tục từ Câu ${session.currentIndex + 1}/${session.items.length}`);
    return true;
  }

  // ---------- In-App Browser Warning ----------
  function initInAppBanner() {
    if (!dom.inappBanner) return;
    const ua = navigator.userAgent || "";
    if (!INAPP_UA_REGEX.test(ua)) return;

    try {
      if (window.sessionStorage.getItem(INAPP_DISMISSED_KEY) === "1") return;
    } catch {
      // ignore
    }
    dom.inappBanner.classList.remove("hidden");
  }

  async function copyCurrentUrl() {
    const url = window.location.href;
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (dom.btnCopyLink) {
      dom.btnCopyLink.textContent = copied ? "✓ Đã sao chép!" : "Đã chọn link";
      dom.btnCopyLink.classList.toggle("copied", copied);
      window.setTimeout(() => {
        dom.btnCopyLink.textContent = "Sao chép link";
        dom.btnCopyLink.classList.remove("copied");
      }, 2200);
    }
  }

  // ---------- Data Filtering Helpers ----------
  function getQuestionsForScope(sectionIds, filterType) {
    const idSet = new Set(sectionIds);
    return bank.questions.filter((q) => {
      if (!idSet.has(q.sectionId)) return false;
      if (filterType === "mcq" && q.type !== "mcq") return false;
      if (filterType === "true_false" && q.type !== "true_false") return false;
      return true;
    });
  }

  function getMissedQuestionList(filterType) {
    const list = [];
    for (const q of bank.questions) {
      if (!store.missed[q.id]) continue;
      if (filterType === "mcq" && q.type !== "mcq") continue;
      if (filterType === "true_false" && q.type !== "true_false") continue;
      list.push(q);
    }
    return list;
  }

  // ---------- Lobby Rendering ----------
  function syncSettingsUI() {
    dom.filterSegmented.querySelectorAll(".seg-btn").forEach((btn) => {
      const active = btn.dataset.filter === store.settings.filterType;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    dom.optShuffleQuestions.checked = store.settings.shuffleQuestions;
    dom.optShuffleOptions.checked = store.settings.shuffleOptions;
    dom.optAutoNext.checked = store.settings.autoNext;
    dom.quizAutoNext.checked = store.settings.autoNext;
  }

  function renderLobby() {
    syncSettingsUI();
    renderResumeBanner();
    renderLobbyStats();
    renderPresets();
    renderLessonGroups();
    updateSelectionDock();
  }

  function renderResumeBanner() {
    if (!dom.resumeBanner) return;
    const saved = store.activeSession;
    const preview = saved ? buildRestoredSession(saved) : null;
    if (!preview) {
      if (saved) clearActiveSession();
      dom.resumeBanner.classList.add("hidden");
      return;
    }
    const total = preview.items.length;
    const passedCount = preview.items.reduce((acc, it) => acc + (it.passed ? 1 : 0), 0);
    dom.resumeBannerTitle.textContent = `Tiếp tục bài đang làm: ${preview.title}`;
    dom.resumeBannerMeta.textContent = `${passedCount}/${total} câu đã qua · Đang ở Câu ${preview.currentIndex + 1}/${total}`;
    dom.resumeBanner.classList.remove("hidden");
  }

  function renderLobbyStats() {
    const total = bank.stats.total;
    let masteredCount = 0;
    let firstTryPass = 0;
    let firstTryTotal = 0;
    let missedCount = 0;

    for (const q of bank.questions) {
      if (store.mastered[q.id]) masteredCount++;
      if (store.missed[q.id]) missedCount++;
      const ft = store.firstTry[q.id];
      if (ft === "pass") {
        firstTryPass++;
        firstTryTotal++;
      } else if (ft === "fail") {
        firstTryTotal++;
      }
    }

    const pctMastered = total ? Math.round((masteredCount / total) * 100) : 0;
    if (dom.lobbyStreakPillText) {
      dom.lobbyStreakPillText.textContent = `🔥 ${store.streak}`;
    }
    dom.lobbyMasteryPillText.textContent = `${masteredCount} / ${total} đã qua`;
    dom.statMastered.textContent = `${masteredCount} / ${total}`;
    dom.statMasteredBar.style.width = `${pctMastered}%`;

    if (firstTryTotal > 0) {
      const pctAcc = Math.round((firstTryPass / firstTryTotal) * 100);
      dom.statAccuracy.textContent = `${pctAcc}%`;
      dom.statAccuracySub.textContent = `${firstTryPass}/${firstTryTotal} câu đúng ngay lần 1`;
    } else {
      dom.statAccuracy.textContent = "—";
      dom.statAccuracySub.textContent = "Chưa có lượt làm";
    }

    if (dom.statStreakLine) {
      if (store.streak > 0 || store.bestStreak > 0) {
        dom.statStreakLine.classList.remove("hidden");
        dom.statStreakLine.textContent =
          store.bestStreak > store.streak
            ? `🔥 Chuỗi: ${store.streak} · Kỷ lục: ${store.bestStreak}`
            : `🔥 Chuỗi hiện tại: ${store.streak}`;
      } else {
        dom.statStreakLine.classList.add("hidden");
        dom.statStreakLine.textContent = "";
      }
    }

    dom.statMissed.textContent = String(missedCount);
  }

  function renderPresets() {
    dom.presetGrid.textContent = "";

    for (const preset of bank.presets) {
      const effectiveFilter = preset.filterType === "true_false" ? "true_false" : store.settings.filterType;
      const qs = getQuestionsForScope(preset.sectionIds, effectiveFilter);
      const masteredInPreset = qs.filter((q) => store.mastered[q.id]).length;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "preset-card";
      card.dataset.presetId = preset.id;
      card.disabled = qs.length === 0;

      const top = document.createElement("div");
      top.className = "preset-top";

      const badge = document.createElement("span");
      badge.className = "preset-badge";
      badge.textContent = preset.shortTitle;

      const count = document.createElement("span");
      count.className = "preset-count";
      count.textContent = `${qs.length} câu`;

      top.append(badge, count);

      const title = document.createElement("h4");
      title.className = "preset-title";
      title.textContent = preset.title;

      const desc = document.createElement("p");
      desc.className = "preset-desc";
      desc.textContent = preset.description;

      const footer = document.createElement("div");
      footer.className = "preset-footer";

      const prog = document.createElement("span");
      prog.textContent = `Đã qua: ${masteredInPreset}/${qs.length}`;

      const cta = document.createElement("span");
      cta.className = "preset-cta";
      const remainingPreset = qs.length - masteredInPreset;
      if (qs.length === 0) {
        cta.textContent = "Trống";
      } else if (masteredInPreset > 0 && remainingPreset > 0) {
        cta.textContent = `Tiếp tục (còn ${remainingPreset} câu) →`;
      } else if (masteredInPreset === qs.length) {
        cta.textContent = "Làm lại ↺";
      } else {
        cta.textContent = "Luyện ngay →";
      }

      footer.append(prog, cta);
      card.append(top, title, desc, footer);

      card.addEventListener("click", () => {
        startSession({
          title: preset.title,
          mode: "preset",
          presetId: preset.id,
          sectionIds: preset.sectionIds,
          filterType: effectiveFilter,
        });
      });

      dom.presetGrid.appendChild(card);
    }

    // 5th Dynamic Preset: Review Missed Questions
    const missedQs = getMissedQuestionList(store.settings.filterType);
    const allMissedCount = getMissedQuestionList("all").length;
    const missedCard = document.createElement("button");
    missedCard.type = "button";
    missedCard.className = "preset-card preset-card-missed";
    missedCard.dataset.presetId = "missed";
    missedCard.disabled = missedQs.length === 0;

    const top = document.createElement("div");
    top.className = "preset-top";

    const badge = document.createElement("span");
    badge.className = "preset-badge";
    badge.textContent = "Ôn câu sai";

    const count = document.createElement("span");
    count.className = "preset-count";
    count.textContent = `${missedQs.length} câu`;

    top.append(badge, count);

    const title = document.createElement("h4");
    title.className = "preset-title";
    title.textContent = "Ôn lại câu từng làm sai";

    const desc = document.createElement("p");
    desc.className = "preset-desc";
    if (allMissedCount === 0) {
      desc.textContent = "Chưa có câu sai nào — quá đỉnh! Các câu sai ở lần đầu sẽ tự động gom vào đây.";
    } else if (missedQs.length === 0) {
      desc.textContent = `Bạn có ${allMissedCount} câu từng sai nhưng không thuộc bộ lọc hiện tại.`;
    } else {
      desc.textContent = "Tập trung xử lý các câu từng sai lần đầu. Làm đúng ngay lần 1 sẽ xóa khỏi danh sách này.";
    }

    const footer = document.createElement("div");
    footer.className = "preset-footer";

    const prog = document.createElement("span");
    prog.textContent = allMissedCount > 0 ? `Tổng câu sai: ${allMissedCount}` : "Sạch bóng câu sai";

    const cta = document.createElement("span");
    cta.className = "preset-cta";
    cta.textContent = missedQs.length > 0 ? "Ôn ngay →" : "Trống";

    footer.append(prog, cta);
    missedCard.append(top, title, desc, footer);

    missedCard.addEventListener("click", () => {
      startSession({
        title: "Ôn lại câu từng làm sai",
        mode: "missed",
        filterType: store.settings.filterType,
      });
    });

    dom.presetGrid.appendChild(missedCard);
  }

  function renderLessonGroups() {
    dom.lessonGroups.textContent = "";

    for (const group of bank.groups) {
      const groupSections = bank.sections.filter((s) => s.group === group.id);
      if (groupSections.length === 0) continue;

      const block = document.createElement("div");
      block.className = "group-block";

      const heading = document.createElement("div");
      heading.className = "group-heading";

      const pill = document.createElement("span");
      pill.className = "group-pill";
      pill.textContent = group.badge;

      const h4 = document.createElement("h4");
      h4.className = "group-title";
      h4.textContent = group.title;

      heading.append(pill, h4);
      block.appendChild(heading);

      const grid = document.createElement("div");
      grid.className = "lesson-grid";

      for (const sec of groupSections) {
        const secQs = bank.questions.filter((q) => q.sectionId === sec.id);
        const filteredQs = getQuestionsForScope([sec.id], store.settings.filterType);
        const masteredCnt = secQs.filter((q) => store.mastered[q.id]).length;
        const pct = secQs.length ? Math.round((masteredCnt / secQs.length) * 100) : 0;

        let ftPass = 0;
        let ftTotal = 0;
        for (const q of secQs) {
          if (store.firstTry[q.id] === "pass") {
            ftPass++;
            ftTotal++;
          } else if (store.firstTry[q.id] === "fail") {
            ftTotal++;
          }
        }

        const card = document.createElement("div");
        card.className = "lesson-card";
        if (selectedSectionIds.has(sec.id)) card.classList.add("selected");
        card.dataset.sectionId = sec.id;

        const top = document.createElement("div");
        top.className = "lesson-card-top";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "lesson-check";
        checkbox.checked = selectedSectionIds.has(sec.id);
        checkbox.setAttribute("aria-label", `Chọn ${sec.title}`);
        checkbox.addEventListener("change", () => {
          if (checkbox.checked) selectedSectionIds.add(sec.id);
          else selectedSectionIds.delete(sec.id);
          card.classList.toggle("selected", checkbox.checked);
          updateSelectionDock();
        });

        const info = document.createElement("div");
        info.className = "lesson-info";

        const titleEl = document.createElement("h5");
        titleEl.className = "lesson-title";
        titleEl.textContent = sec.title;

        const meta = document.createElement("div");
        meta.className = "lesson-meta";

        const chipMcq = document.createElement("span");
        chipMcq.className = "meta-chip";
        chipMcq.textContent = `${sec.mcqCount} Trắc nghiệm`;
        meta.appendChild(chipMcq);

        if (sec.tfCount > 0) {
          const chipTf = document.createElement("span");
          chipTf.className = "meta-chip";
          chipTf.textContent = `${sec.tfCount} Đúng/Sai`;
          meta.appendChild(chipTf);
        }

        info.append(titleEl, meta);
        top.append(checkbox, info);

        const progRow = document.createElement("div");
        progRow.className = "lesson-progress-row";

        const progText = document.createElement("span");
        progText.textContent = `${masteredCnt}/${sec.totalCount} đã qua (${pct}%)`;
        progRow.appendChild(progText);

        if (ftTotal > 0) {
          const accEl = document.createElement("span");
          accEl.className = "lesson-acc";
          accEl.textContent = `Lần đầu: ${Math.round((ftPass / ftTotal) * 100)}%`;
          progRow.appendChild(accEl);
        }

        const bar = document.createElement("div");
        bar.className = "mini-bar";
        const barFill = document.createElement("div");
        barFill.className = "mini-bar-fill";
        barFill.style.width = `${pct}%`;
        bar.appendChild(barFill);

        const footer = document.createElement("div");
        footer.className = "lesson-card-footer";

        const filteredMastered = filteredQs.filter((q) => store.mastered[q.id]).length;
        const filteredRemaining = filteredQs.length - filteredMastered;

        if (filteredQs.length > 0 && filteredMastered > 0 && filteredRemaining > 0) {
          const redoBtn = document.createElement("button");
          redoBtn.type = "button";
          redoBtn.className = "btn-lesson-redo";
          redoBtn.textContent = "↺ Làm lại";
          redoBtn.title = "Làm lại từ Câu 1";
          redoBtn.addEventListener("click", () => {
            startSession({
              title: sec.title,
              mode: "custom",
              sectionIds: [sec.id],
              filterType: store.settings.filterType,
              redoFromStart: true,
            });
          });
          footer.appendChild(redoBtn);
        }

        const startBtn = document.createElement("button");
        startBtn.type = "button";
        startBtn.className = "btn-lesson-start";
        startBtn.disabled = filteredQs.length === 0;
        if (filteredQs.length === 0) {
          startBtn.textContent = "Không có câu theo bộ lọc";
        } else if (filteredMastered > 0 && filteredRemaining > 0) {
          startBtn.textContent = `Tiếp tục (còn ${filteredRemaining} câu) →`;
        } else if (filteredRemaining === 0) {
          startBtn.textContent = `↺ Làm lại (${filteredQs.length})`;
        } else {
          startBtn.textContent = `Luyện ngay (${filteredQs.length}) →`;
        }
        startBtn.addEventListener("click", () => {
          startSession({
            title: sec.title,
            mode: "custom",
            sectionIds: [sec.id],
            filterType: store.settings.filterType,
            redoFromStart: filteredRemaining === 0,
          });
        });

        footer.appendChild(startBtn);
        card.append(top, progRow, bar, footer);
        grid.appendChild(card);
      }

      block.appendChild(grid);
      dom.lessonGroups.appendChild(block);
    }
  }

  function updateSelectionDock() {
    const count = selectedSectionIds.size;
    if (count === 0) {
      dom.selectionDock.classList.add("hidden");
      return;
    }
    const qs = getQuestionsForScope([...selectedSectionIds], store.settings.filterType);
    dom.selectionDock.classList.remove("hidden");
    dom.selectionCountText.textContent = `Đã chọn ${count} chuyên đề`;
    dom.selectionQuestionsText.textContent = `${qs.length} câu hỏi phù hợp bộ lọc hiện tại`;
    dom.dockStartBtn.disabled = qs.length === 0;
  }

  // ---------- Quiz Session Lifecycle ----------
  function buildSessionItems(questions, { preserveMastered = false } = {}) {
    const list = store.settings.shuffleQuestions ? shuffleArray(questions) : questions.slice();
    return list.map((q) => {
      let displayOptions = null;
      if (q.type === "mcq") {
        const ordered = store.settings.shuffleOptions ? shuffleArray(q.options) : q.options.slice();
        displayOptions = ordered.map((opt, idx) => ({
          displayKey: "ABCD"[idx],
          origKey: opt.key,
          text: opt.text,
          isCorrect: opt.key === q.answer,
        }));
      }
      const alreadyMastered = preserveMastered && Boolean(store.mastered[q.id]);
      const tfSelected =
        alreadyMastered && q.type === "true_false"
          ? q.sub_items.map((sub) => sub.isTrue)
          : [null, null, null, null];
      const tfLocked =
        alreadyMastered && q.type === "true_false"
          ? [true, true, true, true]
          : [false, false, false, false];
      return {
        question: q,
        displayOptions,
        wrongOrigKeys: [],
        tfSelected,
        tfLocked,
        tfWrongRows: [false, false, false, false],
        tfLastWrongPick: [null, null, null, null],
        attempts: 0,
        missedFirstTry: false,
        passed: alreadyMastered,
        visited: alreadyMastered,
      };
    });
  }

  function startSession(config) {
    let qs = [];
    if (config.mode === "explicit") {
      qs = config.questionIds.map((id) => questionMap.get(id)).filter(Boolean);
    } else if (config.mode === "missed") {
      qs = getMissedQuestionList(config.filterType || "all");
    } else {
      qs = getQuestionsForScope(config.sectionIds || [], config.filterType || "all");
    }

    if (qs.length === 0) return;

    const canSmartResume =
      !config.redoFromStart && config.mode !== "missed" && config.mode !== "explicit";
    const masteredCount = canSmartResume ? qs.filter((q) => store.mastered[q.id]).length : 0;
    const preserveMastered = canSmartResume && masteredCount > 0 && masteredCount < qs.length;

    const items = buildSessionItems(qs, { preserveMastered });
    const startIndex = preserveMastered
      ? Math.max(0, items.findIndex((it) => !it.passed))
      : 0;

    session = {
      title: config.title,
      config,
      items,
      currentIndex: startIndex,
      streak: store.streak,
      bestStreak: store.bestStreak,
      totalRetries: 0,
      autoNextTimer: null,
    };

    dom.navDrawer.classList.add("hidden");
    dom.btnToggleNav.setAttribute("aria-expanded", "false");
    dom.quizAutoNext.checked = store.settings.autoNext;

    showView("quiz");
    renderCurrentQuestion({ animate: false });
    persistActiveSession();

    if (preserveMastered) {
      showQuizToast(
        `Tiếp tục từ Câu ${startIndex + 1}/${items.length} (đã giữ ${masteredCount} câu đã qua)`
      );
    } else {
      showQuizToast("");
    }
  }

  function getMasteredInSessionCount() {
    if (!session) return 0;
    return session.items.reduce((acc, it) => acc + (it.passed ? 1 : 0), 0);
  }

  function getSessionAccuracyStats() {
    if (!session) return { pass: 0, decided: 0 };
    let pass = 0;
    let decided = 0;
    for (const it of session.items) {
      if (it.passed || it.missedFirstTry) {
        decided++;
        if (!it.missedFirstTry && it.passed) pass++;
      }
    }
    return { pass, decided };
  }

  function updateQuizTopbar() {
    if (!session) return;
    const total = session.items.length;
    const mastered = getMasteredInSessionCount();
    const pct = total ? Math.round((mastered / total) * 100) : 0;

    dom.quizSessionTitle.textContent = session.title;
    dom.quizProgressText.textContent = `Câu ${session.currentIndex + 1} / ${total} · Đã qua ${mastered}/${total}`;
    dom.quizProgressBar.style.width = `${pct}%`;

    dom.quizStreakBadge.textContent = `🔥 ${session.streak}`;
    const { pass, decided } = getSessionAccuracyStats();
    dom.quizAccBadge.textContent = decided > 0 ? `🎯 ${Math.round((pass / decided) * 100)}%` : "🎯 —";

    dom.navMasteredCount.textContent = String(mastered);
    dom.navTotalCount.textContent = String(total);
  }

  function renderNavGrid() {
    if (!session) return;
    dom.navGrid.textContent = "";
    session.items.forEach((it, idx) => {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "nav-cell";
      cell.textContent = String(idx + 1);
      cell.setAttribute("aria-label", `Đi tới câu ${idx + 1}`);
      if (it.passed) cell.classList.add("mastered");
      if (idx === session.currentIndex) cell.classList.add("current");
      if (it.missedFirstTry) cell.classList.add("had-miss");
      cell.addEventListener("click", () => {
        clearAutoNextTimer();
        session.currentIndex = idx;
        persistActiveSession();
        renderCurrentQuestion({ animate: false });
      });
      dom.navGrid.appendChild(cell);
    });
  }

  function renderCurrentQuestion({ animate = false, shakeKey = null, shakeRows = [] } = {}) {
    if (!session) return;
    const item = session.items[session.currentIndex];
    const q = item.question;
    item.visited = true;

    updateQuizTopbar();
    if (!dom.navDrawer.classList.contains("hidden")) {
      renderNavGrid();
    }

    const sec = sectionMap.get(q.sectionId);
    dom.qNumBadge.textContent = `Câu ${session.currentIndex + 1} (Gốc #${q.number})`;
    dom.qSectionBadge.textContent = sec ? sec.shortTitle : q.sectionId;
    dom.qTypeBadge.textContent = q.type === "mcq" ? "Trắc nghiệm 4 lựa chọn" : "Đúng / Sai (4 mệnh đề)";

    if (item.passed) {
      dom.qStatusPill.className = "q-status-pill passed";
      dom.qStatusPill.textContent = item.missedFirstTry ? "Đã qua (sau sửa sai) ✓" : "Đúng ngay lần đầu ✓";
    } else if (item.missedFirstTry) {
      dom.qStatusPill.className = "q-status-pill missed";
      dom.qStatusPill.textContent = `Đang sửa lại (sai ${item.attempts} lần)`;
    } else {
      dom.qStatusPill.className = "q-status-pill hidden";
      dom.qStatusPill.textContent = "";
    }

    renderFormattedText(dom.qStem, q.stem);

    if (q.type === "mcq") {
      dom.mcqContainer.classList.remove("hidden");
      dom.tfContainer.classList.add("hidden");
      dom.btnTfCheck.classList.add("hidden");
      dom.shortcutHint.textContent = "Phím tắt: A–D hoặc 1–4 chọn đáp án · Enter qua câu";
      renderMcqOptions(item, shakeKey, animate);
    } else {
      dom.mcqContainer.classList.add("hidden");
      dom.tfContainer.classList.remove("hidden");
      dom.btnTfCheck.classList.remove("hidden");
      dom.shortcutHint.textContent = "Chọn đủ 4 mệnh đề rồi nhấn Kiểm tra (hoặc Enter)";
      renderTfStatements(item, shakeRows, animate);
    }

    // Feedback & Explanation
    if (item.passed) {
      dom.feedbackBanner.className = "feedback-banner success";
      if (q.type === "mcq") {
        dom.feedbackBanner.textContent =
          item.attempts === 0
            ? "✓ Chính xác! Bạn trả lời đúng ngay lần đầu."
            : `✓ Chính xác! Bạn đã vượt qua sau ${item.attempts + 1} lần thử.`;
      } else {
        dom.feedbackBanner.textContent =
          item.attempts === 0
            ? "✓ Xuất sắc! Đúng cả 4/4 mệnh đề ngay lần đầu."
            : `✓ Đúng đủ 4/4 mệnh đề! Bạn đã vượt qua sau ${item.attempts + 1} lần kiểm tra.`;
      }

      if (q.explanation) {
        dom.explanationBox.classList.remove("hidden");
        renderFormattedText(dom.explanationBody, q.explanation);
      } else {
        dom.explanationBox.classList.add("hidden");
        dom.explanationBody.textContent = "";
      }
    } else if (item.attempts > 0) {
      dom.feedbackBanner.className = "feedback-banner error";
      if (q.type === "mcq") {
        dom.feedbackBanner.textContent =
          item.attempts === 1
            ? "✕ Chưa đúng — chọn lại đến khi đúng mới qua!"
            : `✕ Chưa đúng (lần thử ${item.attempts}) — chọn lại đến khi đúng mới qua!`;
      } else {
        const lockedCount = item.tfLocked.filter(Boolean).length;
        dom.feedbackBanner.textContent = `✕ Đúng ${lockedCount}/4 ý — sửa lại ý sai cho đến khi đúng đủ 4/4 mới được qua!`;
      }
      dom.explanationBox.classList.add("hidden");
      dom.explanationBody.textContent = "";
    } else {
      dom.feedbackBanner.className = "feedback-banner hidden";
      dom.feedbackBanner.textContent = "";
      dom.explanationBox.classList.add("hidden");
      dom.explanationBody.textContent = "";
    }

    // Next Button State (STRICT Mastery Gate)
    const allPassed = getMasteredInSessionCount() === session.items.length;
    dom.btnNextQuestion.disabled = !item.passed;
    dom.btnNextQuestion.textContent = allPassed ? "Xem kết quả →" : "Câu tiếp theo →";
  }

  function renderMcqOptions(item, shakeKey, animatePass) {
    dom.mcqContainer.textContent = "";
    item.displayOptions.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mcq-option";
      btn.dataset.origKey = opt.origKey;
      btn.dataset.displayKey = opt.displayKey;

      const isWrongClicked = item.wrongOrigKeys.includes(opt.origKey);
      if (isWrongClicked) {
        btn.classList.add("wrong");
        btn.disabled = true;
      }
      if (item.passed) {
        btn.disabled = true;
        if (opt.isCorrect) {
          btn.classList.add("correct");
          if (animatePass) btn.classList.add("pop");
        } else if (!isWrongClicked) {
          btn.classList.add("muted-other");
        }
      }
      if (shakeKey && opt.origKey === shakeKey) {
        btn.classList.add("shake");
      }

      const keyBadge = document.createElement("span");
      keyBadge.className = "opt-key";
      keyBadge.textContent = opt.displayKey;

      const body = document.createElement("span");
      body.className = "opt-body";
      renderFormattedText(body, opt.text);

      const mark = document.createElement("span");
      mark.className = "opt-mark";
      mark.setAttribute("aria-hidden", "true");
      if (item.passed && opt.isCorrect) {
        mark.textContent = "✓";
      } else if (isWrongClicked) {
        mark.textContent = "✕";
      }

      btn.append(keyBadge, body, mark);

      btn.addEventListener("click", () => handleMcqChoice(opt));
      dom.mcqContainer.appendChild(btn);
    });
  }

  function handleMcqChoice(opt) {
    if (!session) return;
    const item = session.items[session.currentIndex];
    const q = item.question;
    if (item.passed || item.wrongOrigKeys.includes(opt.origKey)) return;

    if (!opt.isCorrect) {
      if (item.attempts === 0) {
        item.missedFirstTry = true;
        store.missed[q.id] = true;
        store.firstTry[q.id] = "fail";
        session.streak = 0;
        store.streak = 0;
      }
      item.attempts += 1;
      session.totalRetries += 1;
      item.wrongOrigKeys.push(opt.origKey);
      persistActiveSession();
      renderCurrentQuestion({ animate: false, shakeKey: opt.origKey });
      return;
    }

    // Correct!
    item.passed = true;
    store.mastered[q.id] = true;
    if (!item.missedFirstTry) {
      session.streak += 1;
      store.streak = session.streak;
      if (store.streak > store.bestStreak) store.bestStreak = store.streak;
      if (session.streak > session.bestStreak) session.bestStreak = session.streak;
      delete store.missed[q.id];
      store.firstTry[q.id] = "pass";
    }
    persistActiveSession();
    renderCurrentQuestion({ animate: true });
    scheduleAutoNextIfEnabled(q);
  }

  function renderTfStatements(item, shakeRows, animatePass) {
    dom.tfContainer.textContent = "";
    const q = item.question;

    q.sub_items.forEach((sub, idx) => {
      const row = document.createElement("div");
      row.className = "tf-row";
      row.dataset.rowIndex = String(idx);

      const isLocked = item.tfLocked[idx];
      const isWrong = item.tfWrongRows[idx];
      const selectedVal = item.tfSelected[idx];
      const lastWrongVal = item.tfLastWrongPick[idx];

      if (isLocked) {
        row.classList.add("row-correct");
        if (animatePass) row.classList.add("pop");
      } else if (isWrong) {
        row.classList.add("row-wrong");
        if (shakeRows.includes(idx)) row.classList.add("shake");
      }

      const textWrap = document.createElement("div");
      textWrap.className = "tf-text-wrap";

      const labelEl = document.createElement("span");
      labelEl.className = "tf-label";
      labelEl.textContent = sub.label;

      const textEl = document.createElement("div");
      textEl.className = "tf-text";
      renderFormattedText(textEl, sub.text);

      if (isLocked) {
        const badge = document.createElement("span");
        badge.className = "tf-row-status";
        badge.textContent = "✓ Chính xác";
        textEl.appendChild(badge);
      } else if (isWrong) {
        const badge = document.createElement("span");
        badge.className = "tf-row-status";
        badge.textContent = "✕ Chọn lại";
        textEl.appendChild(badge);
      }

      textWrap.append(labelEl, textEl);

      const controls = document.createElement("div");
      controls.className = "tf-controls";

      [
        { label: "Đúng", value: true },
        { label: "Sai", value: false },
      ].forEach(({ label, value }) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tf-btn";
        btn.textContent = label;
        btn.dataset.choice = value ? "true" : "false";
        btn.disabled = isLocked || item.passed;

        if (selectedVal === value) {
          btn.classList.add("selected");
          btn.setAttribute("aria-pressed", "true");
        } else {
          btn.setAttribute("aria-pressed", "false");
          if (isWrong && lastWrongVal === value) {
            btn.classList.add("was-wrong");
          }
        }

        btn.addEventListener("click", () => {
          if (item.passed || item.tfLocked[idx]) return;
          item.tfSelected[idx] = value;
          item.tfWrongRows[idx] = false;
          item.tfLastWrongPick[idx] = null;
          persistActiveSession();
          renderTfStatements(item, [], false);
        });

        controls.appendChild(btn);
      });

      row.append(textWrap, controls);
      dom.tfContainer.appendChild(row);
    });

    updateTfCheckButton(item);
  }

  function updateTfCheckButton(item) {
    if (item.passed) {
      dom.btnTfCheck.classList.add("hidden");
      return;
    }
    dom.btnTfCheck.classList.remove("hidden");
    const chosenCount = item.tfSelected.filter((v) => v !== null).length;
    dom.btnTfCheck.disabled = chosenCount < 4;
    dom.btnTfCheck.textContent = chosenCount === 4 ? "Kiểm tra" : `Kiểm tra (${chosenCount}/4)`;
  }

  function handleTfCheck() {
    if (!session) return;
    const item = session.items[session.currentIndex];
    const q = item.question;
    if (item.passed || q.type !== "true_false") return;
    if (item.tfSelected.some((v) => v === null)) return;

    let correctCount = 0;
    const wrongRowIndices = [];

    q.sub_items.forEach((sub, idx) => {
      if (item.tfSelected[idx] === sub.isTrue) {
        item.tfLocked[idx] = true;
        item.tfWrongRows[idx] = false;
        item.tfLastWrongPick[idx] = null;
        correctCount++;
      } else {
        item.tfWrongRows[idx] = true;
        item.tfLastWrongPick[idx] = item.tfSelected[idx];
        item.tfSelected[idx] = null; // Must actively pick again
        wrongRowIndices.push(idx);
      }
    });

    if (correctCount === 4) {
      item.passed = true;
      store.mastered[q.id] = true;
      if (!item.missedFirstTry) {
        session.streak += 1;
        store.streak = session.streak;
        if (store.streak > store.bestStreak) store.bestStreak = store.streak;
        if (session.streak > session.bestStreak) session.bestStreak = session.streak;
        delete store.missed[q.id];
        store.firstTry[q.id] = "pass";
      }
      persistActiveSession();
      renderCurrentQuestion({ animate: true });
      scheduleAutoNextIfEnabled(q);
      return;
    }

    // Partial or all wrong -> retry loop
    if (item.attempts === 0) {
      item.missedFirstTry = true;
      store.missed[q.id] = true;
      store.firstTry[q.id] = "fail";
      session.streak = 0;
      store.streak = 0;
    }
    item.attempts += 1;
    session.totalRetries += 1;
    persistActiveSession();
    renderCurrentQuestion({ animate: false, shakeRows: wrongRowIndices });
  }

  function scheduleAutoNextIfEnabled(q) {
    clearAutoNextTimer();
    if (!store.settings.autoNext || !session) return;
    const delay = q.explanation ? 1700 : 900;
    session.autoNextTimer = window.setTimeout(() => {
      session.autoNextTimer = null;
      handleNextQuestion();
    }, delay);
  }

  function handleNextQuestion() {
    if (!session) return;
    clearAutoNextTimer();
    const currentItem = session.items[session.currentIndex];
    if (!currentItem.passed) return;

    const allPassed = getMasteredInSessionCount() === session.items.length;
    if (allPassed) {
      clearActiveSession();
      renderSummary();
      return;
    }

    // Advance to the next unpassed question after currentIndex (wrapping around)
    let nextIdx = -1;
    for (let i = session.currentIndex + 1; i < session.items.length; i++) {
      if (!session.items[i].passed) {
        nextIdx = i;
        break;
      }
    }
    if (nextIdx === -1) {
      nextIdx = session.items.findIndex((it) => !it.passed);
    }
    if (nextIdx !== -1) session.currentIndex = nextIdx;

    persistActiveSession();
    renderCurrentQuestion({ animate: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---------- Summary View ----------
  function renderSummary() {
    if (!session) return;
    const total = session.items.length;
    const firstTryRight = session.items.filter((it) => !it.missedFirstTry).length;
    const missedIds = session.items.filter((it) => it.missedFirstTry).map((it) => it.question.id);
    const acc = total ? Math.round((firstTryRight / total) * 100) : 100;

    dom.summarySessionTitle.textContent = session.title;
    dom.summarySubtitle.textContent =
      missedIds.length === 0
        ? "Tuyệt vời! Bạn trả lời đúng 100% ngay lần thử đầu tiên."
        : `Bạn đã vượt qua toàn bộ ${total} câu hỏi. Còn ${missedIds.length} câu từng sai lần đầu nên ôn lại ngay!`;

    dom.sumMastered.textContent = `${total} / ${total}`;
    dom.sumAccuracy.textContent = `${acc}%`;
    dom.sumFirstTryCount.textContent = `${firstTryRight} / ${total} câu`;
    dom.sumRetries.textContent = String(session.totalRetries);
    dom.sumBestStreak.textContent = String(session.bestStreak);

    if (missedIds.length > 0) {
      dom.btnRetryMissed.classList.remove("hidden");
      dom.btnRetryMissed.textContent = `Luyện lại ${missedIds.length} câu từng sai`;
      dom.btnRetryMissed.onclick = () => {
        startSession({
          title: `Ôn lại ${missedIds.length} câu từng sai`,
          mode: "explicit",
          questionIds: missedIds,
        });
      };
    } else {
      dom.btnRetryMissed.classList.add("hidden");
      dom.btnRetryMissed.onclick = null;
    }

    showView("summary");
  }

  // ---------- Modal Helpers ----------
  function openResetModal() {
    dom.modalBackdrop.classList.remove("hidden");
    dom.modalConfirm.focus();
  }

  function closeResetModal() {
    dom.modalBackdrop.classList.add("hidden");
  }

  // ---------- Event Wiring ----------
  function bindEvents() {
    dom.themeButtons.forEach((btn) => {
      if (btn) btn.addEventListener("click", toggleTheme);
    });

    dom.filterSegmented.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      store.settings.filterType = btn.dataset.filter;
      saveStore();
      renderLobby();
    });

    dom.optShuffleQuestions.addEventListener("change", () => {
      store.settings.shuffleQuestions = dom.optShuffleQuestions.checked;
      saveStore();
    });

    dom.optShuffleOptions.addEventListener("change", () => {
      store.settings.shuffleOptions = dom.optShuffleOptions.checked;
      saveStore();
    });

    dom.optAutoNext.addEventListener("change", () => {
      store.settings.autoNext = dom.optAutoNext.checked;
      dom.quizAutoNext.checked = store.settings.autoNext;
      saveStore();
    });

    dom.quizAutoNext.addEventListener("change", () => {
      store.settings.autoNext = dom.quizAutoNext.checked;
      dom.optAutoNext.checked = store.settings.autoNext;
      if (!store.settings.autoNext) clearAutoNextTimer();
      saveStore();
    });

    dom.btnResetProgress.addEventListener("click", openResetModal);
    dom.modalCancel.addEventListener("click", closeResetModal);
    dom.modalBackdrop.addEventListener("click", (e) => {
      if (e.target === dom.modalBackdrop) closeResetModal();
    });
    dom.modalConfirm.addEventListener("click", () => {
      store.mastered = {};
      store.missed = {};
      store.firstTry = {};
      store.streak = 0;
      store.bestStreak = 0;
      store.activeSession = null;
      session = null;
      saveStore();
      closeResetModal();
      renderLobby();
    });

    if (dom.btnCopyLink) {
      dom.btnCopyLink.addEventListener("click", copyCurrentUrl);
    }

    if (dom.btnInappDismiss) {
      dom.btnInappDismiss.addEventListener("click", () => {
        dom.inappBanner.classList.add("hidden");
        try {
          window.sessionStorage.setItem(INAPP_DISMISSED_KEY, "1");
        } catch {
          // ignore
        }
      });
    }

    if (dom.btnResumeSession) {
      dom.btnResumeSession.addEventListener("click", () => {
        resumeFromSavedSession("Đã quay lại bài đang làm");
      });
    }

    if (dom.btnDiscardSession) {
      dom.btnDiscardSession.addEventListener("click", () => {
        clearActiveSession();
        renderLobby();
      });
    }

    dom.btnSelectAll.addEventListener("click", () => {
      bank.sections.forEach((s) => selectedSectionIds.add(s.id));
      renderLessonGroups();
      updateSelectionDock();
    });

    const clearSelection = () => {
      selectedSectionIds.clear();
      renderLessonGroups();
      updateSelectionDock();
    };
    dom.btnClearSelect.addEventListener("click", clearSelection);
    dom.dockClearBtn.addEventListener("click", clearSelection);

    dom.dockStartBtn.addEventListener("click", () => {
      const ids = bank.sections.map((s) => s.id).filter((id) => selectedSectionIds.has(id));
      if (ids.length === 0) return;
      const label =
        ids.length === 1
          ? sectionMap.get(ids[0]).title
          : `Bộ đề tự chọn (${ids.length} chuyên đề)`;
      startSession({
        title: label,
        mode: "custom",
        sectionIds: ids,
        filterType: store.settings.filterType,
      });
    });

    dom.btnBackLobby.addEventListener("click", () => {
      clearAutoNextTimer();
      if (session) {
        const allPassed = getMasteredInSessionCount() === session.items.length;
        if (allPassed) clearActiveSession();
        else persistActiveSession();
      }
      session = null;
      renderLobby();
      showView("lobby");
    });

    dom.btnToggleNav.addEventListener("click", () => {
      const opening = dom.navDrawer.classList.contains("hidden");
      dom.navDrawer.classList.toggle("hidden", !opening);
      dom.btnToggleNav.setAttribute("aria-expanded", String(opening));
      if (opening) renderNavGrid();
    });

    dom.btnCloseNav.addEventListener("click", () => {
      dom.navDrawer.classList.add("hidden");
      dom.btnToggleNav.setAttribute("aria-expanded", "false");
    });

    dom.btnTfCheck.addEventListener("click", handleTfCheck);
    dom.btnNextQuestion.addEventListener("click", handleNextQuestion);

    dom.btnRestartSession.addEventListener("click", () => {
      if (!session) return;
      startSession({ ...session.config, redoFromStart: true });
    });

    dom.btnSummaryLobby.addEventListener("click", () => {
      session = null;
      renderLobby();
      showView("lobby");
    });

    // Persist session reliably on mobile tab suspend / switch / close
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && session) {
        persistActiveSession();
      }
    });

    window.addEventListener("pagehide", () => {
      if (session) persistActiveSession();
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!dom.modalBackdrop.classList.contains("hidden")) {
          closeResetModal();
          return;
        }
        if (!dom.navDrawer.classList.contains("hidden")) {
          dom.navDrawer.classList.add("hidden");
          dom.btnToggleNav.setAttribute("aria-expanded", "false");
        }
        return;
      }

      if (dom.viewQuiz.classList.contains("hidden") || !session) return;
      if (!dom.modalBackdrop.classList.contains("hidden")) return;
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      const item = session.items[session.currentIndex];
      const q = item.question;
      const key = e.key.toLowerCase();

      if (e.key === "Enter") {
        if (item.passed) {
          e.preventDefault();
          handleNextQuestion();
        } else if (q.type === "true_false" && item.tfSelected.every((v) => v !== null)) {
          e.preventDefault();
          handleTfCheck();
        }
        return;
      }

      if (q.type === "mcq" && !item.passed) {
        const map = { a: 0, b: 1, c: 2, d: 3, "1": 0, "2": 1, "3": 2, "4": 3 };
        if (key in map) {
          const opt = item.displayOptions[map[key]];
          if (opt && !item.wrongOrigKeys.includes(opt.origKey)) {
            e.preventDefault();
            handleMcqChoice(opt);
          }
        }
      }
    });
  }

  // ---------- Bootstrap ----------
  async function init() {
    applyTheme(store.theme);
    initInAppBanner();
    bindEvents();

    try {
      const resp = await fetch(DATA_URL, { cache: "no-cache" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      bank = await resp.json();

      document.title = `Tin học 12 — Luyện Đề Mastery (${bank.stats.total} câu)`;
      if (dom.heroHeading) {
        dom.heroHeading.textContent = `Làm chủ ${bank.stats.total} câu hỏi theo cơ chế Mastery`;
      }

      sectionMap = new Map(bank.sections.map((s) => [s.id, s]));
      questionMap = new Map(bank.questions.map((q) => [q.id, q]));

      renderLobby();
      dom.loadingOverlay.classList.add("hidden");

      if (store.activeSession && resumeFromSavedSession("Đã khôi phục tiến độ")) {
        return;
      }
      showView("lobby");
    } catch (err) {
      dom.loadingText.textContent =
        "Không thể tải ./data/questions.json. Hãy mở qua HTTP server (ví dụ: python -m http.server) thay vì file://.";
      console.error("Failed to load questions.json:", err);
    }
  }

  init();
})();
