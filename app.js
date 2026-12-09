const STORAGE_KEY = "three_minute_diary_v1";
const PIN_STORAGE_KEY = "three_minute_diary_pin_v1";
const PREFS_STORAGE_KEY = "three_minute_diary_prefs_v1";

// localStorage 안전 래퍼 (일반 브라우저에서는 localStorage에 영구 저장)
const memoryFallback = {};
const safeStorage = {
  getItem(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return Object.prototype.hasOwnProperty.call(memoryFallback, key)
        ? memoryFallback[key]
        : null;
    }
  },
  setItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      memoryFallback[key] = String(value);
    }
  },
  removeItem(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (e) {
      delete memoryFallback[key];
    }
  },
};

const MOODS = {
  calm: { emoji: "🌿", label: "평온" },
  joy: { emoji: "😊", label: "기쁨" },
  excited: { emoji: "🤩", label: "신남" },
  tired: { emoji: "🥱", label: "피곤" },
  anxious: { emoji: "🌧️", label: "걱정" },
  sad: { emoji: "💧", label: "우울" },
};

const LEGACY_MOOD_MAP = {
  happy: "joy",
  grateful: "excited",
};

const VALID_ACCENTS = ["sage", "slate", "terracotta", "lavender", "sand"];
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// DOM 참조
const appContainer = document.getElementById("appContainer");
const themeToggleBtn = document.getElementById("themeToggleBtn");
const swatchButtons = document.querySelectorAll(".swatch-btn");

const setupPinBtn = document.getElementById("setupPinBtn");
const lockNowBtn = document.getElementById("lockNowBtn");
const changePinBtn = document.getElementById("changePinBtn");
const removePinBtn = document.getElementById("removePinBtn");

const lockScreen = document.getElementById("lockScreen");
const lockTitle = document.getElementById("lockTitle");
const lockDesc = document.getElementById("lockDesc");
const pinDotsContainer = document.getElementById("pinDots");
const pinDots = document.querySelectorAll(".pin-dot");
const keypad = document.getElementById("keypad");
const pinCancelBtn = document.getElementById("pinCancelBtn");
const pinEmptySlot = document.getElementById("pinEmptySlot");
const forgotPinBtn = document.getElementById("forgotPinBtn");

const confirmModal = document.getElementById("confirmModal");
const modalTitle = document.getElementById("modalTitle");
const modalMessage = document.getElementById("modalMessage");
const modalCancelBtn = document.getElementById("modalCancelBtn");
const modalConfirmBtn = document.getElementById("modalConfirmBtn");

const datePicker = document.getElementById("datePicker");
const dateDisplay = document.getElementById("dateDisplay");
const todayBtn = document.getElementById("todayBtn");
const moodSelector = document.getElementById("moodSelector");
const moodButtons = document.querySelectorAll(".mood-btn");
const diaryContent = document.getElementById("diaryContent");
const charCount = document.getElementById("charCount");
const saveStatus = document.getElementById("saveStatus");
const deleteBtn = document.getElementById("deleteBtn");
const saveBtn = document.getElementById("saveBtn");

const listViewTab = document.getElementById("listViewTab");
const calendarViewTab = document.getElementById("calendarViewTab");
const listViewSection = document.getElementById("listViewSection");
const calendarViewSection = document.getElementById("calendarViewSection");
const totalCount = document.getElementById("totalCount");

const searchInput = document.getElementById("searchInput");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const moodFilterBar = document.getElementById("moodFilterBar");
const diaryList = document.getElementById("diaryList");

const prevMonthBtn = document.getElementById("prevMonthBtn");
const nextMonthBtn = document.getElementById("nextMonthBtn");
const currentMonthBtn = document.getElementById("currentMonthBtn");
const calendarTitle = document.getElementById("calendarTitle");
const calendarGrid = document.getElementById("calendarGrid");

// 상태 변수
let prefs = loadPrefs();
let entries = loadEntries();
let savedPin = loadPin();
let selectedDate = getTodayString();
let selectedMood = "calm";
let searchKeyword = "";
let moodFilter = "all";
let currentCalendarYear = new Date().getFullYear();
let currentCalendarMonth = new Date().getMonth();
let autoSaveTimer = null;

