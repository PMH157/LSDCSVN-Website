/* Ứng dụng Ôn Thi Trắc Nghiệm Lịch Sử Đảng Cộng Sản Việt Nam — 362 Câu */
(function () {
  "use strict";

  const iconSvg = window.iconSvg;
  const hydrateStaticIcons = window.hydrateStaticIcons;
  const CHAPTERS = window.LSD_CHAPTERS || [];
  const CHAPTER_MAP = {};
  CHAPTERS.forEach(function (c) { CHAPTER_MAP[c.id] = c; });

  const QUESTIONS = (window.LSD_QUESTIONS || []).slice().sort(function (a, b) { return a.id - b.id; });
  const TOTAL_QUESTIONS = QUESTIONS.length;
  const QUESTION_MAP = {};
  QUESTIONS.forEach(function (q) { QUESTION_MAP[q.id] = q; });

  // LocalStorage Persistence
  const STORAGE_KEY = "lsd_362_state_v1";

  function defaultPersistedState() {
    return {
      theme: "light",
      settings: {
        shuffleOptions: true,
        instantFeedback: true,
        autoNext: false,
        autoRemoveWrong: true
      },
      masteredIds: [],
      wrongIds: [],
      savedIds: [],
      stats: {
        totalCorrect: 0,
        totalWrong: 0,
        byChapter: {
          1: { correct: 0, total: 0 },
          2: { correct: 0, total: 0 },
          3: { correct: 0, total: 0 }
        }
      },
      history: []
    };
  }

  function loadState() {
    const def = defaultPersistedState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return def;
      return {
        theme: parsed.theme === "dark" ? "dark" : "light",
        settings: Object.assign({}, def.settings, parsed.settings || {}),
        masteredIds: Array.isArray(parsed.masteredIds) ? parsed.masteredIds.filter(function (id) { return !!QUESTION_MAP[id]; }) : [],
        wrongIds: Array.isArray(parsed.wrongIds) ? parsed.wrongIds.filter(function (id) { return !!QUESTION_MAP[id]; }) : [],
        savedIds: Array.isArray(parsed.savedIds) ? parsed.savedIds.filter(function (id) { return !!QUESTION_MAP[id]; }) : [],
        stats: {
          totalCorrect: Number((parsed.stats && parsed.stats.totalCorrect) || 0),
          totalWrong: Number((parsed.stats && parsed.stats.totalWrong) || 0),
          byChapter: {
            1: Object.assign({ correct: 0, total: 0 }, parsed.stats && parsed.stats.byChapter && parsed.stats.byChapter[1]),
            2: Object.assign({ correct: 0, total: 0 }, parsed.stats && parsed.stats.byChapter && parsed.stats.byChapter[2]),
            3: Object.assign({ correct: 0, total: 0 }, parsed.stats && parsed.stats.byChapter && parsed.stats.byChapter[3])
          }
        },
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 100) : []
      };
    } catch (e) {
      return def;
    }
  }

  let store = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (e) {}
  }

  // Runtime UI State
  let ui = {
    view: "home",           // 'home' | 'quiz' | 'results' | 'wrong' | 'saved' | 'bank' | 'history'
    mobileMenuOpen: false,
    examCount: 60,          // 50 | 60
    examBalanced: true,     // true = Đều 3 chương, false = Ngẫu nhiên tự do
    randCount: TOTAL_QUESTIONS, // 20 | 50 | 100 | 362
    colChapterFilter: 0,    // 0 = all, 1..3
    bankQuery: "",
    bankChapter: 0,
    bankShowAnswer: true,
    bankPage: 1,
    resFilter: "all",       // 'all' | 'wrong' | 'correct' | 'saved'
    session: null,          // active quiz/exam session
    lastResult: null        // completed session summary
  };

  let timerHandle = null;
  let autoNextHandle = null;

  // Helpers
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeVN(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/\s+/g, " ")
      .trim();
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function formatDateTime(ts) {
    try {
      const d = new Date(ts);
      const dd = String(d.getDate()).padStart(2, "0");
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const yyyy = d.getFullYear();
      const hh = String(d.getHours()).padStart(2, "0");
      const mi = String(d.getMinutes()).padStart(2, "0");
      return hh + ":" + mi + " · " + dd + "/" + mm + "/" + yyyy;
    } catch (e) {
      return "";
    }
  }

  function addUnique(list, id) {
    if (list.indexOf(id) === -1) list.push(id);
  }

  function removeItem(list, id) {
    const idx = list.indexOf(id);
    if (idx !== -1) list.splice(idx, 1);
  }

  // Theme Management
  function applyTheme() {
    const html = document.documentElement;
    if (store.theme === "dark") {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
    const slot = document.getElementById("theme-icon-slot");
    if (slot) {
      slot.innerHTML = iconSvg(store.theme === "dark" ? "sun" : "moon", "w-4 h-4");
    }
  }

  // Toast Notification
  function showToast(message, tone) {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const bg =
      tone === "rose"
        ? "bg-rose-600 text-white"
        : tone === "amber"
        ? "bg-amber-500 text-white"
        : tone === "slate"
        ? "bg-slate-800 text-white"
        : "bg-emerald-600 text-white";
    const el = document.createElement("div");
    el.className = "toast-enter pointer-events-auto px-3.5 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 " + bg;
    el.innerHTML = iconSvg(tone === "rose" ? "alert-circle" : "check-circle-2", "w-4 h-4") + "<span>" + escapeHtml(message) + "</span>";
    container.appendChild(el);
    setTimeout(function () {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.2s ease";
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    }, 2400);
  }

  // Confirmation Modal
  let activeModalClose = null;
  function openConfirmModal(opts) {
    const backdrop = document.getElementById("modal-backdrop");
    const iconWrap = document.getElementById("modal-icon-wrap");
    const titleEl = document.getElementById("modal-title");
    const bodyEl = document.getElementById("modal-body");
    const actionsEl = document.getElementById("modal-actions");

    const danger = opts.tone === "danger";
    iconWrap.className = "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 " +
      (danger
        ? "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400"
        : "bg-brand-100 text-brand-600 dark:bg-brand-900/40 dark:text-brand-400");
    iconWrap.innerHTML = iconSvg(opts.icon || (danger ? "alert-triangle" : "info"), "w-5 h-5");
    titleEl.textContent = opts.title || "Xác nhận";
    bodyEl.textContent = opts.body || "";

    actionsEl.innerHTML =
      '<button type="button" id="modal-cancel-btn" class="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition">' +
      escapeHtml(opts.cancelText || "Hủy") +
      "</button>" +
      '<button type="button" id="modal-confirm-btn" class="px-4 py-2 rounded-xl text-xs font-semibold text-white transition ' +
      (danger ? "bg-rose-600 hover:bg-rose-700" : "bg-brand-600 hover:bg-brand-700") +
      '">' +
      escapeHtml(opts.confirmText || "Đồng ý") +
      "</button>";

    function close() {
      backdrop.classList.add("hidden");
      activeModalClose = null;
    }
    activeModalClose = close;

    document.getElementById("modal-cancel-btn").onclick = function () {
      close();
    };
    document.getElementById("modal-confirm-btn").onclick = function () {
      close();
      if (typeof opts.onConfirm === "function") opts.onConfirm();
    };
    backdrop.onclick = function (e) {
      if (e.target === backdrop) close();
    };

    backdrop.classList.remove("hidden");
  }

  // Header Nav & Badges Sync
  function syncHeaderNav() {
    const wrongCount = store.wrongIds.length;
    const savedCount = store.savedIds.length;

    ["nav-wrong-badge", "mnav-wrong-badge"].forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      if (wrongCount > 0) {
        el.textContent = wrongCount;
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    });

    const sb = document.getElementById("nav-saved-badge");
    if (sb) {
      if (savedCount > 0) {
        sb.textContent = savedCount;
        sb.classList.remove("hidden");
      } else {
        sb.classList.add("hidden");
      }
    }

    const activeTab = (ui.view === "quiz" || ui.view === "results") ? "home" : ui.view;
    document.querySelectorAll("#desktop-nav .nav-tab").forEach(function (btn) {
      const tab = btn.getAttribute("data-nav");
      if (tab === activeTab) {
        btn.className = "nav-tab px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-400 shadow-xs font-semibold";
      } else {
        btn.className = "nav-tab px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200";
      }
    });

    document.querySelectorAll("#mobile-nav .mnav-tab").forEach(function (btn) {
      const tab = btn.getAttribute("data-nav");
      if (tab === activeTab) {
        btn.className = "mnav-tab relative py-2 px-1 rounded-xl flex flex-col items-center gap-1 text-[11px] font-semibold transition bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-400";
      } else {
        btn.className = "mnav-tab relative py-2 px-1 rounded-xl flex flex-col items-center gap-1 text-[11px] font-medium transition text-slate-600 dark:text-slate-400";
      }
    });

    const mnav = document.getElementById("mobile-nav");
    if (mnav) {
      if (ui.mobileMenuOpen) mnav.classList.remove("hidden");
      else mnav.classList.add("hidden");
    }
  }

  // Timer Lifecycle
  function stopSessionTimers() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
    if (autoNextHandle) {
      clearTimeout(autoNextHandle);
      autoNextHandle = null;
    }
  }

  function startSessionTimer() {
    stopSessionTimers();
    timerHandle = setInterval(function () {
      if (!ui.session || ui.view !== "quiz") {
        stopSessionTimers();
        return;
      }
      ui.session.elapsedSec += 1;
      if (ui.session.isExam) {
        const rem = Math.max(0, ui.session.limitSec - ui.session.elapsedSec);
        updateTimerDom(rem, true);
        if (rem <= 0) {
          stopSessionTimers();
          showToast("Hết thời gian làm bài! Hệ thống tự động nộp bài.", "amber");
          finalizeSession();
        }
      } else {
        updateTimerDom(ui.session.elapsedSec, false);
      }
    }, 1000);
  }

  function updateTimerDom(seconds, isExam) {
    const el = document.getElementById("quiz-timer-display");
    if (!el) return;
    const textEl = el.querySelector("[data-timer-text]");
    if (textEl) textEl.textContent = formatDuration(seconds);
    if (isExam && seconds <= 300) {
      el.className = "px-2.5 py-1.5 rounded-xl text-xs font-bold tabular-nums flex items-center gap-1.5 bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 timer-urgent";
    }
  }

  // Build Proportional Exam Question Set
  function pickExamQuestions(count, balanced) {
    if (!balanced) {
      return shuffleArray(QUESTIONS).slice(0, count);
    }
    // Proportional allocation across 3 chapters
    const rawAlloc = CHAPTERS.map(function (c) {
      const exact = (c.count / TOTAL_QUESTIONS) * count;
      return { id: c.id, base: Math.floor(exact), frac: exact - Math.floor(exact), max: c.count };
    });
    let sum = rawAlloc.reduce(function (acc, x) { return acc + x.base; }, 0);
    rawAlloc.sort(function (a, b) { return b.frac - a.frac; });
    let idx = 0;
    while (sum < count) {
      if (rawAlloc[idx].base < rawAlloc[idx].max) {
        rawAlloc[idx].base += 1;
        sum += 1;
      }
      idx = (idx + 1) % rawAlloc.length;
    }
    let picked = [];
    rawAlloc.forEach(function (al) {
      const pool = QUESTIONS.filter(function (q) { return q.chapter === al.id; });
      picked = picked.concat(shuffleArray(pool).slice(0, al.base));
    });
    return shuffleArray(picked);
  }

  // Start Any Practice or Exam Session
  function startQuizSession(config) {
    stopSessionTimers();
    const doShuffleOpts = config.isExam ? true : !!store.settings.shuffleOptions;
    const instant = config.isExam ? false : !!store.settings.instantFeedback;

    const items = config.questions.map(function (q) {
      const indices = doShuffleOpts ? shuffleArray([0, 1, 2, 3]) : [0, 1, 2, 3];
      const opts = indices.map(function (origIdx) { return q.options[origIdx]; });
      const ansIdx = indices.indexOf(q.answer);
      return {
        q: q,
        options: opts,
        answer: ansIdx,
        choice: null,
        graded: false,
        isCorrect: false,
        flagged: false
      };
    });

    ui.session = {
      title: config.title,
      modeKey: config.modeKey || "practice",
      isExam: !!config.isExam,
      instant: instant,
      limitSec: config.limitSec || 2700,
      elapsedSec: 0,
      currentIndex: 0,
      navFilter: "all", // 'all' | 'unanswered' | 'flagged'
      mobileGridOpen: false,
      items: items
    };
    ui.view = "quiz";
    render();
    startSessionTimer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Record Single Question Stat
  function recordAnswerOutcome(q, isCorrect) {
    if (!store.stats.byChapter[q.chapter]) {
      store.stats.byChapter[q.chapter] = { correct: 0, total: 0 };
    }
    store.stats.byChapter[q.chapter].total += 1;
    if (isCorrect) {
      store.stats.totalCorrect += 1;
      store.stats.byChapter[q.chapter].correct += 1;
      addUnique(store.masteredIds, q.id);
      if (store.settings.autoRemoveWrong) {
        removeItem(store.wrongIds, q.id);
      }
    } else {
      store.stats.totalWrong += 1;
      addUnique(store.wrongIds, q.id);
    }
  }

  // Select Answer Option (0..3)
  function selectOption(optIdx) {
    const sess = ui.session;
    if (!sess || ui.view !== "quiz") return;
    const item = sess.items[sess.currentIndex];
    if (!item) return;

    if (autoNextHandle) {
      clearTimeout(autoNextHandle);
      autoNextHandle = null;
    }

    if (sess.instant) {
      if (item.graded) return; // locked after instant feedback
      item.choice = optIdx;
      item.graded = true;
      item.isCorrect = optIdx === item.answer;
      recordAnswerOutcome(item.q, item.isCorrect);
      saveState();
      render();

      if (item.isCorrect && store.settings.autoNext && sess.currentIndex < sess.items.length - 1) {
        autoNextHandle = setTimeout(function () {
          autoNextHandle = null;
          if (ui.session === sess && ui.view === "quiz") {
            sess.currentIndex += 1;
            render();
          }
        }, 600);
      }
    } else {
      item.choice = optIdx;
      render();
    }
  }

  // Finalize & Grade Session
  function finalizeSession() {
    const sess = ui.session;
    if (!sess) return;
    stopSessionTimers();

    let correct = 0;
    let wrong = 0;
    let blank = 0;
    const byCh = {};
    CHAPTERS.forEach(function (c) {
      byCh[c.id] = { correct: 0, total: 0 };
    });

    sess.items.forEach(function (it) {
      byCh[it.q.chapter].total += 1;
      if (it.choice === null) {
        blank += 1;
        it.isCorrect = false;
      } else if (it.choice === it.answer) {
        correct += 1;
        byCh[it.q.chapter].correct += 1;
        if (!it.graded) {
          recordAnswerOutcome(it.q, true);
          it.graded = true;
        }
        it.isCorrect = true;
      } else {
        wrong += 1;
        if (!it.graded) {
          recordAnswerOutcome(it.q, false);
          it.graded = true;
        }
        it.isCorrect = false;
      }
    });

    const total = sess.items.length;
    const score10 = total > 0 ? Math.round((correct / total) * 1000) / 100 : 0;

    store.history.unshift({
      title: sess.title,
      isExam: sess.isExam,
      score: score10,
      correct: correct,
      wrong: wrong,
      blank: blank,
      total: total,
      durationSec: sess.elapsedSec,
      timestamp: Date.now()
    });
    if (store.history.length > 100) store.history.length = 100;
    saveState();

    ui.lastResult = {
      title: sess.title,
      isExam: sess.isExam,
      score: score10,
      correct: correct,
      wrong: wrong,
      blank: blank,
      total: total,
      durationSec: sess.elapsedSec,
      byChapter: byCh,
      items: sess.items
    };
    ui.session = null;
    ui.resFilter = "all";
    ui.view = "results";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Navigate with Active Session Guard
  function requestNavigate(targetView) {
    ui.mobileMenuOpen = false;
    if (ui.view === "quiz" && ui.session) {
      const answeredCount = ui.session.items.filter(function (x) { return x.choice !== null; }).length;
      if (ui.session.isExam || answeredCount > 0) {
        openConfirmModal({
          tone: "danger",
          icon: "alert-triangle",
          title: "Rời khỏi phiên làm bài?",
          body: ui.session.isExam
            ? "Bài thi thử đang diễn ra và chưa được nộp. Nếu rời khỏi lúc này, kết quả bài thi sẽ không được chấm điểm."
            : "Bạn đang làm dở " + answeredCount + "/" + ui.session.items.length + " câu. Các câu đã chấm vẫn được lưu vào tiến độ chung.",
          cancelText: "Tiếp tục làm",
          confirmText: "Rời phiên làm",
          onConfirm: function () {
            stopSessionTimers();
            ui.session = null;
            ui.view = targetView;
            render();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        });
        return;
      }
      stopSessionTimers();
      ui.session = null;
    }
    if (targetView === "wrong" || targetView === "saved") {
      ui.colChapterFilter = 0;
    }
    ui.view = targetView;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Toggle Bookmark
  function toggleBookmark(qid, silent) {
    const exists = store.savedIds.indexOf(qid) !== -1;
    if (exists) {
      removeItem(store.savedIds, qid);
      saveState();
      if (!silent) showToast("Đã bỏ lưu câu #" + qid, "slate");
    } else {
      addUnique(store.savedIds, qid);
      saveState();
      if (!silent) showToast("Đã lưu câu #" + qid + " để ôn lại", "amber");
    }
  }

  // =========================================================================
  // VIEW RENDERERS
  // =========================================================================

  function renderHomeView() {
    const masteredSet = {};
    store.masteredIds.forEach(function (id) { masteredSet[id] = true; });
    const wrongSet = {};
    store.wrongIds.forEach(function (id) { wrongSet[id] = true; });

    const masteredCount = store.masteredIds.length;
    const masteredPct = Math.round((masteredCount / TOTAL_QUESTIONS) * 100);
    const totalAttempts = store.stats.totalCorrect + store.stats.totalWrong;
    const accPct = totalAttempts > 0 ? Math.round((store.stats.totalCorrect / totalAttempts) * 100) : 0;
    const wrongCount = store.wrongIds.length;
    const savedCount = store.savedIds.length;

    // Chapter Cards HTML
    const chapterCardsHtml = CHAPTERS.map(function (ch) {
      const chQs = QUESTIONS.filter(function (q) { return q.chapter === ch.id; });
      const chMastered = chQs.filter(function (q) { return !!masteredSet[q.id]; }).length;
      const chWrong = chQs.filter(function (q) { return !!wrongSet[q.id]; }).length;
      const chPct = ch.count > 0 ? Math.round((chMastered / ch.count) * 100) : 0;

      return (
        '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-sm transition flex flex-col justify-between">' +
          '<div>' +
            '<div class="flex items-center justify-between gap-2 mb-2.5">' +
              '<span class="px-2.5 py-1 rounded-lg text-xs font-bold ' + ch.badgeClass + '">' + escapeHtml(ch.name) + '</span>' +
              '<span class="text-xs font-medium text-slate-500 dark:text-slate-400">' + ch.count + ' câu</span>' +
            '</div>' +
            '<h3 class="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 min-h-[2.5rem]" title="' + escapeHtml(ch.title) + '">' +
              escapeHtml(ch.title) +
            '</h3>' +
            '<div class="mt-4">' +
              '<div class="flex items-center justify-between text-xs mb-1.5">' +
                '<span class="text-slate-500 dark:text-slate-400">Đã nắm vững: <strong class="text-slate-800 dark:text-slate-200">' + chMastered + '/' + ch.count + '</strong></span>' +
                '<span class="font-semibold text-slate-700 dark:text-slate-300">' + chPct + '%</span>' +
              '</div>' +
              '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
                '<div class="h-2 rounded-full bg-gradient-to-r ' + ch.barClass + ' transition-all duration-300" style="width:' + chPct + '%"></div>' +
              '</div>' +
              '<div class="mt-2 text-[11px] font-medium">' +
                (chWrong > 0
                  ? '<button type="button" data-action="ch-wrong" data-ch="' + ch.id + '" class="text-rose-600 dark:text-rose-400 hover:underline">' + chWrong + ' câu cần ôn lại</button>'
                  : '<span class="text-slate-400 dark:text-slate-500">Chưa có câu sai</span>') +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="mt-4 grid grid-cols-2 gap-2">' +
            '<button type="button" data-action="ch-seq" data-ch="' + ch.id + '" class="py-2.5 px-3 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition">' +
              iconSvg("list-ordered", "w-3.5 h-3.5") +
              '<span>Tuần tự</span>' +
            '</button>' +
            '<button type="button" data-action="ch-rand" data-ch="' + ch.id + '" class="py-2.5 px-3 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center gap-1.5 shadow-xs transition">' +
              iconSvg("shuffle", "w-3.5 h-3.5") +
              '<span>Trộn câu</span>' +
            '</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    const randOptions = [20, 50, 100, TOTAL_QUESTIONS];
    const randPillsHtml = randOptions.map(function (n) {
      const active = ui.randCount === n;
      const label = n === TOTAL_QUESTIONS ? ("Tất cả " + TOTAL_QUESTIONS + " câu") : (n + " câu");
      return (
        '<button type="button" data-rand-count="' + n + '" class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ' +
        (active
          ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-400 dark:border-indigo-900/60"
          : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-300") +
        '">' + label + '</button>'
      );
    }).join("");

    return (
      '<div class="space-y-6">' +
        // 1. 4 Stat Cards
        '<section class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">' +
          '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">' +
            '<p class="text-xs font-medium text-slate-500 dark:text-slate-400">Tiến độ ' + TOTAL_QUESTIONS + ' câu</p>' +
            '<div class="mt-1.5 flex items-baseline justify-between gap-2">' +
              '<p class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">' + masteredCount + ' <span class="text-sm font-semibold text-slate-400">/ ' + TOTAL_QUESTIONS + '</span></p>' +
              '<span class="text-xs font-bold text-emerald-600 dark:text-emerald-400">' + masteredPct + '%</span>' +
            '</div>' +
            '<div class="mt-2.5 w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
              '<div class="h-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all duration-300" style="width:' + masteredPct + '%"></div>' +
            '</div>' +
          '</div>' +

          '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">' +
            '<p class="text-xs font-medium text-slate-500 dark:text-slate-400">Tỷ lệ trả lời đúng</p>' +
            '<div class="mt-1.5 flex items-baseline justify-between gap-2">' +
              '<p class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">' + accPct + '%</p>' +
              '<span class="text-xs text-slate-400">' + totalAttempts + ' lượt</span>' +
            '</div>' +
            '<p class="mt-2 text-[11px] text-slate-500 dark:text-slate-400">' +
              '<span class="text-emerald-600 dark:text-emerald-400 font-semibold">' + store.stats.totalCorrect + ' đúng</span> · ' +
              '<span class="text-rose-600 dark:text-rose-400 font-semibold">' + store.stats.totalWrong + ' sai</span>' +
            '</p>' +
          '</div>' +

          '<button id="stat-wrong-btn" type="button" class="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-slate-700 rounded-2xl p-4 shadow-xs transition">' +
            '<p class="text-xs font-medium text-slate-500 dark:text-slate-400">Tổng hợp câu sai</p>' +
            '<p class="mt-1.5 text-xl sm:text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">' + wrongCount + '</p>' +
            '<p class="mt-2 text-[11px] font-semibold text-rose-600 dark:text-rose-400">Bấm để ôn lại →</p>' +
          '</button>' +

          '<button id="stat-saved-btn" type="button" class="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-slate-700 rounded-2xl p-4 shadow-xs transition">' +
            '<p class="text-xs font-medium text-slate-500 dark:text-slate-400">Câu đã đánh dấu</p>' +
            '<p class="mt-1.5 text-xl sm:text-2xl font-extrabold text-amber-500 dark:text-amber-400 tabular-nums">' + savedCount + '</p>' +
            '<p class="mt-2 text-[11px] font-semibold text-amber-600 dark:text-amber-400">Xem danh sách →</p>' +
          '</button>' +
        '</section>' +

        // 2. Hero Mode Cards (Exam 45' + Random 362)
        '<section class="grid grid-cols-1 lg:grid-cols-12 gap-4">' +
          // Exam Card
          '<div class="lg:col-span-7 rounded-2xl p-5 sm:p-6 bg-gradient-to-br from-brand-700 via-brand-800 to-slate-900 text-white shadow-md flex flex-col justify-between">' +
            '<div>' +
              '<div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold tracking-wide uppercase">' +
                iconSvg("clock", "w-3.5 h-3.5") +
                '<span>Mô phỏng thi cuối kỳ</span>' +
              '</div>' +
              '<h2 class="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight">Phòng Thi Thử 45 Phút</h2>' +
              '<p class="mt-1.5 text-xs sm:text-sm text-white/80 leading-relaxed max-w-2xl">' +
                'Đề thi tự động trộn câu hỏi và đảo thứ tự đáp án A/B/C/D, đếm ngược 45 phút, chấm điểm thang 10 và phân tích chi tiết theo từng chương sau khi nộp bài.' +
              '</p>' +
              '<div class="mt-4 flex flex-wrap items-center gap-2 text-xs">' +
                '<span class="text-white/75 font-medium">Số câu:</span>' +
                '<button type="button" data-exam-count="50" class="px-3 py-1.5 rounded-xl font-bold transition ' +
                  (ui.examCount === 50 ? "bg-white text-brand-700 shadow-xs" : "bg-white/10 text-white hover:bg-white/20 border border-white/15") +
                '">50 câu</button>' +
                '<button type="button" data-exam-count="60" class="px-3 py-1.5 rounded-xl font-bold transition ' +
                  (ui.examCount === 60 ? "bg-white text-brand-700 shadow-xs" : "bg-white/10 text-white hover:bg-white/20 border border-white/15") +
                '">60 câu</button>' +
                '<span class="text-white/75 font-medium ml-auto sm:ml-2">Phân bổ:</span>' +
                '<button id="exam-balanced-toggle" type="button" class="px-3 py-1.5 rounded-xl font-semibold bg-white/15 hover:bg-white/25 border border-white/20 text-white transition">' +
                  (ui.examBalanced ? "Đều 3 chương" : "Ngẫu nhiên tự do") +
                '</button>' +
              '</div>' +
            '</div>' +
            '<div class="mt-5">' +
              '<button id="start-exam-btn" type="button" class="px-5 py-3 rounded-xl bg-white text-brand-700 hover:bg-brand-50 font-bold text-xs sm:text-sm inline-flex items-center gap-2 shadow-sm transition">' +
                iconSvg("play", "w-3.5 h-3.5") +
                '<span>Bắt đầu thi thử (' + ui.examCount + ' câu · 45\')</span>' +
              '</button>' +
            '</div>' +
          '</div>' +

          // Random Practice Card
          '<div class="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">' +
            '<div>' +
              '<div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 text-[11px] font-semibold">' +
                iconSvg("shuffle", "w-3.5 h-3.5") +
                '<span>Luyện phản xạ nhanh</span>' +
              '</div>' +
              '<h2 class="mt-2.5 text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">Random Toàn Bộ ' + TOTAL_QUESTIONS + ' Câu</h2>' +
              '<p class="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">' +
                'Bốc ngẫu nhiên câu hỏi từ cả 3 chương để kiểm tra phản xạ và rà soát lỗ hổng kiến thức.' +
              '</p>' +
              '<div class="mt-4 flex flex-wrap gap-1.5">' +
                randPillsHtml +
              '</div>' +
            '</div>' +
            '<div class="mt-5 flex items-center gap-2">' +
              '<button id="start-random-btn" type="button" class="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-xs transition">' +
                iconSvg("zap", "w-4 h-4") +
                '<span>Luyện ' + ui.randCount + ' câu ngay</span>' +
              '</button>' +
              (wrongCount > 0
                ? '<button id="quick-wrong-btn" type="button" class="py-3 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-950/80 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 font-bold text-xs sm:text-sm whitespace-nowrap transition">Ôn ' + wrongCount + ' câu sai</button>'
                : '') +
            '</div>' +
          '</div>' +
        '</section>' +

        // 3. Settings & Backup Bar
        '<section class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3.5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-3">' +
          '<div class="flex flex-wrap items-center gap-4 text-xs">' +
            '<label class="inline-flex items-center gap-2 cursor-pointer select-none">' +
              '<input id="opt-shuffle" type="checkbox" class="w-4 h-4 rounded accent-brand-600" ' + (store.settings.shuffleOptions ? "checked" : "") + ' />' +
              '<span class="font-medium text-slate-700 dark:text-slate-200">Đảo đáp án A/B/C/D <span class="text-slate-400 dark:text-slate-500 font-normal">(khuyên bật vì đề gốc đa số là A)</span></span>' +
            '</label>' +
            '<label class="inline-flex items-center gap-2 cursor-pointer select-none">' +
              '<input id="opt-instant" type="checkbox" class="w-4 h-4 rounded accent-brand-600" ' + (store.settings.instantFeedback ? "checked" : "") + ' />' +
              '<span class="font-medium text-slate-700 dark:text-slate-200">Hiện đáp án ngay khi luyện</span>' +
            '</label>' +
            '<label class="inline-flex items-center gap-2 cursor-pointer select-none">' +
              '<input id="opt-autonext" type="checkbox" class="w-4 h-4 rounded accent-brand-600" ' + (store.settings.autoNext ? "checked" : "") + ' />' +
              '<span class="font-medium text-slate-700 dark:text-slate-200">Tự chuyển câu khi đúng</span>' +
            '</label>' +
          '</div>' +
          '<div class="flex items-center gap-2 text-xs shrink-0">' +
            '<button id="export-data-btn" type="button" class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 transition">' +
              iconSvg("download", "w-3.5 h-3.5") +
              '<span>Sao lưu</span>' +
            '</button>' +
            '<button id="import-data-btn" type="button" class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 transition">' +
              iconSvg("upload", "w-3.5 h-3.5") +
              '<span>Khôi phục</span>' +
            '</button>' +
            '<button id="reset-all-btn" type="button" class="px-2.5 py-1.5 rounded-xl text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-slate-800 font-semibold transition">' +
              'Đặt lại' +
            '</button>' +
          '</div>' +
        '</section>' +

        // 4. Luyện Tập Theo Từng Chương
        '<section class="space-y-3.5">' +
          '<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">' +
            '<div>' +
              '<h2 class="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">Luyện Tập Theo Từng Chương</h2>' +
              '<p class="text-xs text-slate-500 dark:text-slate-400">Chọn học tuần tự theo thứ tự bộ đề hoặc trộn ngẫu nhiên trong từng chương.</p>' +
            '</div>' +
            '<button id="go-bank-btn" type="button" class="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 inline-flex items-center gap-1">' +
              '<span>Tra cứu toàn bộ ' + TOTAL_QUESTIONS + ' câu →</span>' +
            '</button>' +
          '</div>' +
          '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">' +
            chapterCardsHtml +
          '</div>' +
        '</section>' +
      '</div>'
    );
  }

  function renderQuizView() {
    const sess = ui.session;
    if (!sess) return "";
    const total = sess.items.length;
    const idx = sess.currentIndex;
    const item = sess.items[idx];
    const q = item.q;
    const ch = CHAPTER_MAP[q.chapter];
    const isSaved = store.savedIds.indexOf(q.id) !== -1;

    const answeredCount = sess.items.filter(function (x) { return x.choice !== null; }).length;
    const flaggedCount = sess.items.filter(function (x) { return x.flagged; }).length;
    const progressPct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;

    const timerSec = sess.isExam ? Math.max(0, sess.limitSec - sess.elapsedSec) : sess.elapsedSec;
    const isUrgent = sess.isExam && timerSec <= 300;

    const letters = ["A", "B", "C", "D"];
    const optionsHtml = item.options.map(function (optText, oIdx) {
      let boxCls = "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70";
      let badgeCls = "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300";
      let trailIcon = "";

      if (sess.instant && item.graded) {
        if (oIdx === item.answer) {
          boxCls = "border-emerald-500 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300";
          badgeCls = "bg-emerald-500 text-white";
          trailIcon = '<span class="text-emerald-600 dark:text-emerald-400 shrink-0">' + iconSvg("check-circle-2", "w-5 h-5") + "</span>";
        } else if (oIdx === item.choice) {
          boxCls = "border-rose-500 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300";
          badgeCls = "bg-rose-500 text-white";
          trailIcon = '<span class="text-rose-600 dark:text-rose-400 shrink-0">' + iconSvg("x-circle", "w-5 h-5") + "</span>";
        } else {
          boxCls = "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-50";
        }
      } else if (item.choice === oIdx) {
        boxCls = "border-brand-600 dark:border-brand-500 bg-brand-50 dark:bg-brand-950/40";
        badgeCls = "bg-brand-600 text-white";
      }

      return (
        '<button type="button" data-opt-idx="' + oIdx + '" ' + (sess.instant && item.graded ? "disabled" : "") +
        ' class="opt-btn w-full text-left p-3.5 sm:p-4 rounded-xl border-2 flex items-start gap-3 ' + boxCls + '">' +
          '<span class="w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ' + badgeCls + '">' +
            letters[oIdx] +
          '</span>' +
          '<span class="flex-1 text-sm sm:text-base leading-relaxed font-medium">' + escapeHtml(optText) + '</span>' +
          trailIcon +
        '</button>'
      );
    }).join("");

    let feedbackHtml = "";
    if (sess.instant && item.graded) {
      if (item.isCorrect) {
        feedbackHtml =
          '<div class="mt-4 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm flex items-start gap-2.5">' +
            '<span class="mt-0.5 shrink-0">' + iconSvg("check-circle-2", "w-4 h-4") + '</span>' +
            '<div><strong>Chính xác!</strong> Đáp án đúng là <strong>' + letters[item.answer] + '</strong>.</div>' +
          '</div>';
      } else {
        feedbackHtml =
          '<div class="mt-4 p-3.5 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 text-xs sm:text-sm flex items-start gap-2.5">' +
            '<span class="mt-0.5 shrink-0">' + iconSvg("info", "w-4 h-4") + '</span>' +
            '<div><strong>Chưa chính xác.</strong> Đáp án đúng là <strong>' + letters[item.answer] + '</strong>. Câu này đã được thêm vào mục <strong>Câu sai</strong> để ôn lại.</div>' +
          '</div>';
      }
    }

    // Question Palette Grid
    const gridButtonsHtml = sess.items.map(function (it, gIdx) {
      if (sess.navFilter === "unanswered" && it.choice !== null) return "";
      if (sess.navFilter === "flagged" && !it.flagged) return "";

      let cellCls = "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700";
      if (sess.instant && it.graded) {
        cellCls = it.isCorrect ? "bg-emerald-500 text-white" : "bg-rose-500 text-white";
      } else if (it.choice !== null) {
        cellCls = "bg-brand-600 text-white";
      }
      const currentRing = gIdx === idx ? " ring-2 ring-offset-2 ring-brand-600 dark:ring-brand-400 dark:ring-offset-slate-900 font-extrabold" : " font-semibold";
      const flagDot = it.flagged
        ? '<span class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-slate-900"></span>'
        : "";

      return (
        '<button type="button" data-jump-idx="' + gIdx + '" class="nav-grid-btn relative h-9 rounded-lg text-xs tabular-nums flex items-center justify-center ' + cellCls + currentRing + '">' +
          (gIdx + 1) +
          flagDot +
        '</button>'
      );
    }).join("");

    return (
      '<div class="space-y-4">' +
        // Top Session Bar
        '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-xs">' +
          '<div class="flex flex-wrap items-center justify-between gap-3">' +
            '<div class="flex items-center gap-2.5 min-w-0">' +
              '<button id="quiz-exit-btn" type="button" title="Quay lại" class="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 transition">' +
                iconSvg("arrow-left", "w-4 h-4") +
              '</button>' +
              '<div class="min-w-0">' +
                '<h2 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">' + escapeHtml(sess.title) + '</h2>' +
                '<p class="text-[11px] text-slate-500 dark:text-slate-400">' +
                  'Đã làm <strong class="text-slate-700 dark:text-slate-200">' + answeredCount + '/' + total + '</strong> câu' +
                  (flaggedCount > 0 ? (' · <span class="text-amber-600 dark:text-amber-400 font-semibold">' + flaggedCount + ' cắm cờ</span>') : '') +
                '</p>' +
              '</div>' +
            '</div>' +

            '<div class="flex items-center gap-2 ml-auto">' +
              '<div id="quiz-timer-display" class="px-2.5 py-1.5 rounded-xl text-xs font-bold tabular-nums flex items-center gap-1.5 ' +
                (isUrgent
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 timer-urgent"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200") +
              '">' +
                iconSvg("clock", "w-3.5 h-3.5") +
                '<span data-timer-text>' + formatDuration(timerSec) + '</span>' +
              '</div>' +

              '<button id="mobile-grid-toggle" type="button" class="lg:hidden px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">' +
                iconSvg("grid", "w-3.5 h-3.5") +
                '<span>Danh sách</span>' +
              '</button>' +

              '<button id="quiz-submit-btn" type="button" class="px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition">' +
                iconSvg("check", "w-3.5 h-3.5") +
                '<span>Nộp bài</span>' +
              '</button>' +
            '</div>' +
          '</div>' +

          '<div class="mt-3 w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
            '<div class="h-1.5 rounded-full bg-gradient-to-r from-brand-600 to-brand-800 transition-all duration-300" style="width:' + progressPct + '%"></div>' +
          '</div>' +
        '</div>' +

        // Main 2-Column Workspace
        '<div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">' +
          // Question Card
          '<div class="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs">' +
            '<div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<span class="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold tabular-nums">Câu ' + (idx + 1) + ' / ' + total + '</span>' +
                '<span class="px-2.5 py-1 rounded-lg text-xs font-bold ' + ch.badgeClass + '">' + escapeHtml(ch.name) + '</span>' +
                '<span class="text-xs font-mono text-slate-400 dark:text-slate-500">#' + q.id + ' · ' + escapeHtml(q.code) + '</span>' +
              '</div>' +
              '<div class="flex items-center gap-1.5">' +
                '<button id="btn-flag-q" type="button" title="Cắm cờ xem lại (Phím F)" class="px-2.5 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 transition ' +
                  (item.flagged
                    ? "border-amber-400 bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                    : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800") +
                '">' +
                  iconSvg("flag", "w-3.5 h-3.5") +
                  '<span>' + (item.flagged ? "Đã cắm cờ" : "Xem lại") + '</span>' +
                '</button>' +
                '<button id="btn-save-q" type="button" title="Lưu câu hỏi (Phím S)" class="px-2.5 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 transition ' +
                  (isSaved
                    ? "border-amber-400 bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                    : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800") +
                '">' +
                  iconSvg(isSaved ? "bookmark-fill" : "bookmark", "w-3.5 h-3.5") +
                  '<span>' + (isSaved ? "Đã lưu" : "Lưu câu") + '</span>' +
                '</button>' +
              '</div>' +
            '</div>' +

            '<h3 class="mt-4 text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed">' +
              escapeHtml(q.question) +
            '</h3>' +

            '<div class="mt-4 space-y-2.5">' +
              optionsHtml +
            '</div>' +

            feedbackHtml +

            '<div class="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">' +
              '<button id="btn-prev-q" type="button" ' + (idx === 0 ? "disabled" : "") + ' class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none transition">' +
                iconSvg("chevron-left", "w-4 h-4") +
                '<span>Câu trước</span>' +
              '</button>' +
              '<span class="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">Phím 1-4 chọn · ←/→ chuyển</span>' +
              '<button id="btn-next-q" type="button" ' + (idx === total - 1 ? "disabled" : "") + ' class="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none transition">' +
                '<span>Câu tiếp</span>' +
                iconSvg("chevron-right", "w-4 h-4") +
              '</button>' +
            '</div>' +
          '</div>' +

          // Question Palette Sidebar
          '<aside class="lg:col-span-4 ' + (sess.mobileGridOpen ? "block" : "hidden lg:block") + ' bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs sticky top-16">' +
            '<div class="flex items-center justify-between gap-2 mb-3">' +
              '<h4 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Bảng câu hỏi (' + total + ')</h4>' +
              '<div class="flex items-center gap-1">' +
                (["all", "unanswered", "flagged"].map(function (fk) {
                  const label = fk === "all" ? "Tất cả" : fk === "unanswered" ? "Chưa làm" : "Cắm cờ";
                  const active = sess.navFilter === fk;
                  return (
                    '<button type="button" data-nav-filter="' + fk + '" class="px-2 py-1 rounded-md text-[11px] font-semibold transition ' +
                    (active
                      ? "bg-brand-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700") +
                    '">' + label + '</button>'
                  );
                }).join("")) +
              '</div>' +
            '</div>' +

            (gridButtonsHtml
              ? '<div class="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-6 gap-1.5 max-h-[380px] overflow-y-auto p-1">' + gridButtonsHtml + '</div>'
              : '<p class="py-10 text-center text-xs text-slate-400">Không có câu hỏi nào trong bộ lọc này.</p>') +

            '<div class="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">' +
              (sess.instant
                ? '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-emerald-500 inline-block"></span> Đúng</span>' +
                  '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-rose-500 inline-block"></span> Sai</span>'
                : '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-brand-600 inline-block"></span> Đã chọn</span>') +
              '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-slate-200 dark:bg-slate-700 inline-block"></span> Chưa làm</span>' +
              '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></span> Cắm cờ</span>' +
            '</div>' +
          '</aside>' +
        '</div>' +
      '</div>'
    );
  }

  function renderResultsView() {
    const res = ui.lastResult;
    if (!res) {
      ui.view = "home";
      return renderHomeView();
    }

    const pct = res.total > 0 ? Math.round((res.correct / res.total) * 100) : 0;
    let evalLabel = "Cần ôn tập thêm";
    let evalCls = "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300";
    if (res.score >= 8.5) {
      evalLabel = "Xuất sắc!";
      evalCls = "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300";
    } else if (res.score >= 7.0) {
      evalLabel = "Khá - Tốt!";
      evalCls = "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
    } else if (res.score >= 5.0) {
      evalLabel = "Đạt yêu cầu";
      evalCls = "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300";
    }

    const wrongOrBlankItems = res.items.filter(function (it) { return !it.isCorrect; });

    const chBreakdownHtml = CHAPTERS.map(function (ch) {
      const st = res.byChapter[ch.id] || { correct: 0, total: 0 };
      if (st.total === 0) return "";
      const cp = Math.round((st.correct / st.total) * 100);
      return (
        '<div class="space-y-1">' +
          '<div class="flex items-center justify-between text-xs">' +
            '<span class="font-semibold text-slate-700 dark:text-slate-200">' + escapeHtml(ch.name) + '</span>' +
            '<span class="font-bold tabular-nums text-slate-700 dark:text-slate-300">' + st.correct + '/' + st.total + ' (' + cp + '%)</span>' +
          '</div>' +
          '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
            '<div class="h-2 rounded-full bg-gradient-to-r ' + ch.barClass + '" style="width:' + cp + '%"></div>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    const letters = ["A", "B", "C", "D"];
    const filteredItems = res.items.filter(function (it) {
      if (ui.resFilter === "wrong") return !it.isCorrect;
      if (ui.resFilter === "correct") return it.isCorrect;
      if (ui.resFilter === "saved") return store.savedIds.indexOf(it.q.id) !== -1;
      return true;
    });

    const detailCardsHtml = filteredItems.map(function (it) {
      const origOrder = res.items.indexOf(it) + 1;
      const ch = CHAPTER_MAP[it.q.chapter];
      const isSaved = store.savedIds.indexOf(it.q.id) !== -1;
      let statusBadge = "";
      if (it.choice === null) {
        statusBadge = '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">Bỏ trống</span>';
      } else if (it.isCorrect) {
        statusBadge = '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">Đúng</span>';
      } else {
        statusBadge = '<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300">Sai</span>';
      }

      const optsHtml = it.options.map(function (ot, oIdx) {
        let cls = "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300";
        let tag = "";
        if (oIdx === it.answer) {
          cls = "border-emerald-500 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold";
          tag = '<span class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">✓ Đáp án đúng</span>';
        } else if (oIdx === it.choice) {
          cls = "border-rose-500 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300";
          tag = '<span class="text-[11px] font-bold text-rose-600 dark:text-rose-400 shrink-0">✕ Bạn chọn</span>';
        }
        return (
          '<div class="p-3 rounded-xl border text-xs sm:text-sm flex items-start justify-between gap-2 ' + cls + '">' +
            '<span><strong>' + letters[oIdx] + '.</strong> ' + escapeHtml(ot) + '</span>' +
            tag +
          '</div>'
        );
      }).join("");

      return (
        '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs">' +
          '<div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">' +
            '<div class="flex flex-wrap items-center gap-2">' +
              '<span class="text-xs font-bold text-slate-900 dark:text-white">Câu ' + origOrder + '</span>' +
              statusBadge +
              '<span class="px-2 py-0.5 rounded-md text-xs font-bold ' + ch.badgeClass + '">' + escapeHtml(ch.name) + '</span>' +
              '<span class="text-xs font-mono text-slate-400">#' + it.q.id + ' · ' + escapeHtml(it.q.code) + '</span>' +
            '</div>' +
            '<button type="button" data-res-save="' + it.q.id + '" class="px-2.5 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 transition ' +
              (isSaved
                ? "border-amber-400 bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800") +
            '">' +
              iconSvg(isSaved ? "bookmark-fill" : "bookmark", "w-3.5 h-3.5") +
              '<span>' + (isSaved ? "Đã lưu" : "Lưu") + '</span>' +
            '</button>' +
          '</div>' +
          '<p class="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed mb-3">' + escapeHtml(it.q.question) + '</p>' +
          '<div class="space-y-2">' + optsHtml + '</div>' +
        '</div>'
      );
    }).join("");

    return (
      '<div class="space-y-6">' +
        '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-6">' +
          '<div class="lg:col-span-7 flex flex-col justify-between">' +
            '<div>' +
              '<p class="text-xs font-semibold uppercase tracking-wider text-slate-400">' + escapeHtml(res.title) + '</p>' +
              '<div class="mt-2 flex flex-wrap items-baseline gap-3">' +
                '<span class="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums">' + res.score.toFixed(2) + ' <span class="text-lg font-bold text-slate-400">/ 10</span></span>' +
                '<span class="px-2.5 py-1 rounded-lg text-xs font-bold ' + evalCls + '">' + evalLabel + ' (' + pct + '%)</span>' +
              '</div>' +
              '<div class="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold">' +
                '<span class="text-emerald-600 dark:text-emerald-400">✓ ' + res.correct + ' đúng</span>' +
                '<span class="text-rose-600 dark:text-rose-400">✕ ' + res.wrong + ' sai</span>' +
                '<span class="text-slate-500 dark:text-slate-400">○ ' + res.blank + ' bỏ trống</span>' +
                '<span class="text-slate-600 dark:text-slate-300">⏱ ' + formatDuration(res.durationSec) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="mt-5 flex flex-wrap items-center gap-2">' +
              (wrongOrBlankItems.length > 0
                ? '<button id="retry-session-wrong" type="button" class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">' +
                    iconSvg("rotate-ccw", "w-3.5 h-3.5") +
                    '<span>Làm lại ' + wrongOrBlankItems.length + ' câu sai/trống</span>' +
                  '</button>'
                : '') +
              '<button id="new-exam-btn" type="button" class="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition">' +
                iconSvg("play", "w-3.5 h-3.5") +
                '<span>Thi thử đề mới</span>' +
              '</button>' +
              '<button id="back-home-res" type="button" class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition">' +
                'Về trang chủ' +
              '</button>' +
            '</div>' +
          '</div>' +
          '<div class="lg:col-span-5 border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100 dark:border-slate-800 space-y-3">' +
            '<h4 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Phân tích theo chương</h4>' +
            chBreakdownHtml +
          '</div>' +
        '</div>' +

        '<div class="space-y-3.5">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<h3 class="text-base font-extrabold text-slate-900 dark:text-white">Xem lại chi tiết (' + filteredItems.length + ')</h3>' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              ([
                { k: "all", label: "Tất cả (" + res.items.length + ")" },
                { k: "wrong", label: "Sai / Chưa làm (" + wrongOrBlankItems.length + ")" },
                { k: "correct", label: "Đúng (" + res.correct + ")" },
                { k: "saved", label: "Đã lưu" }
              ].map(function (f) {
                const active = ui.resFilter === f.k;
                return (
                  '<button type="button" data-res-filter="' + f.k + '" class="px-3 py-1.5 rounded-xl text-xs font-semibold transition ' +
                  (active
                    ? "bg-brand-600 text-white"
                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50") +
                  '">' + f.label + '</button>'
                );
              }).join("")) +
            '</div>' +
          '</div>' +
          (detailCardsHtml || '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">Không có câu hỏi nào trong mục này.</div>') +
        '</div>' +
      '</div>'
    );
  }

  function renderCollectionView(mode) {
    const isWrong = mode === "wrong";
    const ids = isWrong ? store.wrongIds : store.savedIds;
    const allItems = ids.map(function (id) { return QUESTION_MAP[id]; }).filter(Boolean);
    const filtered = ui.colChapterFilter === 0
      ? allItems
      : allItems.filter(function (q) { return q.chapter === ui.colChapterFilter; });

    const chFilterPills = [{ id: 0, label: "Tất cả (" + allItems.length + ")" }].concat(
      CHAPTERS.map(function (c) {
        const cnt = allItems.filter(function (q) { return q.chapter === c.id; }).length;
        return { id: c.id, label: c.name + " (" + cnt + ")" };
      })
    ).map(function (p) {
      const active = ui.colChapterFilter === p.id;
      return (
        '<button type="button" data-col-ch="' + p.id + '" class="px-3 py-1.5 rounded-xl text-xs font-semibold transition ' +
        (active
          ? "bg-brand-600 text-white"
          : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800") +
        '">' + p.label + '</button>'
      );
    }).join("");

    const letters = ["A", "B", "C", "D"];
    const cardsHtml = filtered.map(function (q) {
      const ch = CHAPTER_MAP[q.chapter];
      const optsHtml = q.options.map(function (ot, oIdx) {
        const isAns = oIdx === q.answer;
        return (
          '<div class="p-3 rounded-xl border text-xs sm:text-sm flex items-start justify-between gap-2 ' +
            (isAns
              ? "border-emerald-500 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold"
              : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300") +
          '">' +
            '<span><strong>' + letters[oIdx] + '.</strong> ' + escapeHtml(ot) + '</span>' +
            (isAns ? '<span class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">✓ Đáp án</span>' : '') +
          '</div>'
        );
      }).join("");

      return (
        '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs">' +
          '<div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">' +
            '<div class="flex items-center gap-2">' +
              '<span class="px-2.5 py-0.5 rounded-md text-xs font-bold ' + ch.badgeClass + '">' + escapeHtml(ch.name) + '</span>' +
              '<span class="text-xs font-mono text-slate-400">#' + q.id + ' · ' + escapeHtml(q.code) + '</span>' +
            '</div>' +
            '<button type="button" data-col-remove="' + q.id + '" class="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition">' +
              iconSvg("trash-2", "w-3.5 h-3.5") +
              '<span>Bỏ</span>' +
            '</button>' +
          '</div>' +
          '<p class="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed mb-3">' + escapeHtml(q.question) + '</p>' +
          '<div class="space-y-2">' + optsHtml + '</div>' +
        '</div>'
      );
    }).join("");

    return (
      '<div class="space-y-5">' +
        '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">' +
          '<div class="flex items-start gap-3">' +
            '<span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ' +
              (isWrong
                ? "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400"
                : "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400") +
            '">' +
              iconSvg(isWrong ? "alert-circle" : "bookmark", "w-5 h-5") +
            '</span>' +
            '<div>' +
              '<h2 class="text-lg font-extrabold text-slate-900 dark:text-white">' +
                (isWrong ? "Tổng Hợp Câu Trả Lời Sai" : "Câu Hỏi Đã Đánh Dấu") +
                ' <span class="text-sm font-bold text-slate-400">(' + allItems.length + ')</span>' +
              '</h2>' +
              '<p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">' +
                (isWrong
                  ? "Các câu bạn chọn sai trong lúc luyện tập hoặc thi thử được tự động lưu tại đây."
                  : "Danh sách các câu hỏi quan trọng bạn đã đánh dấu để ôn tập trước kỳ thi.") +
              '</p>' +
              (isWrong
                ? '<label class="mt-2.5 inline-flex items-center gap-2 text-xs cursor-pointer select-none">' +
                    '<input id="opt-autoremove-wrong" type="checkbox" class="w-4 h-4 rounded accent-brand-600" ' + (store.settings.autoRemoveWrong ? "checked" : "") + ' />' +
                    '<span class="font-medium text-slate-700 dark:text-slate-300">Tự động xóa khỏi danh sách sai khi trả lời đúng lại</span>' +
                  '</label>'
                : '') +
            '</div>' +
          '</div>' +
          (allItems.length > 0
            ? '<div class="flex items-center gap-2 shrink-0">' +
                (filtered.length > 0
                  ? '<button id="col-practice-btn" type="button" class="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition">' +
                      iconSvg("play", "w-3.5 h-3.5") +
                      '<span>Làm lại ' + filtered.length + ' câu này</span>' +
                    '</button>'
                  : '') +
                '<button id="col-clear-btn" type="button" class="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-slate-800 text-rose-600 dark:text-rose-400 text-xs font-semibold transition">Xóa tất cả</button>' +
              '</div>'
            : '') +
        '</div>' +

        (allItems.length > 0
          ? '<div class="flex flex-wrap items-center gap-1.5">' + chFilterPills + '</div>' +
            '<div class="space-y-3">' +
              (cardsHtml || '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500">Không có câu hỏi nào thuộc chương này.</div>') +
            '</div>'
          : '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl py-12 px-6 text-center space-y-3">' +
              '<p class="text-sm font-semibold text-slate-700 dark:text-slate-300">' +
                (isWrong ? "Tuyệt vời! Hiện tại bạn chưa có câu trả lời sai nào." : "Bạn chưa lưu câu hỏi nào.") +
              '</p>' +
              '<p class="text-xs text-slate-500 dark:text-slate-400">' +
                (isWrong ? "Hãy bắt đầu luyện tập theo chương hoặc vào phòng thi thử 45 phút." : "Nhấn nút Lưu câu (hoặc phím S) trong lúc làm bài hay tra cứu để thêm vào đây.") +
              '</p>' +
              '<button type="button" data-go-home="1" class="mt-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1.5">Về trang chủ</button>' +
            '</div>') +
      '</div>'
    );
  }

  function renderBankView() {
    const qRaw = ui.bankQuery.trim();
    const qNorm = normalizeVN(qRaw);
    const idMatch = qRaw.match(/^#(\d+)$/);

    const matched = QUESTIONS.filter(function (q) {
      if (ui.bankChapter !== 0 && q.chapter !== ui.bankChapter) return false;
      if (!qNorm && !idMatch) return true;
      if (idMatch) return q.id === Number(idMatch[1]);
      if (String(q.id) === qRaw) return true;
      if (normalizeVN(q.code).indexOf(qNorm) !== -1) return true;
      if (normalizeVN(q.question).indexOf(qNorm) !== -1) return true;
      for (let i = 0; i < q.options.length; i++) {
        if (normalizeVN(q.options[i]).indexOf(qNorm) !== -1) return true;
      }
      return false;
    });

    const PER_PAGE = 30;
    const totalPages = Math.max(1, Math.ceil(matched.length / PER_PAGE));
    if (ui.bankPage > totalPages) ui.bankPage = totalPages;
    if (ui.bankPage < 1) ui.bankPage = 1;
    const pageItems = matched.slice((ui.bankPage - 1) * PER_PAGE, ui.bankPage * PER_PAGE);

    const letters = ["A", "B", "C", "D"];
    const cardsHtml = pageItems.map(function (q) {
      const ch = CHAPTER_MAP[q.chapter];
      const isSaved = store.savedIds.indexOf(q.id) !== -1;
      const optsHtml = q.options.map(function (ot, oIdx) {
        const isAns = ui.bankShowAnswer && oIdx === q.answer;
        return (
          '<div class="p-3 rounded-xl border text-xs sm:text-sm flex items-start justify-between gap-2 ' +
            (isAns
              ? "border-emerald-500 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold"
              : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300") +
          '">' +
            '<span><strong>' + letters[oIdx] + '.</strong> ' + escapeHtml(ot) + '</span>' +
            (isAns ? '<span class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">✓ Đáp án</span>' : '') +
          '</div>'
        );
      }).join("");

      return (
        '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs">' +
          '<div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">' +
            '<div class="flex items-center gap-2">' +
              '<span class="px-2.5 py-0.5 rounded-md text-xs font-bold ' + ch.badgeClass + '">' + escapeHtml(ch.name) + '</span>' +
              '<span class="text-xs font-mono text-slate-400">#' + q.id + ' · ' + escapeHtml(q.code) + '</span>' +
            '</div>' +
            '<button type="button" data-bank-save="' + q.id + '" class="px-2.5 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 transition ' +
              (isSaved
                ? "border-amber-400 bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800") +
            '">' +
              iconSvg(isSaved ? "bookmark-fill" : "bookmark", "w-3.5 h-3.5") +
              '<span>' + (isSaved ? "Đã lưu" : "Lưu") + '</span>' +
            '</button>' +
          '</div>' +
          '<p class="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed mb-3">' + escapeHtml(q.question) + '</p>' +
          '<div class="space-y-2">' + optsHtml + '</div>' +
        '</div>'
      );
    }).join("");

    const paginationHtml = matched.length > PER_PAGE ? (
      '<div class="flex items-center justify-center gap-3 pt-2">' +
        '<button id="bank-prev-page" type="button" ' + (ui.bankPage <= 1 ? "disabled" : "") + ' class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1">' +
          iconSvg("chevron-left", "w-4 h-4") + '<span>Trước</span>' +
        '</button>' +
        '<span class="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">Trang ' + ui.bankPage + ' / ' + totalPages + '</span>' +
        '<button id="bank-next-page" type="button" ' + (ui.bankPage >= totalPages ? "disabled" : "") + ' class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1">' +
          '<span>Sau</span>' + iconSvg("chevron-right", "w-4 h-4") +
        '</button>' +
      '</div>'
    ) : "";

    return (
      '<div class="space-y-4">' +
        '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">' +
          '<div class="flex flex-col md:flex-row gap-2.5">' +
            '<div class="relative flex-1">' +
              '<span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">' + iconSvg("search", "w-4 h-4") + '</span>' +
              '<input id="bank-search-input" type="text" value="' + escapeHtml(ui.bankQuery) + '" placeholder="Tìm theo từ khóa (có dấu/không dấu), #số câu (vd: #120) hoặc mã đề (vd: C1-THI-251)..." class="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-brand-500" />' +
              (ui.bankQuery
                ? '<button id="bank-clear-q" type="button" class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1">' + iconSvg("x", "w-4 h-4") + '</button>'
                : '') +
            '</div>' +
            '<select id="bank-ch-select" class="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-500">' +
              '<option value="0" ' + (ui.bankChapter === 0 ? "selected" : "") + '>Tất cả 3 chương (' + TOTAL_QUESTIONS + ' câu)</option>' +
              CHAPTERS.map(function (c) {
                return '<option value="' + c.id + '" ' + (ui.bankChapter === c.id ? "selected" : "") + '>' + escapeHtml(c.name) + ' (' + c.count + ' câu)</option>';
              }).join("") +
            '</select>' +
            '<button id="bank-toggle-ans" type="button" class="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 shrink-0 transition">' +
              iconSvg(ui.bankShowAnswer ? "eye-off" : "eye", "w-3.5 h-3.5") +
              '<span>' + (ui.bankShowAnswer ? "Ẩn đáp án đúng" : "Hiện đáp án đúng") + '</span>' +
            '</button>' +
          '</div>' +
          '<p class="text-xs text-slate-500 dark:text-slate-400">Tìm thấy <strong class="text-slate-900 dark:text-white">' + matched.length + '</strong> câu hỏi phù hợp.</p>' +
        '</div>' +

        '<div id="bank-results-list" class="space-y-3">' +
          (cardsHtml || '<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-500">Không tìm thấy câu hỏi nào khớp với từ khóa của bạn.</div>') +
        '</div>' +

        paginationHtml +
      '</div>'
    );
  }

  function renderHistoryView() {
    const chRowsHtml = CHAPTERS.map(function (ch) {
      const st = (store.stats.byChapter && store.stats.byChapter[ch.id]) || { correct: 0, total: 0 };
      const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;
      return (
        '<div class="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 space-y-2">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0">' +
              '<span class="px-2 py-0.5 rounded-md text-xs font-bold shrink-0 ' + ch.badgeClass + '">' + escapeHtml(ch.name) + '</span>' +
              '<span class="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">' + escapeHtml(ch.title) + '</span>' +
            '</div>' +
            '<span class="text-xs font-bold tabular-nums text-slate-800 dark:text-slate-200 shrink-0">' +
              (pct === null ? "—" : (st.correct + "/" + st.total + " lượt (" + pct + "%)")) +
            '</span>' +
          '</div>' +
          '<div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">' +
            '<div class="h-2 rounded-full bg-gradient-to-r ' + ch.barClass + '" style="width:' + (pct || 0) + '%"></div>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    const historyRowsHtml = store.history.map(function (h) {
      const scoreCls = h.score >= 8
        ? "text-emerald-600 dark:text-emerald-400"
        : h.score >= 5
        ? "text-amber-600 dark:text-amber-400"
        : "text-rose-600 dark:text-rose-400";
      return (
        '<tr class="text-xs">' +
          '<td class="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">' + escapeHtml(h.title) + '</td>' +
          '<td class="py-3 px-4 font-extrabold tabular-nums ' + scoreCls + '">' + Number(h.score).toFixed(2) + ' / 10</td>' +
          '<td class="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-300">' + h.correct + '/' + h.total + '</td>' +
          '<td class="py-3 px-4 tabular-nums text-slate-500 dark:text-slate-400">' + formatDuration(h.durationSec) + '</td>' +
          '<td class="py-3 px-4 text-slate-400 whitespace-nowrap">' + formatDateTime(h.timestamp) + '</td>' +
        '</tr>'
      );
    }).join("");

    return (
      '<div class="space-y-6">' +
        '<section class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3.5">' +
          '<h2 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">Độ Chính Xác Theo Từng Chương</h2>' +
          '<div class="space-y-2.5">' + chRowsHtml + '</div>' +
        '</section>' +

        '<section class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<h2 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">Lịch Sử Thi Thử &amp; Luyện Tập (' + store.history.length + ')</h2>' +
            (store.history.length > 0
              ? '<button id="clear-history-btn" type="button" class="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 transition">Xóa lịch sử</button>'
              : '') +
          '</div>' +

          (store.history.length > 0
            ? '<div class="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-xl">' +
                '<table class="w-full text-left">' +
                  '<thead class="bg-slate-50 dark:bg-slate-800/80 text-[11px] uppercase text-slate-500 dark:text-slate-400 font-bold">' +
                    '<tr>' +
                      '<th class="py-2.5 px-4">Bài làm</th>' +
                      '<th class="py-2.5 px-4">Điểm</th>' +
                      '<th class="py-2.5 px-4">Đúng</th>' +
                      '<th class="py-2.5 px-4">Thời gian</th>' +
                      '<th class="py-2.5 px-4">Ngày giờ</th>' +
                    '</tr>' +
                  '</thead>' +
                  '<tbody class="divide-y divide-slate-100 dark:divide-slate-800">' +
                    historyRowsHtml +
                  '</tbody>' +
                '</table>' +
              '</div>'
            : '<p class="py-10 text-center text-xs text-slate-400">Chưa có bài thi thử hoặc phiên nộp bài nào được ghi nhận.</p>') +
        '</section>' +
      '</div>'
    );
  }

  // Central Render
  function render(preserveBankFocus) {
    applyTheme();
    syncHeaderNav();

    const root = document.getElementById("app-root");
    if (!root) return;

    let selStart = null;
    let selEnd = null;
    if (preserveBankFocus) {
      const oldInput = document.getElementById("bank-search-input");
      if (oldInput) {
        selStart = oldInput.selectionStart;
        selEnd = oldInput.selectionEnd;
      }
    }

    if (ui.view === "home") root.innerHTML = renderHomeView();
    else if (ui.view === "quiz") root.innerHTML = renderQuizView();
    else if (ui.view === "results") root.innerHTML = renderResultsView();
    else if (ui.view === "wrong") root.innerHTML = renderCollectionView("wrong");
    else if (ui.view === "saved") root.innerHTML = renderCollectionView("saved");
    else if (ui.view === "bank") root.innerHTML = renderBankView();
    else if (ui.view === "history") root.innerHTML = renderHistoryView();

    bindViewEvents(root);

    if (preserveBankFocus) {
      const newInput = document.getElementById("bank-search-input");
      if (newInput) {
        newInput.focus();
        if (selStart !== null) {
          try { newInput.setSelectionRange(selStart, selEnd); } catch (e) {}
        }
      }
    }
  }

  // Bind Dynamic View Events
  function bindViewEvents(root) {
    // Home events
    const statWrong = document.getElementById("stat-wrong-btn");
    if (statWrong) statWrong.onclick = function () { requestNavigate("wrong"); };
    const statSaved = document.getElementById("stat-saved-btn");
    if (statSaved) statSaved.onclick = function () { requestNavigate("saved"); };
    const goBank = document.getElementById("go-bank-btn");
    if (goBank) goBank.onclick = function () { requestNavigate("bank"); };

    root.querySelectorAll("[data-exam-count]").forEach(function (btn) {
      btn.onclick = function () {
        ui.examCount = Number(btn.getAttribute("data-exam-count"));
        render();
      };
    });

    const balBtn = document.getElementById("exam-balanced-toggle");
    if (balBtn) {
      balBtn.onclick = function () {
        ui.examBalanced = !ui.examBalanced;
        render();
      };
    }

    const startExam = document.getElementById("start-exam-btn");
    if (startExam) {
      startExam.onclick = function () {
        const qs = pickExamQuestions(ui.examCount, ui.examBalanced);
        startQuizSession({
          title: "Thi thử cuối kỳ (" + ui.examCount + " câu · 45 phút)",
          modeKey: "exam",
          isExam: true,
          limitSec: 45 * 60,
          questions: qs
        });
      };
    }

    root.querySelectorAll("[data-rand-count]").forEach(function (btn) {
      btn.onclick = function () {
        ui.randCount = Number(btn.getAttribute("data-rand-count"));
        render();
      };
    });

    const startRand = document.getElementById("start-random-btn");
    if (startRand) {
      startRand.onclick = function () {
        const qs = shuffleArray(QUESTIONS).slice(0, ui.randCount);
        startQuizSession({
          title: "Luyện ngẫu nhiên (" + qs.length + " câu)",
          modeKey: "random",
          isExam: false,
          questions: qs
        });
      };
    }

    const quickWrong = document.getElementById("quick-wrong-btn");
    if (quickWrong) {
      quickWrong.onclick = function () {
        const qs = store.wrongIds.map(function (id) { return QUESTION_MAP[id]; }).filter(Boolean);
        if (!qs.length) return;
        startQuizSession({
          title: "Ôn tập câu sai (" + qs.length + " câu)",
          modeKey: "wrong",
          isExam: false,
          questions: shuffleArray(qs)
        });
      };
    }

    // Settings checkboxes
    const optShuffle = document.getElementById("opt-shuffle");
    if (optShuffle) {
      optShuffle.onchange = function () {
        store.settings.shuffleOptions = !!optShuffle.checked;
        saveState();
      };
    }
    const optInstant = document.getElementById("opt-instant");
    if (optInstant) {
      optInstant.onchange = function () {
        store.settings.instantFeedback = !!optInstant.checked;
        saveState();
      };
    }
    const optAutonext = document.getElementById("opt-autonext");
    if (optAutonext) {
      optAutonext.onchange = function () {
        store.settings.autoNext = !!optAutonext.checked;
        saveState();
      };
    }
    const optAutoremove = document.getElementById("opt-autoremove-wrong");
    if (optAutoremove) {
      optAutoremove.onchange = function () {
        store.settings.autoRemoveWrong = !!optAutoremove.checked;
        saveState();
      };
    }

    // Backup / Restore / Reset
    const exportBtn = document.getElementById("export-data-btn");
    if (exportBtn) {
      exportBtn.onclick = function () {
        const dateStr = new Date().toISOString().slice(0, 10);
        const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "lsd_362_progress_" + dateStr + ".json";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast("Đã tải xuống file sao lưu tiến độ!", "emerald");
      };
    }

    const importBtn = document.getElementById("import-data-btn");
    if (importBtn) {
      importBtn.onclick = function () {
        const inp = document.getElementById("import-file-input");
        if (inp) {
          inp.value = "";
          inp.click();
        }
      };
    }

    const resetBtn = document.getElementById("reset-all-btn");
    if (resetBtn) {
      resetBtn.onclick = function () {
        openConfirmModal({
          tone: "danger",
          icon: "alert-triangle",
          title: "Đặt lại toàn bộ tiến độ?",
          body: "Toàn bộ tiến độ nắm vững, danh sách câu sai, câu đã lưu và lịch sử làm bài sẽ bị xóa vĩnh viễn. Bạn có thể bấm Sao lưu trước khi xóa.",
          cancelText: "Hủy",
          confirmText: "Xóa tiến độ",
          onConfirm: function () {
            const curTheme = store.theme;
            store = defaultPersistedState();
            store.theme = curTheme;
            saveState();
            render();
            showToast("Đã đặt lại toàn bộ tiến độ học tập", "rose");
          }
        });
      };
    }

    // Chapter buttons
    root.querySelectorAll("[data-action]").forEach(function (btn) {
      btn.onclick = function () {
        const act = btn.getAttribute("data-action");
        const chId = Number(btn.getAttribute("data-ch"));
        const ch = CHAPTER_MAP[chId];
        if (!ch) return;
        if (act === "ch-seq") {
          const qs = QUESTIONS.filter(function (q) { return q.chapter === chId; });
          startQuizSession({
            title: ch.name + " (Tuần tự)",
            modeKey: "ch-seq",
            isExam: false,
            questions: qs
          });
        } else if (act === "ch-rand") {
          const qs = shuffleArray(QUESTIONS.filter(function (q) { return q.chapter === chId; }));
          startQuizSession({
            title: ch.name + " (Trộn câu)",
            modeKey: "ch-rand",
            isExam: false,
            questions: qs
          });
        } else if (act === "ch-wrong") {
          const qs = store.wrongIds
            .map(function (id) { return QUESTION_MAP[id]; })
            .filter(function (q) { return q && q.chapter === chId; });
          if (qs.length) {
            startQuizSession({
              title: ch.name + " (Ôn " + qs.length + " câu sai)",
              modeKey: "ch-wrong",
              isExam: false,
              questions: shuffleArray(qs)
            });
          }
        }
      };
    });

    // Quiz events
    const exitBtn = document.getElementById("quiz-exit-btn");
    if (exitBtn) exitBtn.onclick = function () { requestNavigate("home"); };

    const mobGridBtn = document.getElementById("mobile-grid-toggle");
    if (mobGridBtn && ui.session) {
      mobGridBtn.onclick = function () {
        ui.session.mobileGridOpen = !ui.session.mobileGridOpen;
        render();
      };
    }

    const submitBtn = document.getElementById("quiz-submit-btn");
    if (submitBtn && ui.session) {
      submitBtn.onclick = function () {
        const unanswered = ui.session.items.filter(function (x) { return x.choice === null; }).length;
        openConfirmModal({
          tone: unanswered > 0 ? "danger" : "info",
          icon: unanswered > 0 ? "alert-circle" : "check-circle-2",
          title: "Nộp bài và chấm điểm?",
          body: unanswered > 0
            ? ("Bạn còn " + unanswered + " câu chưa trả lời. Các câu bỏ trống sẽ không được tính điểm.")
            : "Bạn đã hoàn thành tất cả các câu hỏi. Xác nhận nộp bài và xem kết quả?",
          cancelText: "Kiểm tra lại",
          confirmText: "Nộp bài ngay",
          onConfirm: function () {
            finalizeSession();
          }
        });
      };
    }

    root.querySelectorAll("[data-opt-idx]").forEach(function (btn) {
      btn.onclick = function () {
        selectOption(Number(btn.getAttribute("data-opt-idx")));
      };
    });

    const prevBtn = document.getElementById("btn-prev-q");
    if (prevBtn && ui.session) {
      prevBtn.onclick = function () {
        if (ui.session.currentIndex > 0) {
          ui.session.currentIndex -= 1;
          render();
        }
      };
    }

    const nextBtn = document.getElementById("btn-next-q");
    if (nextBtn && ui.session) {
      nextBtn.onclick = function () {
        if (ui.session.currentIndex < ui.session.items.length - 1) {
          ui.session.currentIndex += 1;
          render();
        }
      };
    }

    const flagBtn = document.getElementById("btn-flag-q");
    if (flagBtn && ui.session) {
      flagBtn.onclick = function () {
        const it = ui.session.items[ui.session.currentIndex];
        if (it) {
          it.flagged = !it.flagged;
          render();
        }
      };
    }

    const saveBtn = document.getElementById("btn-save-q");
    if (saveBtn && ui.session) {
      saveBtn.onclick = function () {
        const it = ui.session.items[ui.session.currentIndex];
        if (it) {
          toggleBookmark(it.q.id, false);
          render();
        }
      };
    }

    root.querySelectorAll("[data-nav-filter]").forEach(function (btn) {
      btn.onclick = function () {
        if (!ui.session) return;
        ui.session.navFilter = btn.getAttribute("data-nav-filter");
        render();
      };
    });

    root.querySelectorAll("[data-jump-idx]").forEach(function (btn) {
      btn.onclick = function () {
        if (!ui.session) return;
        ui.session.currentIndex = Number(btn.getAttribute("data-jump-idx"));
        ui.session.mobileGridOpen = false;
        render();
      };
    });

    // Results events
    const retryWrongBtn = document.getElementById("retry-session-wrong");
    if (retryWrongBtn && ui.lastResult) {
      retryWrongBtn.onclick = function () {
        const qs = ui.lastResult.items
          .filter(function (it) { return !it.isCorrect; })
          .map(function (it) { return it.q; });
        if (!qs.length) return;
        startQuizSession({
          title: "Làm lại câu sai (" + qs.length + " câu)",
          modeKey: "retry-wrong",
          isExam: false,
          questions: shuffleArray(qs)
        });
      };
    }

    const newExamBtn = document.getElementById("new-exam-btn");
    if (newExamBtn) {
      newExamBtn.onclick = function () {
        const qs = pickExamQuestions(ui.examCount, ui.examBalanced);
        startQuizSession({
          title: "Thi thử cuối kỳ (" + ui.examCount + " câu · 45 phút)",
          modeKey: "exam",
          isExam: true,
          limitSec: 45 * 60,
          questions: qs
        });
      };
    }

    const backHomeRes = document.getElementById("back-home-res");
    if (backHomeRes) backHomeRes.onclick = function () { requestNavigate("home"); };

    root.querySelectorAll("[data-res-filter]").forEach(function (btn) {
      btn.onclick = function () {
        ui.resFilter = btn.getAttribute("data-res-filter");
        render();
      };
    });

    root.querySelectorAll("[data-res-save]").forEach(function (btn) {
      btn.onclick = function () {
        toggleBookmark(Number(btn.getAttribute("data-res-save")), false);
        render();
      };
    });

    // Collection (wrong / saved) events
    root.querySelectorAll("[data-col-ch]").forEach(function (btn) {
      btn.onclick = function () {
        ui.colChapterFilter = Number(btn.getAttribute("data-col-ch"));
        render();
      };
    });

    root.querySelectorAll("[data-col-remove]").forEach(function (btn) {
      btn.onclick = function () {
        const qid = Number(btn.getAttribute("data-col-remove"));
        if (ui.view === "wrong") removeItem(store.wrongIds, qid);
        else removeItem(store.savedIds, qid);
        saveState();
        render();
      };
    });

    const colPractice = document.getElementById("col-practice-btn");
    if (colPractice) {
      colPractice.onclick = function () {
        const isWrong = ui.view === "wrong";
        const ids = isWrong ? store.wrongIds : store.savedIds;
        let qs = ids.map(function (id) { return QUESTION_MAP[id]; }).filter(Boolean);
        if (ui.colChapterFilter !== 0) {
          qs = qs.filter(function (q) { return q.chapter === ui.colChapterFilter; });
        }
        if (!qs.length) return;
        startQuizSession({
          title: (isWrong ? "Ôn câu sai" : "Ôn câu đã lưu") + " (" + qs.length + " câu)",
          modeKey: isWrong ? "wrong" : "saved",
          isExam: false,
          questions: shuffleArray(qs)
        });
      };
    }

    const colClear = document.getElementById("col-clear-btn");
    if (colClear) {
      colClear.onclick = function () {
        const isWrong = ui.view === "wrong";
        openConfirmModal({
          tone: "danger",
          icon: "trash-2",
          title: isWrong ? "Xóa toàn bộ danh sách câu sai?" : "Xóa toàn bộ câu đã lưu?",
          body: "Thao tác này sẽ xóa toàn bộ danh sách hiện tại và không thể hoàn tác.",
          cancelText: "Hủy",
          confirmText: "Xóa tất cả",
          onConfirm: function () {
            if (isWrong) store.wrongIds = [];
            else store.savedIds = [];
            saveState();
            render();
            showToast("Đã xóa danh sách", "slate");
          }
        });
      };
    }

    root.querySelectorAll("[data-go-home]").forEach(function (btn) {
      btn.onclick = function () { requestNavigate("home"); };
    });

    // Bank search events
    const bankInput = document.getElementById("bank-search-input");
    if (bankInput) {
      bankInput.oninput = function () {
        ui.bankQuery = bankInput.value;
        ui.bankPage = 1;
        render(true);
      };
    }
    const bankClear = document.getElementById("bank-clear-q");
    if (bankClear) {
      bankClear.onclick = function () {
        ui.bankQuery = "";
        ui.bankPage = 1;
        render(true);
      };
    }
    const bankSelect = document.getElementById("bank-ch-select");
    if (bankSelect) {
      bankSelect.onchange = function () {
        ui.bankChapter = Number(bankSelect.value);
        ui.bankPage = 1;
        render();
      };
    }
    const bankToggleAns = document.getElementById("bank-toggle-ans");
    if (bankToggleAns) {
      bankToggleAns.onclick = function () {
        ui.bankShowAnswer = !ui.bankShowAnswer;
        render();
      };
    }
    root.querySelectorAll("[data-bank-save]").forEach(function (btn) {
      btn.onclick = function () {
        toggleBookmark(Number(btn.getAttribute("data-bank-save")), false);
        render();
      };
    });
    const bankPrev = document.getElementById("bank-prev-page");
    if (bankPrev) {
      bankPrev.onclick = function () {
        if (ui.bankPage > 1) {
          ui.bankPage -= 1;
          render();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      };
    }
    const bankNext = document.getElementById("bank-next-page");
    if (bankNext) {
      bankNext.onclick = function () {
        ui.bankPage += 1;
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    }

    // History clear
    const clearHist = document.getElementById("clear-history-btn");
    if (clearHist) {
      clearHist.onclick = function () {
        openConfirmModal({
          tone: "danger",
          icon: "trash-2",
          title: "Xóa lịch sử làm bài?",
          body: "Toàn bộ bảng lịch sử thi thử & luyện tập sẽ bị xóa (tiến độ câu hỏi nắm vững vẫn được giữ nguyên).",
          cancelText: "Hủy",
          confirmText: "Xóa lịch sử",
          onConfirm: function () {
            store.history = [];
            saveState();
            render();
            showToast("Đã xóa lịch sử làm bài", "slate");
          }
        });
      };
    }
  }

  // Global Header & Keyboard Events
  function initGlobalEvents() {
    hydrateStaticIcons(document);

    const homeBtn = document.getElementById("brand-home-btn");
    if (homeBtn) homeBtn.onclick = function () { requestNavigate("home"); };

    document.querySelectorAll("[data-nav]").forEach(function (btn) {
      btn.onclick = function () {
        requestNavigate(btn.getAttribute("data-nav"));
      };
    });

    const themeBtn = document.getElementById("theme-toggle-btn");
    if (themeBtn) {
      themeBtn.onclick = function () {
        store.theme = store.theme === "dark" ? "light" : "dark";
        saveState();
        applyTheme();
      };
    }

    const mobBtn = document.getElementById("mobile-menu-btn");
    if (mobBtn) {
      mobBtn.onclick = function () {
        ui.mobileMenuOpen = !ui.mobileMenuOpen;
        syncHeaderNav();
      };
    }

    const fileInp = document.getElementById("import-file-input");
    if (fileInp) {
      fileInp.onchange = function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const parsed = JSON.parse(String(reader.result || ""));
            if (!parsed || typeof parsed !== "object" || (!Array.isArray(parsed.masteredIds) && !parsed.stats)) {
              showToast("File sao lưu không hợp lệ!", "rose");
              return;
            }
            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
            store = loadState();
            render();
            showToast("Đã khôi phục dữ liệu tiến độ thành công!", "emerald");
          } catch (err) {
            showToast("Không thể đọc file JSON sao lưu!", "rose");
          }
        };
        reader.readAsText(file, "utf-8");
      };
    }

    document.addEventListener("keydown", function (e) {
      if (activeModalClose) {
        if (e.key === "Escape") {
          e.preventDefault();
          activeModalClose();
        }
        return;
      }
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (ui.view !== "quiz" || !ui.session) return;
      const sess = ui.session;

      if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        e.preventDefault();
        selectOption(Number(e.key) - 1);
      } else if (e.key === "ArrowLeft") {
        if (sess.currentIndex > 0) {
          e.preventDefault();
          sess.currentIndex -= 1;
          render();
        }
      } else if (e.key === "ArrowRight") {
        if (sess.currentIndex < sess.items.length - 1) {
          e.preventDefault();
          sess.currentIndex += 1;
          render();
        }
      } else if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        const it = sess.items[sess.currentIndex];
        if (it) {
          toggleBookmark(it.q.id, false);
          render();
        }
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        const it = sess.items[sess.currentIndex];
        if (it) {
          it.flagged = !it.flagged;
          render();
        }
      }
    });
  }

  initGlobalEvents();
  render();})();