// PIN 상태
let pinMode = "unlock"; // "unlock" | "setup-new" | "setup-confirm" | "verify-for-change" | "verify-for-remove"
let pinBuffer = "";
let tempNewPin = "";

// 커스텀 모달 콜백
let pendingModalAction = null;

function init() {
  applyPrefs();
  bindEvents();
  updatePinHeaderControls();
  selectDate(selectedDate, false);
  renderArchive();

  if (savedPin) {
    openPinOverlay("unlock");
  } else {
    appContainer.hidden = false;
    lockScreen.hidden = true;
  }
}

// 테마 및 포인트 색상 관리
function loadPrefs() {
  try {
    const raw = safeStorage.getItem(PREFS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      theme: parsed.theme === "dark" ? "dark" : "light",
      accent: VALID_ACCENTS.includes(parsed.accent) ? parsed.accent : "sage",
    };
  } catch (e) {
    return { theme: "light", accent: "sage" };
  }
}

function persistPrefs() {
  safeStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
}

function applyPrefs() {
  document.documentElement.setAttribute("data-theme", prefs.theme);
  document.documentElement.setAttribute("data-accent", prefs.accent);

  const isDark = prefs.theme === "dark";
  themeToggleBtn.textContent = isDark ? "☀️" : "🌙";
  themeToggleBtn.setAttribute(
    "aria-label",
    isDark ? "라이트 테마로 전환" : "다크 테마로 전환",
  );
  themeToggleBtn.setAttribute(
    "title",
    isDark ? "라이트 테마로 전환" : "다크 테마로 전환",
  );

  swatchButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.accent === prefs.accent);
  });
}

// 날짜 유틸리티
function getTodayString() {
  return formatDateKey(new Date());
}

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatKoreanDate(dateStr) {
  const date = parseDateKey(dateStr);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const weekday = WEEKDAYS[date.getDay()];
  const todayMark = dateStr === getTodayString() ? " · 오늘" : "";
  return `${year}년 ${month}월 ${day}일 (${weekday})${todayMark}`;
}

function formatTimeNow() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function normalizeMood(moodKey) {
  const mapped = LEGACY_MOOD_MAP[moodKey] || moodKey;
  return MOODS[mapped] ? mapped : "calm";
}

// 일기 데이터 입출력
function loadEntries() {
  try {
    const raw = safeStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    Object.keys(parsed).forEach((dateKey) => {
      if (parsed[dateKey]) {
        parsed[dateKey].mood = normalizeMood(parsed[dateKey].mood);
      }
    });
    return parsed;
  } catch (e) {
    return {};
  }
}

function persistEntries() {
  safeStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

// PIN 데이터 입출력
function loadPin() {
  const raw = safeStorage.getItem(PIN_STORAGE_KEY);
  return raw && /^\d{4}$/.test(raw) ? raw : "";
}

function persistPin(pin) {
  savedPin = pin;
  if (pin) {
    safeStorage.setItem(PIN_STORAGE_KEY, pin);
  } else {
    safeStorage.removeItem(PIN_STORAGE_KEY);
  }
  updatePinHeaderControls();
}

function updatePinHeaderControls() {
  const hasPin = Boolean(savedPin);
  setupPinBtn.hidden = hasPin;
  lockNowBtn.hidden = !hasPin;
  changePinBtn.hidden = !hasPin;
  removePinBtn.hidden = !hasPin;
}

// PIN 잠금 화면 제어
function openPinOverlay(mode) {
  pinMode = mode;
  pinBuffer = "";
  tempNewPin = "";
  updatePinDots();
  lockDesc.classList.remove("error");

  const isUnlockOnly = mode === "unlock";
  appContainer.hidden = isUnlockOnly;
  lockScreen.hidden = false;

  pinCancelBtn.hidden = isUnlockOnly;
  pinEmptySlot.hidden = !isUnlockOnly;
  forgotPinBtn.hidden = !isUnlockOnly;

  if (mode === "unlock") {
    lockTitle.textContent = "일기 잠금 해제";
    lockDesc.textContent = "4자리 비밀번호를 입력해주세요.";
  } else if (mode === "setup-new") {
    lockTitle.textContent = "새 PIN 설정";
    lockDesc.textContent = "사용할 4자리 숫자를 입력해주세요.";
  } else if (mode === "verify-for-change") {
    lockTitle.textContent = "현재 PIN 확인";
    lockDesc.textContent = "변경을 위해 현재 4자리 비밀번호를 입력해주세요.";
  } else if (mode === "verify-for-remove") {
    lockTitle.textContent = "잠금 해제 확인";
    lockDesc.textContent = "잠금을 끄려면 현재 4자리 비밀번호를 입력해주세요.";
  }
}

function closePinOverlay() {
  pinBuffer = "";
  tempNewPin = "";
  updatePinDots();
  lockScreen.hidden = true;
  appContainer.hidden = false;
}

function updatePinDots() {
  pinDots.forEach((dot, idx) => {
    dot.classList.toggle("filled", idx < pinBuffer.length);
  });
}

function triggerPinError(message) {
  lockDesc.textContent = message;
  lockDesc.classList.add("error");
  pinDotsContainer.classList.remove("shake");
  void pinDotsContainer.offsetWidth;
  pinDotsContainer.classList.add("shake");
  pinBuffer = "";
  setTimeout(() => {
    updatePinDots();
  }, 220);
}

function handlePinKey(key) {
  if (lockScreen.hidden || !confirmModal.hidden) return;

  if (key === "back") {
    if (pinBuffer.length > 0) {
      pinBuffer = pinBuffer.slice(0, -1);
      updatePinDots();
    }
    return;
  }

  if (!/^\d$/.test(key) || pinBuffer.length >= 4) return;

  pinBuffer += key;
  updatePinDots();

  if (pinBuffer.length === 4) {
    setTimeout(evaluatePinInput, 120);
  }
}

function evaluatePinInput() {
  if (pinMode === "unlock") {
    if (pinBuffer === savedPin) {
      closePinOverlay();
    } else {
      triggerPinError("비밀번호가 일치하지 않습니다. 다시 시도해주세요.");
    }
    return;
  }

  if (pinMode === "setup-new") {
    tempNewPin = pinBuffer;
    pinBuffer = "";
    updatePinDots();
    pinMode = "setup-confirm";
    lockTitle.textContent = "PIN 한 번 더 입력";
    lockDesc.classList.remove("error");
    lockDesc.textContent = "확인을 위해 같은 4자리 숫자를 입력해주세요.";
    return;
  }

  if (pinMode === "setup-confirm") {
    if (pinBuffer === tempNewPin) {
      persistPin(pinBuffer);
      closePinOverlay();
      setStatus("4자리 PIN 잠금이 설정되었습니다.", true);
    } else {
      pinMode = "setup-new";
      tempNewPin = "";
      lockTitle.textContent = "새 PIN 설정";
      triggerPinError("일치하지 않습니다. 새 4자리를 처음부터 입력해주세요.");
    }
    return;
  }

  if (pinMode === "verify-for-change") {
    if (pinBuffer === savedPin) {
      openPinOverlay("setup-new");
    } else {
      triggerPinError("현재 비밀번호가 올바르지 않습니다.");
    }
    return;
  }

  if (pinMode === "verify-for-remove") {
    if (pinBuffer === savedPin) {
      persistPin("");
      closePinOverlay();
      setStatus("PIN 잠금이 해제되었습니다.", true);
    } else {
      triggerPinError("현재 비밀번호가 올바르지 않습니다.");
    }
  }
}

// 커스텀 확인 모달
function showConfirmModal(title, message, confirmLabel, onConfirm) {
  modalTitle.textContent = title;
  modalMessage.textContent = message;
  modalConfirmBtn.textContent = confirmLabel;
  pendingModalAction = onConfirm;
  confirmModal.hidden = false;
}

function closeConfirmModal() {
  confirmModal.hidden = true;
  pendingModalAction = null;
}

// 날짜 선택 및 에디터 로드
function selectDate(dateStr, scrollToEditor = true) {
  if (!dateStr) return;
  clearTimeout(autoSaveTimer);

  selectedDate = dateStr;
  datePicker.value = dateStr;
  dateDisplay.textContent = formatKoreanDate(dateStr);
  todayBtn.hidden = dateStr === getTodayString();

  const parsed = parseDateKey(dateStr);
  currentCalendarYear = parsed.getFullYear();
  currentCalendarMonth = parsed.getMonth();

  const existing = entries[dateStr];
  if (existing) {
    setMood(existing.mood);
    diaryContent.value = existing.content || "";
    deleteBtn.hidden = false;
    setStatus("작성된 일기를 불러왔습니다.", true);
  } else {
    setMood("calm");
    diaryContent.value = "";
    deleteBtn.hidden = true;
    setStatus("자동 저장 대기 중", false);
  }

  updateCharCount();
  renderArchive();

  if (scrollToEditor && window.innerWidth <= 840) {
    document
      .querySelector(".editor-section")
      .scrollIntoView({ behavior: "smooth" });
  }
}

function setMood(moodKey) {
  selectedMood = normalizeMood(moodKey);
  moodButtons.forEach((btn) => {
    const isActive = btn.dataset.mood === selectedMood;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-checked", String(isActive));
  });
}

function updateCharCount() {
  charCount.textContent = `${diaryContent.value.length}자`;
}

function setStatus(message, isSaved) {
  saveStatus.textContent = message;
  saveStatus.classList.toggle("saved", isSaved);
}

// 디바운스 자동 저장
function scheduleAutoSave() {
  clearTimeout(autoSaveTimer);
  setStatus("입력 중...", false);

  autoSaveTimer = setTimeout(() => {
    const trimmed = diaryContent.value.trim();

    if (!trimmed && !entries[selectedDate]) {
      setStatus("내용을 입력하면 자동 저장됩니다.", false);
      return;
    }

    if (!trimmed && entries[selectedDate]) {
      setStatus("내용이 비어 있어 자동 저장을 보류했습니다.", false);
      return;
    }

    saveCurrentEntry(true);
  }, 800);
}

function saveCurrentEntry(isAuto = false) {
  clearTimeout(autoSaveTimer);
  const content = diaryContent.value;

  if (!content.trim()) {
    setStatus("저장할 일기 내용을 먼저 입력해주세요.", false);
    diaryContent.focus();
    return;
  }

  entries[selectedDate] = {
    date: selectedDate,
    mood: selectedMood,
    content: content,
    updatedAt: new Date().toISOString(),
  };

  persistEntries();
  deleteBtn.hidden = false;
  setStatus(
    isAuto
      ? `자동 저장됨 · ${formatTimeNow()}`
      : `저장 완료 · ${formatTimeNow()}`,
    true,
  );
  renderArchive();
}

function requestDeleteEntry(dateStr) {
  if (!entries[dateStr]) return;

  showConfirmModal(
    "일기 삭제",
    `${formatKoreanDate(dateStr)}의 일기를 삭제할까요? 삭제 후에는 되돌릴 수 없습니다.`,
    "삭제하기",
    () => {
      clearTimeout(autoSaveTimer);
      delete entries[dateStr];
      persistEntries();

      if (dateStr === selectedDate) {
        diaryContent.value = "";
        setMood("calm");
        deleteBtn.hidden = true;
        updateCharCount();
        setStatus("일기가 삭제되었습니다.", false);
      }

      renderArchive();
    },
  );
}

// 기록 영역 렌더링
function renderArchive() {
  const allKeys = Object.keys(entries);
  totalCount.textContent = `총 ${allKeys.length}편`;
  renderDiaryList();
  renderCalendar();
}

function renderDiaryList() {
  const today = getTodayString();
  const keyword = searchKeyword.trim().toLowerCase();

  const sortedEntries = Object.values(entries)
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((entry) => {
      const entryMood = normalizeMood(entry.mood);
      const matchesMood = moodFilter === "all" || entryMood === moodFilter;
      const matchesKeyword =
        !keyword || entry.content.toLowerCase().includes(keyword);
      return matchesMood && matchesKeyword;
    });

  if (sortedEntries.length === 0) {
    const emptyMsg =
      Object.keys(entries).length === 0
        ? "아직 작성된 일기가 없어요. 오늘의 첫 3분 일기를 남겨보세요."
        : "검색어나 필터 조건에 맞는 일기가 없습니다.";
    diaryList.innerHTML = `<div class="empty-state">${emptyMsg}</div>`;
    return;
  }

  diaryList.innerHTML = sortedEntries
    .map((entry) => {
      const moodInfo = MOODS[normalizeMood(entry.mood)];
      const isSelected = entry.date === selectedDate;
      const isToday = entry.date === today;

      return `
        <article class="diary-item ${isSelected ? "selected" : ""}" data-date="${entry.date}">
          <div class="diary-item-top">
            <div class="diary-item-meta">
              <span class="diary-item-date">${formatKoreanDate(entry.date)}</span>
              ${isToday ? '<span class="today-badge">오늘</span>' : ""}
              <span class="diary-item-mood">${moodInfo.emoji} ${moodInfo.label}</span>
            </div>
            <button
              type="button"
              class="item-delete-btn"
              data-delete-date="${entry.date}"
              aria-label="${entry.date} 일기 삭제"
            >
              삭제
            </button>
          </div>
          <p class="diary-item-preview">${escapeHTML(entry.content)}</p>
        </article>
      `;
    })
    .join("");
}

function renderCalendar() {
  calendarTitle.textContent = `${currentCalendarYear}년 ${currentCalendarMonth + 1}월`;

  const firstDayOfMonth = new Date(
    currentCalendarYear,
    currentCalendarMonth,
    1,
  ).getDay();
  const daysInMonth = new Date(
    currentCalendarYear,
    currentCalendarMonth + 1,
    0,
  ).getDate();
  const today = getTodayString();

  const cells = [];

  for (let i = 0; i < firstDayOfMonth; i++) {
    cells.push('<div class="cal-cell empty" aria-hidden="true"></div>');
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const monthStr = String(currentCalendarMonth + 1).padStart(2, "0");
    const dayStr = String(day).padStart(2, "0");
    const dateKey = `${currentCalendarYear}-${monthStr}-${dayStr}`;

    const hasEntry = Boolean(entries[dateKey]);
    const isToday = dateKey === today;
    const isSelected = dateKey === selectedDate;

    const classes = ["cal-cell"];
    if (hasEntry) classes.push("has-entry");
    if (isToday) classes.push("today");
    if (isSelected) classes.push("selected");

    cells.push(`
      <button
        type="button"
        class="${classes.join(" ")}"
        data-cal-date="${dateKey}"
        aria-label="${dateKey}${hasEntry ? " (일기 있음)" : ""}"
      >
        <span>${day}</span>
        ${hasEntry ? '<span class="cal-dot" aria-hidden="true"></span>' : ""}
      </button>
    `);
  }

  calendarGrid.innerHTML = cells.join("");
}

function escapeHTML(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function switchTab(tabName) {
  const isList = tabName === "list";

  listViewTab.classList.toggle("active", isList);
  listViewTab.setAttribute("aria-selected", String(isList));
  listViewSection.hidden = !isList;

  calendarViewTab.classList.toggle("active", !isList);
  calendarViewTab.setAttribute("aria-selected", String(!isList));
  calendarViewSection.hidden = isList;
}

// 이벤트 바인딩
function bindEvents() {
  // 다크/라이트 테마 토글
  themeToggleBtn.addEventListener("click", () => {
    prefs.theme = prefs.theme === "dark" ? "light" : "dark";
    persistPrefs();
    applyPrefs();
  });

  // 포인트 색상 팔레트 선택
  swatchButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const accent = btn.dataset.accent;
      if (!VALID_ACCENTS.includes(accent)) return;
      prefs.accent = accent;
      persistPrefs();
      applyPrefs();
    });
  });

  // PIN 잠금 컨트롤
  setupPinBtn.addEventListener("click", () => openPinOverlay("setup-new"));
  lockNowBtn.addEventListener("click", () => openPinOverlay("unlock"));
  changePinBtn.addEventListener("click", () =>
    openPinOverlay("verify-for-change"),
  );
  removePinBtn.addEventListener("click", () =>
    openPinOverlay("verify-for-remove"),
  );

  pinCancelBtn.addEventListener("click", closePinOverlay);

  keypad.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-key]");
    if (!btn) return;
    handlePinKey(btn.dataset.key);
  });

  document.addEventListener("keydown", (e) => {
    if (!confirmModal.hidden) {
      if (e.key === "Escape") closeConfirmModal();
      return;
    }
    if (lockScreen.hidden) return;
    if (e.key >= "0" && e.key <= "9") {
      handlePinKey(e.key);
    } else if (e.key === "Backspace") {
      handlePinKey("back");
    } else if (e.key === "Escape" && pinMode !== "unlock") {
      closePinOverlay();
    }
  });

  forgotPinBtn.addEventListener("click", () => {
    showConfirmModal(
      "비밀번호 및 데이터 초기화",
      "비밀번호를 초기화하면 기존에 저장된 모든 일기와 잠금 설정이 함께 삭제됩니다. 계속할까요?",
      "초기화하기",
      () => {
        clearTimeout(autoSaveTimer);
        entries = {};
        persistEntries();
        persistPin("");
        closePinOverlay();
        selectDate(getTodayString(), false);
        renderArchive();
        setStatus("비밀번호와 데이터가 초기화되었습니다.", false);
      },
    );
  });

  // 커스텀 확인 모달 버튼
  modalCancelBtn.addEventListener("click", closeConfirmModal);
  modalConfirmBtn.addEventListener("click", () => {
    const action = pendingModalAction;
    closeConfirmModal();
    if (typeof action === "function") action();
  });
  confirmModal.addEventListener("click", (e) => {
    if (e.target === confirmModal) closeConfirmModal();
  });

  // 날짜 및 에디터
  datePicker.addEventListener("change", (e) => {
    if (e.target.value) selectDate(e.target.value, false);
  });

  todayBtn.addEventListener("click", () => {
    selectDate(getTodayString(), false);
  });

  moodSelector.addEventListener("click", (e) => {
    const btn = e.target.closest(".mood-btn");
    if (!btn) return;
    setMood(btn.dataset.mood);
    scheduleAutoSave();
  });

  diaryContent.addEventListener("input", () => {
    updateCharCount();
    scheduleAutoSave();
  });

  saveBtn.addEventListener("click", () => {
    saveCurrentEntry(false);
  });

  deleteBtn.addEventListener("click", () => {
    requestDeleteEntry(selectedDate);
  });

  // 목록 / 달력 탭
  listViewTab.addEventListener("click", () => switchTab("list"));
  calendarViewTab.addEventListener("click", () => switchTab("calendar"));

  // 검색 및 기분 필터
  searchInput.addEventListener("input", (e) => {
    searchKeyword = e.target.value;
    clearSearchBtn.hidden = searchKeyword.length === 0;
    renderDiaryList();
  });

  clearSearchBtn.addEventListener("click", () => {
    searchKeyword = "";
    searchInput.value = "";
    clearSearchBtn.hidden = true;
    renderDiaryList();
    searchInput.focus();
  });

  moodFilterBar.addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (!chip) return;
    moodFilter = chip.dataset.filter;
    document.querySelectorAll(".filter-chip").forEach((el) => {
      el.classList.toggle("active", el === chip);
    });
    renderDiaryList();
  });

  // 리스트 항목 선택/삭제
  diaryList.addEventListener("click", (e) => {
    const delBtn = e.target.closest("[data-delete-date]");
    if (delBtn) {
      e.stopPropagation();
      requestDeleteEntry(delBtn.dataset.deleteDate);
      return;
    }
    const item = e.target.closest(".diary-item");
    if (item) {
      selectDate(item.dataset.date, true);
    }
  });

  // 달력 이동 및 날짜 선택
  prevMonthBtn.addEventListener("click", () => {
    currentCalendarMonth -= 1;
    if (currentCalendarMonth < 0) {
      currentCalendarMonth = 11;
      currentCalendarYear -= 1;
    }
    renderCalendar();
  });

  nextMonthBtn.addEventListener("click", () => {
    currentCalendarMonth += 1;
    if (currentCalendarMonth > 11) {
      currentCalendarMonth = 0;
      currentCalendarYear += 1;
    }
    renderCalendar();
  });

  currentMonthBtn.addEventListener("click", () => {
    const now = new Date();
    currentCalendarYear = now.getFullYear();
    currentCalendarMonth = now.getMonth();
    renderCalendar();
  });

  calendarGrid.addEventListener("click", (e) => {
    const cell = e.target.closest("[data-cal-date]");
    if (!cell) return;
    selectDate(cell.dataset.calDate, true);
  });
}

init();
