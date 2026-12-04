import { layoutProfileCard } from "./profile-card.js";
import { loadExcelReader } from "./excel-loader.js";
import { STORAGE_KEY, DEMO_CATALOG_VERSION, DEMO_REFRESH_BACKUP_KEY, createInitialState, upgradeDemoCatalog } from "./data.js";
import {
  analyzeTranscript,
  buildServiceCatalog,
  buildMasterDirectory,
  buildContextQuestions,
  calculateReviewMetrics,
  cloneParticipantForEvent,
  csvEscape,
  createId,
  detachMissingTaskReferences,
  getContentApprovalBlockers,
  getMatchAcceptanceBlockers,
  invalidateApprovedDrafts,
  isDemoData,
  markParticipantMatchesStale,
  mergeParticipantReanalysis,
  participantIdentityKey,
  reconcileLinkedTask,
  rebuildPendingMatches,
  removeParticipantFromEvent,
  sortTasksByUrgency,
  suggestMatches,
  toSourceLines,
  validateBackupState,
} from "./analysis.js";
import {
  ROSTER_FIELDS,
  analyzeRosterRows,
  buildRosterKnownPeople,
  detectRosterMapping,
  parseCsvMatrix,
  summarizeRosterRows,
} from "./roster-import.js";

const main = document.querySelector("#main");
const sidebar = document.querySelector("#sidebar");
const topbar = document.querySelector("#topbar");
const toastRegion = document.querySelector("#toast-region");
const eventDialog = document.querySelector("#event-dialog");
const statementDialog = document.querySelector("#statement-dialog");
const identityDialog = document.querySelector("#identity-dialog");
const transcriptDialog = document.querySelector("#transcript-dialog");
const participantDialog = document.querySelector("#participant-dialog");
const rosterImportDialog = document.querySelector("#roster-import-dialog");
const rosterImportForm = document.querySelector("#roster-import-form");
const rosterImportWorkspace = document.querySelector("#roster-import-workspace");
const rosterMappingGrid = document.querySelector("#roster-mapping-grid");
const rosterPreviewBody = document.querySelector("#roster-preview-body");
const rosterPagination = document.querySelector("#roster-pagination");
const rosterImportSummary = document.querySelector("#roster-import-summary");
const rosterImportAlert = document.querySelector("#roster-import-alert");
const commitRosterImportButton = document.querySelector("#commit-roster-import");
const participantExportDialog = document.querySelector("#participant-export-dialog");
const existingParticipantDialog = document.querySelector("#existing-participant-dialog");
const directoryCandidateList = document.querySelector("#directory-candidate-list");
const editDialog = document.querySelector("#edit-dialog");
const servicesDialog = document.querySelector("#services-dialog");
const taskDialog = document.querySelector("#task-dialog");
const backupDialog = document.querySelector("#backup-dialog");
const confirmDialog = document.querySelector("#confirm-dialog");

const navItems = [
  ["dashboard", "总览", "grid"],
  ["activities", "活动管理", "calendar"],
  ["directory", "总名单", "book"],
  ["attendance", "报名与到场", "check"],
  ["participants", "参会者档案", "users"],
  ["matches", "供需匹配", "link"],
  ["services", "服务机会", "radar"],
  ["tasks", "跟进看板", "check"],
  ["content", "内容草稿", "edit"],
  ["review", "活动复盘", "report"],
];

const viewMeta = {
  dashboard: ["活动作战总览", "把零散信息变成可核实、可执行的会后动作"],
  activities: ["活动管理", "每场活动拥有独立的参会者、匹配与跟进记录"],
  directory: ["总名单", "把分散在不同活动中的企业家档案沉淀为可复用的关系资产"],
  attendance: ["报名与到场", "把报名、签到和缺席分开记录，未到场人员不进入活动成果"],
  participants: ["参会者档案", "本地规则整理，工作人员确认；原文与核实状态一起保留"],
  matches: ["供需匹配候选", "只呈现匹配依据，不替工作人员做人情背书"],
  services: ["服务机会", "按明确需求、潜在线索与规则推测分级；确认后再跟进"],
  tasks: ["跟进任务看板", "每条建议都要落到负责人、状态与下一步"],
  content: ["内容生产草稿", "同一份访谈资料复用为内容，但发布前必须审核"],
  review: ["活动复盘", "只统计已确认信息，不虚构交易与成交金额"],
};

let startupNotice = "";
let startupSaveFailed = false;
let state = loadState();
const validViews = new Set(navItems.map(([id]) => id));
let activeView = validViews.has(location.hash.slice(1)) ? location.hash.slice(1) : "dashboard";
let selectedParticipantId = currentEvent()?.participants[0]?.id ?? null;
let selectedContentId = currentEvent()?.contentDrafts[0]?.id ?? null;
let participantQuery = "";
let participantSearchComposing = false;
let attendanceQuery = "";
let attendanceFilter = "all";
let attendanceSearchComposing = false;
let dashboardReviewQuery = "";
let dashboardSearchComposing = false;
let storageSaveFailed = startupSaveFailed;
let taskFilter = "all";
let masterDirectoryQuery = "";
let masterDirectorySearchComposing = false;
let selectedMasterDirectoryKey = "";
let pendingBackupImport = null;
let pendingIdentityPhoto = null;
let pendingRosterImport = null;
let participantIntakeDefaultAttendance = "attended";
const dialogFormSnapshots = new WeakMap();

function serializeFormState(form) {
  if (!form) return "";
  return JSON.stringify([...form.elements]
    .filter((control) => control.name && control.type !== "submit" && control.type !== "button")
    .map((control) => ({
      name: control.name,
      type: control.type,
      value: control.type === "file"
        ? [...(control.files || [])].map((file) => `${file.name}:${file.size}:${file.lastModified}`).join("|")
        : control.value,
      checked: ["checkbox", "radio"].includes(control.type) ? control.checked : undefined,
    })));
}

function openDialog(dialog) {
  const form = dialog.querySelector("form[data-protect-unsaved]");
  if (form) {
    dialogFormSnapshots.set(dialog, serializeFormState(form));
    delete dialog.dataset.forceDirty;
  }
  dialog.showModal();
}

function hasUnsavedDialogChanges(dialog) {
  const form = dialog?.querySelector("form[data-protect-unsaved]");
  if (!form || !dialogFormSnapshots.has(dialog)) return false;
  return dialog.dataset.forceDirty === "true" || dialogFormSnapshots.get(dialog) !== serializeFormState(form);
}

function askConfirm({ title = "请确认操作", message, confirmLabel = "继续", danger = false }) {
  if (confirmDialog.open) return Promise.resolve(false);
  document.querySelector("#confirm-dialog-title").textContent = title;
  document.querySelector("#confirm-dialog-message").textContent = message;
  const approve = document.querySelector("#confirm-dialog-approve");
  approve.textContent = confirmLabel;
  approve.classList.toggle("confirm-danger", danger);
  confirmDialog.returnValue = "cancel";
  confirmDialog.showModal();
  confirmDialog.querySelector('[value="cancel"]').focus();
  return new Promise((resolve) => {
    confirmDialog.addEventListener("close", () => resolve(confirmDialog.returnValue === "confirm"), { once: true });
  });
}

async function closeDialogSafely(dialog) {
  if (!dialog?.open) return true;
  if (!hasUnsavedDialogChanges(dialog)) {
    dialog.close();
    return true;
  }
  const approved = await askConfirm({
    title: "放弃未保存的修改？",
    message: "当前弹窗里的输入还没有保存。关闭后，这些修改会丢失。",
    confirmLabel: "放弃修改",
    danger: true,
  });
  if (!approved) return false;
  dialog.close();
  return true;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    let parsed = JSON.parse(raw);
    if (parsed?.version !== 1 || !Array.isArray(parsed.events)) return createInitialState();
    let migrated = false;
    const refreshed = upgradeDemoCatalog(parsed);
    if (refreshed !== parsed) {
      try {
        // Keep the previous browser data before installing the requested fictional batch.
        localStorage.setItem(DEMO_REFRESH_BACKUP_KEY, raw);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(refreshed));
        parsed = refreshed;
        startupNotice = "近期虚构演示资料已更新；更新前资料可在“备份与恢复”中导出";
      } catch {
        startupNotice = "演示资料未更新：浏览器存储空间不足或不可用，原资料已保留，请先导出备份";
      }
    }
    parsed.events.forEach((event) => {
      if (!Array.isArray(event.importBatches)) {
        event.importBatches = [];
        migrated = true;
      }
      event.participants?.forEach((participant) => {
        let hasAiAnalysis = false;
        if (!participant.attendanceStatus) {
          participant.attendanceStatus = "attended";
          migrated = true;
        }
        if (participant.phone === undefined) {
          participant.phone = "";
          migrated = true;
        }
        if (participant.wechat === undefined) {
          participant.wechat = "";
          migrated = true;
        }
        [...(participant.fields || []), ...(participant.offers || []), ...(participant.needs || [])].forEach((item) => {
          if (item.status === "ai") {
            item.status = "verify";
            item.origin = "ai";
            migrated = true;
          }
          if (item.origin === "ai") hasAiAnalysis = true;
        });
        [...(participant.offers || []), ...(participant.needs || [])].forEach((item) => {
          if (item.status === "confirmed" && (item.sourceOutdated || !Number.isInteger(item.line) || item.line < 1)) {
            item.status = "verify";
            item.reviewedAt = "";
            item.sourceOutdated = true;
            migrated = true;
          }
        });
        if (hasAiAnalysis && participant.analysisVersion !== 4 && participant.transcript) {
          const refreshed = analyzeTranscript({
            name: participant.name,
            company: participant.company,
            title: participant.title,
            city: participant.city === "待确认" ? "" : participant.city,
            transcript: participant.transcript,
            serviceCatalog: parsed.settings?.serviceCatalog || [],
          }).participant;
          const oldFields = new Map((participant.fields || []).map((item) => [item.key, item]));
          participant.fields = refreshed.fields.map((item) => {
            const old = oldFields.get(item.key);
            if (old && ["confirmed", "rejected"].includes(old.status) && old.origin !== "ai") return old;
            return item;
          });
          const preserveReviews = (freshItems, oldItems) => {
            const refreshedItems = freshItems.map((item) => {
              const old = oldItems.find((entry) => entry.quote === item.quote && ["confirmed", "rejected"].includes(entry.status));
              return old ? { ...item, status: old.status, origin: old.origin || "manual" } : item;
            });
            const manualExtras = oldItems.filter((entry) => entry.origin === "manual" && !refreshedItems.some((fresh) => fresh.id === entry.id || (fresh.text === entry.text && fresh.quote === entry.quote)));
            return [...refreshedItems, ...manualExtras];
          };
          participant.offers = preserveReviews(refreshed.offers, participant.offers || []);
          participant.needs = preserveReviews(refreshed.needs, participant.needs || []);
          participant.industry = refreshed.industry;
          participant.completeness = refreshed.completeness;
          participant.gaps = refreshed.gaps;
          participant.questions = refreshed.questions;
          participant.analysisVersion = 4;
          migrated = true;
        } else if (hasAiAnalysis) {
          participant.questions = buildContextQuestions(participant);
        }
      });
      (event.matches || []).forEach((match) => {
        if (match.status !== "accepted") return;
        const blockers = getMatchAcceptanceBlockers(match, event.participants || []);
        if (!blockers.length) return;
        match.status = "pending";
        match.migrationNote = "原接受状态未满足双方依据已确认的门槛，已自动退回待判断";
        reconcileLinkedTask(event.tasks || [], {
          sourceKey: "sourceMatchId",
          sourceId: match.id,
          enabled: false,
          createTask: () => ({}),
        });
        migrated = true;
      });
      if (detachMissingTaskReferences(event)) migrated = true;
    });
    if (migrated) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed)); }
      catch { startupSaveFailed = true; }
    }
    return parsed;
  } catch {
    return createInitialState();
  }
}

function saveState() {
  try {
    const updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, updatedAt }));
    state.updatedAt = updatedAt;
    storageSaveFailed = false;
    updateStorageNotice();
    return true;
  } catch {
    storageSaveFailed = true;
    updateStorageNotice();
    showToast("本地保存失败，请先导出备份并检查浏览器存储空间", "warning");
    return false;
  }
}

function updateStorageNotice() {
  const notice = document.querySelector("#storage-alert");
  if (notice) notice.hidden = !storageSaveFailed;
}

function currentEvent() {
  return state.events.find((event) => event.id === state.activeEventId) ?? state.events[0] ?? null;
}

function findParticipant(id) {
  return currentEvent()?.participants.find((participant) => participant.id === id);
}

function directoryEntries() {
  const active = currentEvent();
  if (!active) return [];
  const currentKeys = new Set(active.participants.map(participantIdentityKey));
  const entries = [];
  const seen = new Set();
  [...state.events]
    .filter((event) => event.id !== active.id)
    .sort((a, b) => String(b.date || b.createdAt).localeCompare(String(a.date || a.createdAt)))
    .forEach((event) => {
      event.participants.forEach((participant) => {
        const key = participantIdentityKey(participant);
        if (!key || seen.has(key) || currentKeys.has(key)) return;
        seen.add(key);
        entries.push({ event, participant, key });
      });
    });
  return entries;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(value) {
  if (!value) return "日期待定";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric" }).format(date);
}

function formatSavedAt(value) {
  if (!value) return "尚未产生新的保存记录";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "保存时间未知";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function eventStatusLabel(status) {
  return {
    preparing: "筹备中",
    active: "进行中",
    completed: "已结束",
  }[status] || "进行中";
}

function inputDateFromNow(days = 0) {
  const date = new Date(Date.now() + days * 86400000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function isTaskOverdue(task) {
  return ["todo", "doing"].includes(task.status) && Boolean(task.due) && task.due < inputDateFromNow();
}

function initials(name) {
  const safe = String(name || "?").trim();
  return [...safe].slice(0, 2).join("");
}

function avatarMarkup(participant, size = "default") {
  const person = participant || {};
  const className = `avatar ${size === "large" ? "large " : size === "tiny" ? "tiny " : ""}tone-${person.avatarTone || "green"}`;
  if (person.photo) {
    const dimensions = size === "large" ? 96 : size === "tiny" ? 30 : 48;
    return `<span class="${className} has-photo"><img src="${escapeHtml(person.photo)}" alt="" width="${dimensions}" height="${dimensions}" loading="lazy" /></span>`;
  }
  return `<span class="${className}">${escapeHtml(initials(person.name))}</span>`;
}

function attendanceLabel(status) {
  return { registered: "已报名·待到场", attended: "已到场", absent: "未到场" }[status] || "已到场";
}

function attendedParticipants(event) {
  return (event?.participants || []).filter((participant) => (participant.attendanceStatus || "attended") === "attended");
}

function icon(name, size = 18) {
  const paths = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/><path d="M8 7h8M8 11h6"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/><path d="M12 3v9l6-6"/>',
    check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    report: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8M8 9h2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
    quote: '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.75-2-2-2H4c-1.25 0-2 .75-2 2v6c0 1.25.75 2 2 2h3c0 3-1 4-4 5v3ZM15 21c3 0 7-1 7-8V5c0-1.25-.75-2-2-2h-4c-1.25 0-2 .75-2 2v6c0 1.25.75 2 2 2h3c0 3-1 4-4 5v3Z"/>',
    warning: '<path d="M10.3 2.9 1.8 17a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 2.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.5 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6h.08A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.12.6.64 1 1.25 1H21a2 2 0 1 1 0 4h-.09c-.61 0-1.13.4-1.51 1Z"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.grid}</svg>`;
}

function showToast(message, tone = "default") {
  if (storageSaveFailed && tone === "default") {
    message = "更改仍在当前页面中，尚未保存到浏览器。请先导出JSON备份。";
    tone = "warning";
  }
  const item = document.createElement("div");
  item.className = `toast ${tone}`;
  item.textContent = message;
  toastRegion.append(item);
  requestAnimationFrame(() => item.classList.add("show"));
  setTimeout(() => {
    item.classList.remove("show");
    setTimeout(() => item.remove(), 220);
  }, 2800);
}

function statusLabel(status) {
  return {
    confirmed: "已确认",
    ai: "规则整理",
    verify: "待核实",
    rejected: "已否定",
    pending: "待判断",
    accepted: "接受引荐",
    explicit: "明确提出",
    potential: "潜在需求",
    inferred: "规则推测",
    "needs-review": "需要复核",
    todo: "待联系",
    doing: "沟通中",
    done: "已完成",
    invalid: "无效",
    draft: "待审核",
    approved: "已审核",
    revision: "退回修改",
  }[status] || status;
}

function statusPill(status) {
  return `<span class="status-pill status-${escapeHtml(status)}"><i></i>${escapeHtml(statusLabel(status))}</span>`;
}

function originPill(item) {
  if (item?.origin === "ai") return statusPill("ai");
  if (item?.origin === "history") return '<span class="status-pill status-history"><i></i>历史资料</span>';
  if (item?.origin === "manual") return '<span class="status-pill status-manual"><i></i>人工录入</span>';
  return "";
}

function officialStats(event) {
  const attendees = attendedParticipants(event);
  const attendeeIds = new Set(attendees.map((participant) => participant.id));
  const review = calculateReviewMetrics(attendees);
  const confirmedNeeds = attendees.reduce(
    (sum, participant) => sum + participant.needs.filter((item) => item.status === "confirmed").length,
    0,
  );
  return {
    people: attendees.length,
    registrations: event.participants.length,
    absent: event.participants.filter((participant) => participant.attendanceStatus === "absent").length,
    pendingAttendance: event.participants.filter((participant) => participant.attendanceStatus === "registered").length,
    confirmedNeeds,
    acceptedMatches: event.matches.filter((item) => item.status === "accepted" && attendeeIds.has(item.providerId) && attendeeIds.has(item.receiverId)).length,
    confirmedLeads: event.opportunities.filter((item) => item.status === "confirmed" && attendeeIds.has(item.participantId)).length,
    pendingTasks: event.tasks.filter((item) => ["todo", "doing"].includes(item.status)).length,
    review,
  };
}

function renderSidebar() {
  const event = currentEvent();
  const navigation = sidebar.querySelector(".nav-list");
  const navScroll = { left: navigation?.scrollLeft || 0, top: navigation?.scrollTop || 0 };
  sidebar.innerHTML = `
    <div class="brand-block">
      <div class="brand-mark"><span>企</span><i></i></div>
      <div>
        <strong>企业家活动运营助手</strong>
        <small>场景演示版 · 本地工作台</small>
      </div>
    </div>
    <div class="demo-signal">
      <span class="signal-dot"></span>
      <div><strong>演示环境</strong><small>非老板邦官方系统</small></div>
    </div>
    <nav class="nav-list" aria-label="功能模块">
      ${navItems
        .map(
          ([id, label, iconName]) => `
          ${id === "dashboard" ? '<span class="nav-group-label">活动资料</span>' : id === "matches" ? '<span class="nav-group-label">会后运营</span>' : ""}
          <button class="nav-item ${activeView === id ? "active" : ""}" data-view="${id}" aria-label="${label}"${activeView === id ? ' aria-current="page"' : ""}>
            ${icon(iconName)}<span>${label}</span>
            ${id === "tasks" && event ? `<em>${event.tasks.filter((task) => ["todo", "doing"].includes(task.status)).length}</em>` : ""}
          </button>`,
        )
        .join("")}
    </nav>
    <div class="sidebar-foot">
      <div class="privacy-card">
        <span>${icon("warning", 16)} 数据边界</span>
        <p>资料仅存当前浏览器。内置活动为虚构示例。</p>
        <small>${state.events.length} 场活动 · ${escapeHtml(formatSavedAt(state.updatedAt))}</small>
      </div>
      <button class="mini-link backup-link" data-action="open-backup">${icon("download", 14)} 数据备份与恢复</button>
      <button class="mini-link" data-action="reset-demo">恢复初始演示数据</button>
    </div>`;
  const nextNavigation = sidebar.querySelector(".nav-list");
  nextNavigation.scrollLeft = navScroll.left;
  nextNavigation.scrollTop = navScroll.top;
}

function renderTopbar() {
  const event = currentEvent();
  topbar.innerHTML = `
    <div class="event-context">
      <label class="event-switcher">
        <span>当前活动</span>
        <select name="activeEventId" data-action="switch-event" ${state.events.length ? "" : "disabled"}>
          ${state.events.map((item) => `<option value="${item.id}" ${item.id === event?.id ? "selected" : ""}>${escapeHtml(item.title)}</option>`).join("")}
        </select>
      </label>
      ${event ? `<span class="event-context-meta"><span class="flag event-status status-${escapeHtml(event.status || "active")}">${escapeHtml(eventStatusLabel(event.status))}</span><time datetime="${escapeHtml(event.date)}">${escapeHtml(formatDate(event.date))}</time><span>${escapeHtml(event.location || "地点待定")}</span></span>` : ""}
    </div>
    <div class="topbar-actions">
      <button class="button ghost compact" data-action="open-services" aria-label="服务目录">${icon("settings", 16)}<span>服务目录</span></button>
      <button class="button ghost compact" data-action="open-backup" aria-label="备份与恢复">${icon("download", 16)}<span>备份与恢复</span></button>
    </div>`;
}

function renderPageHeading(event) {
  const [title, subtitle] = viewMeta[activeView] || viewMeta.dashboard;
  const intakeActions = `<button class="button secondary" data-action="open-roster-import">${icon("download", 17)} 导入名单</button><button class="button primary" data-action="add-participant">${icon("plus", 18)} 录入参会者</button>`;
  const pageActions = {
    dashboard: intakeActions,
    directory: intakeActions,
    participants: intakeActions,
    attendance: `<button class="button secondary" data-action="open-roster-import">${icon("download", 17)} 导入名单</button><button class="button primary" data-action="add-registration">${icon("plus", 18)} 录入报名企业</button>`,
    activities: `<button class="button primary" data-action="add-event">${icon("plus", 18)} 创建活动</button>`,
    tasks: `<button class="button primary" data-action="add-task">${icon("plus", 18)} 添加任务</button>`,
    services: `<button class="button secondary" data-action="open-services">${icon("settings", 17)} 编辑服务目录</button>`,
    review: `<button class="button secondary" data-action="print">打印复盘</button><button class="button primary" data-action="export-csv">${icon("download", 17)} 导出活动CSV</button>`,
  };
  return `<header class="page-heading">
    <div class="page-heading-copy"><div class="page-title-line"><h1>${escapeHtml(title)}</h1><span class="flag ${event?.isDemo ? "demo" : "live"}">${event ? event.isDemo ? "虚构演示数据" : "内部活动资料" : "本地工作台"}</span></div><p>${escapeHtml(subtitle)}</p></div>
    ${event && pageActions[activeView] ? `<div class="page-actions">${pageActions[activeView]}</div>` : ""}
  </header>`;
}

function renderEmpty() {
  return `
    <section class="empty-state panel">
      <div class="empty-glyph">01</div>
      <span class="eyebrow">NO ACTIVE SESSION</span>
      <h2>先创建一场活动</h2>
      <p>参会者、匹配、任务和复盘都会归属于一场具体活动。</p>
        <button class="button primary" data-action="add-event">${icon("plus", 18)} 创建活动</button>

    </section>`;
}

function dashboardReviewRows(event) {
  const query = dashboardReviewQuery.trim().toLocaleLowerCase("zh-CN");
  return calculateReviewMetrics(attendedParticipants(event)).participantMetrics
    .filter((item) => item.pending > 0)
    .map((item) => ({ participant: event.participants.find((person) => person.id === item.participantId), pending: item.pending }))
    .filter(({ participant }) => participant && [participant.name, participant.company].join(" ").toLocaleLowerCase("zh-CN").includes(query))
    .sort((a, b) => b.pending - a.pending);
}

function renderDashboardReviewRows(event) {
  const rows = dashboardReviewRows(event);
  return rows.slice(0, 4).map(({ participant, pending }) => `<tr>
    <td><div class="overview-person">${avatarMarkup(participant)}<span><strong>${escapeHtml(participant.name)}</strong><small>${escapeHtml(participant.company)}</small></span></div></td>
    <td>${escapeHtml(effectiveParticipantGaps(participant)[0] || "请复核供给、需求与基础信息")}</td>
    <td><span class="overview-pending">${pending} 条待核实</span></td>
    <td><button class="button ghost compact" data-open-participant="${escapeHtml(participant.id)}" aria-label="查看${escapeHtml(participant.name)}档案">查看档案</button></td>
  </tr>`).join("") || `<tr><td colspan="4"><div class="overview-empty"><strong>${dashboardReviewQuery.trim() ? "没有匹配的待核实人员" : "暂无待核实事项"}</strong><span>${dashboardReviewQuery.trim() ? "换一个姓名或企业关键词试试。" : "已到场人员的现有资料均已审核；未到场资料仍需在对应档案中处理。"}</span></div></td></tr>`;
}

function renderDashboard(event) {
  const stats = officialStats(event);
  const nextTasks = sortTasksByUrgency(event.tasks.filter((task) => ["todo", "doing"].includes(task.status))).slice(0, 4);
  const review = stats.review;
  return `<div class="overview">
    <section class="overview-attendance" aria-label="报名与到场统计">
      ${[
        ["all", "报名", stats.registrations, "users", "报名记录，不等于到场"],
        ["attended", "已到场", stats.people, "check", "仅已到场者参与正式成果"],
        ["registered", "待确认", stats.pendingAttendance, "calendar", "等待核实到场状态"],
        ["absent", "未到场", stats.absent, "users", "不计入本场成果"],
      ].map(([filter, label, count, glyph, hint]) => `<button class="overview-attendance-card state-${filter}" data-dashboard-attendance="${filter}" aria-label="查看${label}名单，共${count}人"><span class="overview-metric-icon">${icon(glyph, 22)}</span><span><span class="overview-metric-label">${label}</span><strong>${count}<small> 人</small></strong><span class="overview-metric-note">${hint}</span></span>${icon("arrow", 15)}</button>`).join("")}
    </section>
    <div class="overview-grid">
      <section class="panel overview-facts" aria-labelledby="overview-facts-title">
        <div class="overview-section-head"><h2 id="overview-facts-title">活动资料概况</h2><span class="overview-caption">候选独立列示，不代表合作成果</span></div>
        <div class="overview-fact-grid">
          ${[["已确认需求", stats.confirmedNeeds, "条", "participants", "book"], ["供需候选", event.matches.length, "组", "matches", "users"], ["接受引荐", stats.acceptedMatches, "次", "matches", "link"], ["确认服务线索", stats.confirmedLeads, "条", "services", "radar"]].map(([label, value, unit, view, glyph]) => `<button class="overview-fact" data-view="${view}">${icon(glyph, 20)}<span><span>${label}</span><strong>${value}<small> ${unit}</small></strong></span></button>`).join("")}
        </div>
      </section>
      <section class="panel overview-review" aria-labelledby="overview-review-title">
        <div class="overview-section-head"><h2 id="overview-review-title">人工核实</h2><span class="overview-caption">到场者资料条目</span></div>
        <div class="overview-review-value"><strong>${review.progress}<span>%</span></strong><button class="mini-link" data-view="participants">去核实 ${icon("arrow", 14)}</button></div>
        <progress max="${review.total || 1}" value="${review.reviewed}" aria-label="已到场人员资料审核进度">${review.progress}%</progress>
        <div class="overview-review-counts"><span>已审 <b>${review.reviewed}/${review.total}</b> 条</span><span>待核实 <b>${review.pending}</b> 条</span></div>
        <p class="overview-ready">完成全部核实 <b>${review.readyPeople}/${stats.people}</b> 人</p>
      </section>
      <nav class="panel overview-workflow" aria-label="核心工作流程">
        <h2>核心工作流程</h2><div>${[["attendance", "报名与签到", "check"], ["participants", "资料与原文", "book"], ["participants", "人工核实", "search"], ["matches", "候选与跟进", "link"], ["review", "复盘与导出", "report"]].map(([view, label, glyph], index) => `<button data-view="${view}"><span class="overview-step-index">${String(index + 1).padStart(2, "0")}</span>${icon(glyph, 15)}<span>${label}</span></button>`).join("")}</div>
      </nav>
      <section class="panel overview-verification" aria-labelledby="overview-verification-title">
        <div class="overview-section-head"><div><h2 id="overview-verification-title">优先核实</h2><p>共 ${review.pending} 条待核实 · 按人员待核实条数排序</p></div><label class="search-box overview-search">${icon("search", 16)}<input type="search" name="dashboardReviewQuery" data-action="dashboard-review-search" value="${escapeHtml(dashboardReviewQuery)}" aria-label="搜索待核实人员" placeholder="搜索姓名或企业…" autocomplete="off" spellcheck="false" /></label></div>
        <div class="overview-table-wrap"><table class="overview-table"><thead><tr><th scope="col">姓名 / 企业</th><th scope="col">优先核实事项</th><th scope="col">待核实条数</th><th scope="col">操作</th></tr></thead><tbody id="dashboard-review-rows">${renderDashboardReviewRows(event)}</tbody></table></div>
        <div class="overview-table-footer"><span id="dashboard-review-result" aria-live="polite">${dashboardReviewResult(event)}</span><button class="mini-link" data-view="participants">查看全部参会者 ${icon("arrow", 14)}</button></div>
      </section>
      <section class="panel overview-tasks" aria-labelledby="overview-tasks-title">
        <div class="overview-section-head"><div><h2 id="overview-tasks-title">跟进任务</h2><p>${stats.pendingTasks} 项待处理 · 优先展示逾期任务</p></div><button class="button secondary compact" data-view="tasks">进入看板 ${icon("arrow", 14)}</button></div>
        <div class="overview-task-list">${nextTasks.map((task) => `<button class="overview-task" data-edit-task="${escapeHtml(task.id)}"><span class="overview-task-dot ${escapeHtml(task.status)}"></span><span class="overview-task-copy"><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(task.assignee || "待分配")} · ${escapeHtml(statusLabel(task.status))}</small></span><span class="overview-task-date ${isTaskOverdue(task) ? "overdue" : ""}">${escapeHtml(task.due || "日期待定")}${isTaskOverdue(task) ? "<small>已逾期</small>" : ""}</span></button>`).join("") || '<div class="overview-empty"><strong>暂无待处理任务</strong><span>可在跟进看板添加任务，或从已确认的引荐和服务机会生成。</span><button class="button secondary compact" data-action="add-task">添加任务</button></div>'}</div>
      </section>
    </div>
    <footer class="overview-boundary">${icon("warning", 16)}<span>报名不等于到场；未确认资料不计入正式成果；候选与任务完成不等于成交。<br><small>本地规则分析 · 数据仅存当前浏览器 · 非老板邦官方系统</small></span></footer>
  </div>`;
}

function dashboardReviewResult(event) {
  const count = dashboardReviewRows(event).length;
  return `显示 ${Math.min(count, 4)} / ${count} 位待核实人员${dashboardReviewQuery.trim() ? "（当前搜索）" : ""}`;
}

function updateDashboardReviewSearch(input) {
  dashboardReviewQuery = input.value;
  document.querySelector("#dashboard-review-rows").innerHTML = renderDashboardReviewRows(currentEvent());
  document.querySelector("#dashboard-review-result").textContent = dashboardReviewResult(currentEvent());
}

function renderActivities(event) {
  return `
    <section class="toolbar-row">
      <div class="result-count"><strong>${state.events.length}</strong> 场活动保存在本地</div>

    </section>
    <section class="event-list-grid">
      ${state.events.map((item, index) => {
        const stats = officialStats(item);
        return `<article class="event-card panel ${item.id === event.id ? "selected" : ""} reveal" style="--delay:${index * 70}ms">
          <div class="event-card-top"><span class="event-number">${String(index + 1).padStart(2, "0")}</span><div>${item.isDemo ? '<span class="flag demo">演示数据</span>' : '<span class="flag live">内部活动</span>'}<span class="flag event-status status-${escapeHtml(item.status || "active")}">${escapeHtml(eventStatusLabel(item.status))}</span></div></div>
          <span class="eyebrow">${escapeHtml(formatDate(item.date))} · ${escapeHtml(item.location)}</span>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.theme || "活动主题未填写")}</p>
          <div class="event-mini-stats"><span><b>${stats.people}/${stats.registrations}</b>到场/报名</span><span><b>${stats.acceptedMatches}</b>接受引荐</span><span><b>${stats.pendingTasks}</b>待办</span></div>
          <div class="event-card-actions"><button class="button ghost compact" data-edit-event="${item.id}">编辑</button><button class="button ${item.id === event.id ? "ghost" : "secondary"}" data-select-event="${item.id}">${item.id === event.id ? "当前活动" : "切换到此活动"} ${icon("arrow", 15)}</button></div>
        </article>`;
      }).join("")}
      <button class="event-add-card" data-action="add-event"><span>${icon("plus", 25)}</span><strong>创建新活动</strong><small>为新的活动单独建立资料与跟进闭环</small></button>
    </section>`;
}

function participantReviewCounts(participant) {
  const items = [
    ...(participant?.fields || []),
    ...(participant?.offers || []),
    ...(participant?.needs || []),
  ];
  return {
    pending: items.filter((item) => ["ai", "verify"].includes(item.status)).length,
    confirmed: items.filter((item) => item.status === "confirmed").length,
  };
}

function effectiveParticipantGaps(participant) {
  let gaps = [...(participant?.gaps || [])];
  const confirmedFields = new Set(
    (participant?.fields || [])
      .filter((item) => item.status === "confirmed" && item.value && item.value !== "未提及")
      .map((item) => item.key),
  );
  if ((participant?.offers || []).some((item) => item.status === "confirmed")) {
    gaps = gaps.filter((gap) => !/没有识别到明确.*供给/.test(gap));
  }
  if ((participant?.needs || []).some((item) => item.status === "confirmed")) {
    gaps = gaps.filter((gap) => !/没有识别到明确.*需求/.test(gap));
  }
  if (["scale", "team"].some((key) => confirmedFields.has(key))) {
    gaps = gaps.filter((gap) => !/规模|数量|数据/.test(gap));
  }
  if (["pricing", "moq"].some((key) => confirmedFields.has(key))) {
    gaps = gaps.filter((gap) => !/预算|收费|报价|价格|起订/.test(gap));
  }
  if (![...(participant?.offers || []), ...(participant?.needs || [])].some((item) => item.sourceOutdated || !item.line)) {
    gaps = gaps.filter((gap) => !/重新绑定原文依据/.test(gap));
  }
  return [...new Set(gaps)];
}

function participantFieldValue(participant, key, fallback = "未提及") {
  return participant?.fields?.find((item) => item.key === key)?.value || fallback;
}

function renderMasterDirectory(event) {
  const entries = buildMasterDirectory(state.events);
  const normalizedQuery = masterDirectoryQuery.trim().toLocaleLowerCase("zh-CN");
  const visible = entries.filter(({ canonical }) => {
    const participant = canonical.participant;
    return [participant.name, participant.company, participant.industry, participant.city, participant.phone, participant.wechat]
      .join(" ")
      .toLocaleLowerCase("zh-CN")
      .includes(normalizedQuery);
  });
  if (!visible.some((entry) => entry.key === selectedMasterDirectoryKey)) {
    selectedMasterDirectoryKey = visible[0]?.key || "";
  }
  const selected = visible.find((entry) => entry.key === selectedMasterDirectoryKey);
  const companyCount = new Set(entries.map(({ canonical }) => canonical.participant.company).filter(Boolean)).size;
  const repeatedCount = entries.filter((entry) => entry.eventCount > 1).length;
  const pendingPeople = entries.filter((entry) => entry.pendingCount > 0).length;
  const activeKeys = new Set((event.participants || []).map(participantIdentityKey));

  const detail = selected ? (() => {
    const participant = selected.canonical.participant;
    const sourceEvent = selected.canonical.event;
    const alreadyInCurrent = activeKeys.has(selected.key);
    const reviewCounts = participantReviewCounts(participant);
    const offers = (participant.offers || []).filter((item) => item.status !== "rejected").slice(0, 2);
    const needs = (participant.needs || []).filter((item) => item.status !== "rejected").slice(0, 2);
    return `
      <article class="master-directory-detail panel">
        <header class="master-profile-head">
          ${avatarMarkup(participant, "large")}
          <div class="master-profile-identity">
            <span class="eyebrow">MASTER PROFILE / ${String(selected.eventCount).padStart(2, "0")} EVENTS</span>
            <h2>${escapeHtml(participant.name)}</h2>
            <p>${escapeHtml(participant.title)} · ${escapeHtml(participant.company)}</p>
          </div>
          <div class="master-profile-actions">
            <button class="button ghost compact" data-master-open-event="${escapeHtml(sourceEvent.id)}" data-master-open-participant="${escapeHtml(participant.id)}">查看来源档案</button>
            <button class="button primary compact" data-master-add-event="${escapeHtml(sourceEvent.id)}" data-master-add-participant="${escapeHtml(participant.id)}" ${alreadyInCurrent ? "disabled" : ""}>${icon(alreadyInCurrent ? "check" : "plus", 16)} ${alreadyInCurrent ? "已在当前活动" : "加入当前活动"}</button>
          </div>
        </header>

        <div class="master-boundary-note">
          ${icon("warning", 17)}
          <span>这里汇总的是历次活动资料，不代表信息持续有效。加入“${escapeHtml(event.title)}”后，历史结论会全部重新进入待核实状态。</span>
        </div>

        <section class="master-fact-grid">
          <div><span>所属企业</span><strong>${escapeHtml(participant.company || "未提及")}</strong><small>${escapeHtml(participant.title || "职务未提及")}</small></div>
          <div><span>行业与区域</span><strong>${escapeHtml(participant.industry || "待人工归类")}</strong><small>${escapeHtml(participant.city || "区域待确认")}</small></div>
          <div><span>目标客户</span><strong>${escapeHtml(participantFieldValue(participant, "customer"))}</strong><small>来自最近的直接录入档案</small></div>
          <div><span>核实状态</span><strong>${reviewCounts.confirmed} 条已确认</strong><small>${reviewCounts.pending} 条仍待核实</small></div>
        </section>

        <section class="master-supply-demand">
          <div>
            <div class="section-head"><div><span class="eyebrow">RECORDED SUPPLY</span><h3>最近记录的供给</h3></div><em>${participant.offers?.length || 0}</em></div>
            ${offers.length ? offers.map((item) => `<div class="master-statement"><span>${originPill(item)}${statusPill(item.status)}</span><p>${escapeHtml(item.text)}</p><small>原文：${escapeHtml(item.quote)}</small></div>`).join("") : '<div class="muted-empty">尚无明确供给记录</div>'}
          </div>
          <div>
            <div class="section-head"><div><span class="eyebrow">RECORDED DEMAND</span><h3>最近记录的需求</h3></div><em>${participant.needs?.length || 0}</em></div>
            ${needs.length ? needs.map((item) => `<div class="master-statement"><span>${originPill(item)}${statusPill(item.status)}</span><p>${escapeHtml(item.text)}</p><small>原文：${escapeHtml(item.quote)}</small></div>`).join("") : '<div class="muted-empty">尚无明确需求记录</div>'}
          </div>
        </section>

        <section class="participation-history">
          <div class="section-head"><div><span class="eyebrow">ACTIVITY HISTORY</span><h3>参会记录</h3></div><b>${selected.eventCount} 场</b></div>
          <div class="participation-timeline">
            ${selected.participations.map(({ event: activity, participant: record }, index) => {
              const counts = participantReviewCounts(record);
              return `<article class="participation-entry">
                <div class="timeline-mark"><i></i>${index < selected.participations.length - 1 ? "<span></span>" : ""}</div>
                <div class="participation-date"><strong>${escapeHtml(formatDate(activity.date))}</strong><small>${escapeHtml(activity.location || "地点待定")}</small></div>
                <div class="participation-event"><strong>${escapeHtml(activity.title)}</strong><small>${escapeHtml(attendanceLabel(record.attendanceStatus))} · ${record.sourceEventId ? "由历史名单带入 · 本场需重新核实" : "本场直接录入"}${activity.isDemo ? " · 虚构演示" : ""}</small></div>
                <div class="participation-status"><b>${counts.pending}</b><small>待核实</small></div>
                <button class="text-button" data-master-open-event="${escapeHtml(activity.id)}" data-master-open-participant="${escapeHtml(record.id)}">查看</button>
              </article>`;
            }).join("")}
          </div>
        </section>
      </article>`;
  })() : `
    <article class="master-directory-detail panel master-empty-detail">
      <span>${icon("book", 30)}</span>
      <h2>${entries.length ? "没有匹配的人员" : "总名单还是空的"}</h2>
      <p>${entries.length ? "换一个姓名、企业、行业或城市关键词试试。" : "录入第一位参会者后，系统会自动把人员沉淀到这里。"}</p>
    </article>`;

  return `
    <section class="toolbar-row master-directory-toolbar">
      <label class="search-box">${icon("search", 17)}<input name="masterDirectoryQuery" value="${escapeHtml(masterDirectoryQuery)}" data-action="master-directory-search" aria-label="搜索总名单" autocomplete="off" spellcheck="false" placeholder="搜索姓名、企业、行业、城市或联系方式" /></label>
      <div class="result-count"><strong>${visible.length}</strong> / ${entries.length} 位人员</div>

    </section>
    <section class="master-directory-summary">
      <div><span>去重人员</span><strong>${entries.length}</strong><small>姓名＋企业合并</small></div>
      <div><span>关联企业</span><strong>${companyCount}</strong><small>当前资料中的企业</small></div>
      <div><span>多次参会</span><strong>${repeatedCount}</strong><small>参加过两场及以上</small></div>
      <div class="warning"><span>待核实人员</span><strong>${pendingPeople}</strong><small>最近有效档案仍有缺口</small></div>
    </section>
    <section class="master-directory-layout">
      <aside class="master-directory-list panel">
        <div class="list-header"><span>跨活动人员</span><small>按最近参会排序</small></div>
        ${visible.map((entry) => {
          const participant = entry.canonical.participant;
          return `<button class="master-person-row ${entry.key === selectedMasterDirectoryKey ? "active" : ""}" data-master-person="${escapeHtml(entry.key)}" aria-pressed="${entry.key === selectedMasterDirectoryKey}">
            ${avatarMarkup(participant)}
            <span class="master-person-main"><strong>${escapeHtml(participant.name)}</strong><small>${escapeHtml(participant.company)}</small><em>${escapeHtml(participant.industry)} · ${escapeHtml(participant.city)}</em></span>
            <span class="master-person-meta"><b>${entry.eventCount}</b><small>场活动</small></span>
            ${entry.pendingCount ? `<span class="master-pending-dot" title="${entry.pendingCount}条待核实"></span>` : ""}
          </button>`;
        }).join("") || '<div class="directory-empty">没有匹配的人员</div>'}
      </aside>
      ${detail}
    </section>`;
}

function statementCard(item, type, participantId) {
  return `<article class="statement-card ${item.status === "rejected" ? "is-rejected" : ""}">
    <div class="statement-main">
      <div class="statement-top"><span class="status-stack">${originPill(item)}${statusPill(item.status)}</span><span class="statement-tools"><button class="text-button" type="button" data-edit-statement="${participantId}" data-type="${type}" data-id="${item.id}">修改</button><button class="icon-text-button danger-text" type="button" data-delete-statement="${participantId}" data-type="${type}" data-id="${item.id}" aria-label="删除这条${type === "offers" ? "供给" : "需求"}">${icon("trash", 14)} 删除</button></span></div>
      <p>${escapeHtml(item.text)}</p>
      <blockquote>${icon("quote", 14)}<span>${item.line ? `第${item.line}段：“${escapeHtml(item.quote)}”` : `依据待重新绑定：“${escapeHtml(item.quote)}”`}</span></blockquote>
    </div>
    <div class="review-actions" aria-label="人工审核">
      ${["confirmed", "verify", "rejected"].map((status) => `<button class="review-button ${item.status === status ? "selected" : ""}" data-review-item="${participantId}" data-type="${type}" data-id="${item.id}" data-status="${status}">${statusLabel(status)}</button>`).join("")}
    </div>
  </article>`;
}

function participantDetail(participant) {
  if (!participant) return '<div class="muted-empty">请选择一位参会者</div>';
  const transcriptLines = toSourceLines(participant.transcript);
  const review = calculateReviewMetrics([participant]);
  const hasPendingReview = review.pending > 0;
  const visibleGaps = effectiveParticipantGaps(participant);
  const questions = buildContextQuestions({ ...participant, gaps: visibleGaps });
  const pendingFacts = [...participant.fields, ...participant.offers, ...participant.needs].filter((item) => ["ai", "verify"].includes(item.status)).length;
  const hasTranscript = transcriptLines.length > 0;
  return `
    <div class="profile-head">
      ${avatarMarkup(participant, "large")}
      <div class="profile-identity"><div class="identity-line"><h2>${escapeHtml(participant.name)}</h2>${statusPill(hasPendingReview ? "verify" : "confirmed")}<span class="attendance-pill attendance-${escapeHtml(participant.attendanceStatus || "attended")}">${escapeHtml(attendanceLabel(participant.attendanceStatus))}</span></div><p>${escapeHtml(participant.title)} · ${escapeHtml(participant.company)}</p><span>${escapeHtml(participant.industry)} / ${escapeHtml(participant.city)}</span>${participant.phone || participant.wechat ? `<div class="profile-contact-list">${participant.phone ? `<button type="button" data-copy-text="${escapeHtml(participant.phone)}" title="复制手机号">手机 ${escapeHtml(participant.phone)}</button>` : ""}${participant.wechat ? `<button type="button" data-copy-text="${escapeHtml(participant.wechat)}" title="复制微信号">微信 ${escapeHtml(participant.wechat)}</button>` : ""}</div>` : ""}<div class="identity-actions"><button class="text-button" data-edit-identity="${participant.id}">编辑资料与照片</button><button class="text-button" data-export-participant="${participant.id}">${icon("download", 14)} 导出确认档案</button><button class="text-button danger-text" data-delete-participant="${participant.id}">删除本场档案</button></div></div>
      <div class="completeness"><strong>${review.progress}%</strong><span>人工核实进度</span><small>${review.pending ? `${review.pending} 条仍待核实` : "本档案已完成审核"}</small><div><i style="width:${review.progress}%"></i></div></div>
    </div>
    ${(participant.attendanceStatus || "attended") !== "attended" ? `<div class="attendance-profile-note status-${escapeHtml(participant.attendanceStatus)}">${icon("warning", 16)}<span><strong>${escapeHtml(attendanceLabel(participant.attendanceStatus))}</strong>：这份档案可用于邀约和关系沉淀，但不会进入本场匹配、内容审核、服务线索与正式复盘。可在“报名与到场”中更新状态。</span></div>` : ""}
    ${participant.sourceEventTitle ? `<div class="history-source-note">${icon("warning", 16)}<span>本档案从“${escapeHtml(participant.sourceEventTitle)}”历史名单带入，所有资料需在本场重新确认。${participant.sourceIsDemo ? " 来源为虚构演示数据。" : ""}</span></div>` : ""}

    <div class="profile-section">
      <div class="section-head"><div><span class="eyebrow">PROFILE FACTS</span><h3>基础信息</h3></div><small>事实状态可人工修改</small></div>
      <div class="field-grid">
        ${participant.fields.map((item) => `<article class="field-card"><div><span class="status-stack">${originPill(item)}${statusPill(item.status)}</span><button class="text-button" type="button" data-edit-field="${participant.id}" data-key="${item.key}">修改</button></div><span>${escapeHtml(item.label)}</span><strong>${escapeHtml(item.value)}</strong><small>${item.line ? `第${item.line}段：` : ""}${escapeHtml(item.quote)}</small><select class="field-status-select" data-field-status="${participant.id}" data-key="${item.key}" aria-label="更新${escapeHtml(item.label)}状态">${["confirmed", "verify", "rejected"].map((status) => `<option value="${status}" ${item.status === status ? "selected" : ""}>${statusLabel(status)}</option>`).join("")}</select></article>`).join("")}
      </div>
    </div>

    <div class="supply-demand-grid">
      <section class="profile-section">
        <div class="section-head"><div><span class="eyebrow">SUPPLY</span><h3>可以提供</h3></div><div class="section-head-actions"><button class="text-button" data-add-statement="${participant.id}" data-collection="offers" ${hasTranscript ? "" : 'disabled title="请先补充报名或访谈原始材料"'}>＋ 人工补充</button><em>${participant.offers.length}</em></div></div>
        <div class="statement-list">${participant.offers.map((item) => statementCard(item, "offers", participant.id)).join("") || `<div class="muted-empty">${hasTranscript ? "原文未提及明确供给" : "尚无原始材料，暂不能补写供给"}</div>`}</div>
      </section>
      <section class="profile-section">
        <div class="section-head"><div><span class="eyebrow">DEMAND</span><h3>正在寻找</h3></div><div class="section-head-actions"><button class="text-button" data-add-statement="${participant.id}" data-collection="needs" ${hasTranscript ? "" : 'disabled title="请先补充报名或访谈原始材料"'}>＋ 人工补充</button><em>${participant.needs.length}</em></div></div>
        <div class="statement-list">${participant.needs.map((item) => statementCard(item, "needs", participant.id)).join("") || `<div class="muted-empty">${hasTranscript ? "原文未提及明确需求" : "尚无原始材料，暂不能补写需求"}</div>`}</div>
      </section>
    </div>

    <div class="insight-grid">
      <section class="insight-card gaps"><div class="insight-title-row"><div><span class="eyebrow">INFORMATION GAPS</span><h3>待补充与待核实</h3></div><strong>${visibleGaps.length}</strong></div><p class="insight-explainer">这里专门提示原始材料缺了什么，避免运营人员拿不完整的信息直接匹配或跟进；系统不会替本人补写答案。</p>${visibleGaps.length ? `<p class="insight-callout">这些缺口会影响匹配和跟进，请优先向本人核实。</p><ul>${visibleGaps.map((gap, index) => `<li><b>${String(index + 1).padStart(2, "0")}</b>${icon("warning", 16)}<span>${escapeHtml(gap)}</span></li>`).join("")}</ul>` : `<div class="insight-cleared"><strong>自动检查暂未发现基础缺口</strong><span>${pendingFacts ? `但仍有 ${pendingFacts} 条结构化信息等待人工核实；` : "结构化信息已完成当前审核；"}这里为空不代表企业自述已经核验，也不代表信息持续有效。</span></div>`}</section>
      <section class="insight-card questions"><span class="eyebrow">FOLLOW-UP QUESTIONS</span><h3>建议追问</h3><ol>${questions.map((question) => `<li><span>${escapeHtml(question)}</span><button class="copy-icon" data-copy-text="${escapeHtml(question)}" aria-label="复制问题">${icon("copy", 14)}</button></li>`).join("")}</ol></section>
    </div>

    <div class="transcript-panel-wrap">
      <div class="transcript-panel-actions"><div><strong>原始报名 / 访谈文字</strong><small>${transcriptLines.length} 段 · 仅作为资料处理</small></div><button class="button secondary compact" type="button" data-edit-transcript="${participant.id}">${icon("edit", 15)} ${hasTranscript ? "修改原始材料" : "补充原始材料"}</button></div>
      ${hasTranscript ? `<details class="transcript-panel"><summary><span>${icon("report", 17)} 查看原文与段落编号</span><small>展开查看</small></summary><div class="transcript-lines">${transcriptLines.map((line) => `<p><b>${String(line.number).padStart(2, "0")}</b><span>${escapeHtml(line.text)}</span></p>`).join("")}</div></details>` : `<div class="transcript-empty-source"><span>${icon("report", 21)}</span><div><strong>尚未录入原始材料</strong><p>这类档案可以先用于报名和签到；到场沟通后再补充文字，系统才会生成可追溯的供需整理。</p></div></div>`}
    </div>`;
}

function renderAttendance(event) {
  const counts = {
    total: event.participants.length,
    attended: attendedParticipants(event).length,
    registered: event.participants.filter((participant) => participant.attendanceStatus === "registered").length,
    absent: event.participants.filter((participant) => participant.attendanceStatus === "absent").length,
  };
  const normalizedQuery = attendanceQuery.trim().toLocaleLowerCase("zh-CN");
  const visibleParticipants = event.participants.filter((participant) => {
    const matchesStatus = attendanceFilter === "all" || (participant.attendanceStatus || "attended") === attendanceFilter;
    const matchesQuery = [participant.name, participant.company, participant.title, participant.industry, participant.phone, participant.wechat]
      .join(" ")
      .toLocaleLowerCase("zh-CN")
      .includes(normalizedQuery);
    return matchesStatus && matchesQuery;
  });
  return `
    <section class="attendance-summary panel">
      <div><span>全部报名</span><strong>${counts.total}</strong><small>报名记录，不等于到场</small></div>
      <div class="attended"><span>已到场</span><strong>${counts.attended}</strong><small>进入本场成果统计</small></div>
      <div class="registered"><span>待确认</span><strong>${counts.registered}</strong><small>会前或签到中确认</small></div>
      <div class="absent"><span>未到场</span><strong>${counts.absent}</strong><small>保留关系，排除本场成果</small></div>
    </section>
    <section class="attendance-boundary">
      ${icon("warning", 17)}
      <div><strong>为什么要单独记录？</strong><span>报名用于邀约和关系沉淀；只有标记为“已到场”的人员，才参与供需匹配、内容草稿、服务机会和正式复盘统计。</span></div>

    </section>
    <section class="attendance-sheet panel">
      <div class="attendance-head"><div><span class="eyebrow">REGISTRATION & CHECK-IN</span><h2>${escapeHtml(event.title)} · 报名签到表</h2></div><small>状态可随现场签到即时调整</small></div>
      <div class="attendance-tools">
        <label class="search-box">${icon("search", 16)}<input name="attendanceQuery" value="${escapeHtml(attendanceQuery)}" data-action="attendance-search" aria-label="搜索报名名单" autocomplete="off" spellcheck="false" placeholder="搜索姓名、企业、行业或联系方式" /></label>
        <div class="attendance-filters" aria-label="筛选到场状态">
          ${[["all", "全部", counts.total], ["registered", "待确认", counts.registered], ["attended", "已到场", counts.attended], ["absent", "未到场", counts.absent]].map(([value, label, count]) => `<button type="button" class="filter-chip ${attendanceFilter === value ? "active" : ""}" data-attendance-filter="${value}" aria-pressed="${attendanceFilter === value}">${label}<b>${count}</b></button>`).join("")}
        </div>
        <span class="attendance-result">显示 ${visibleParticipants.length} / ${counts.total}</span>
      </div>
      <div class="attendance-list">
        ${visibleParticipants.map((participant, index) => `<article class="attendance-row">
          <span class="attendance-order">${String(index + 1).padStart(2, "0")}</span>
          ${avatarMarkup(participant)}
          <div class="attendance-person"><strong>${escapeHtml(participant.name)}</strong><span>${escapeHtml(participant.company)}</span><small>${escapeHtml(participant.title || "职务未填写")}</small></div>
          <div class="attendance-contact">${participant.phone ? `<span>手机 ${escapeHtml(participant.phone)}</span>` : ""}${participant.wechat ? `<span>微信 ${escapeHtml(participant.wechat)}</span>` : ""}${!participant.phone && !participant.wechat ? "<small>未留联系方式</small>" : ""}</div>
          <label class="attendance-selector"><span class="sr-only">${escapeHtml(participant.name)}的到场状态</span><select data-attendance-status="${participant.id}"><option value="registered" ${participant.attendanceStatus === "registered" ? "selected" : ""}>已报名·待到场</option><option value="attended" ${(participant.attendanceStatus || "attended") === "attended" ? "selected" : ""}>已到场</option><option value="absent" ${participant.attendanceStatus === "absent" ? "selected" : ""}>未到场</option></select></label>
          <button class="button ghost compact" data-open-participant="${participant.id}">查看档案</button>
        </article>`).join("") || `<div class="attendance-empty"><strong>${counts.total ? "没有匹配的报名记录" : "还没有报名记录"}</strong><span>${counts.total ? "换一个姓名、企业、联系方式或到场状态试试。" : "先录入报名企业；未到场人员也可以仅保留身份与联系方式。"}</span>${counts.total ? "" : '<button class="button primary" data-action="add-registration">录入第一家报名企业</button>'}</div>`}
      </div>
    </section>`;
}

function renderParticipants(event) {
  const filtered = event.participants.filter((participant) => [participant.name, participant.company, participant.industry, participant.phone, participant.wechat].join(" ").toLocaleLowerCase("zh-CN").includes(participantQuery.toLocaleLowerCase("zh-CN")));
  if (!filtered.some((person) => person.id === selectedParticipantId)) selectedParticipantId = filtered[0]?.id ?? null;
  const selected = findParticipant(selectedParticipantId);
  const reusableCount = directoryEntries().length;
  const toolbar = `
    <section class="toolbar-row participant-toolbar">
      <label class="search-box">${icon("search", 17)}<input name="participantQuery" value="${escapeHtml(participantQuery)}" data-action="participant-search" aria-label="搜索参会者" autocomplete="off" spellcheck="false" placeholder="搜索姓名、企业、行业或联系方式" /></label>
      <div class="result-count"><strong>${filtered.length}</strong> / ${event.participants.length} 条报名档案</div>
      <div class="participant-toolbar-actions">
        ${reusableCount ? `<button class="button secondary" data-action="open-directory">${icon("users", 17)} 从已有名单添加 <span class="button-count">${reusableCount}</span></button>` : ""}
      </div>
    </section>`;

  if (!event.participants.length) {
    return `${toolbar}
      <section class="empty-participant-onboarding panel">
        <span class="empty-kicker">START THE ROSTER</span>
        <h2>为“${escapeHtml(event.title)}”建立参会名单</h2>
        <p>已有联系人可以直接带入，新出现的企业家再录入访谈文字。历史资料带入后默认全部待核实，不会自动算作本场确认信息。</p>
        <div class="empty-action-grid">
          <button class="empty-action-card" data-action="open-directory" ${reusableCount ? "" : "disabled"}>
            <span>${icon("users", 24)}</span><strong>从已有名单选择</strong><small>${reusableCount ? `有 ${reusableCount} 位可添加` : "暂无其他活动的历史名单"}</small>
          </button>
          <button class="empty-action-card primary-card" data-action="add-participant">
            <span>${icon("plus", 24)}</span><strong>录入新参会者</strong><small>粘贴本场报名信息或访谈文字</small>
          </button>
          <button class="empty-action-card" data-action="open-roster-import">
            <span>${icon("download", 24)}</span><strong>批量导入报名表</strong><small>Excel / CSV 查重后写入本场</small>
          </button>
        </div>
      </section>`;
  }
  return `
    ${toolbar}
    <section class="participant-layout">
      <aside class="participant-list panel">
        <div class="list-header"><span>参会者</span><small>点击查看档案</small></div>
        ${filtered.map((participant) => {
          const pending = [...participant.fields, ...participant.offers, ...participant.needs].filter((item) => ["ai", "verify"].includes(item.status)).length;
          return `<button class="participant-row ${participant.id === selectedParticipantId ? "active" : ""}" data-open-participant="${participant.id}" aria-pressed="${participant.id === selectedParticipantId}">${avatarMarkup(participant)}<span class="participant-row-main"><strong>${escapeHtml(participant.name)}</strong><small>${escapeHtml(participant.company)}</small><em>${escapeHtml(participant.industry)} · ${escapeHtml(attendanceLabel(participant.attendanceStatus))}</em></span><span class="pending-count ${pending ? "" : "clear"}">${pending || "✓"}</span></button>`;
        }).join("") || '<div class="muted-empty">没有匹配结果</div>'}
      </aside>
      <article class="participant-detail panel">${selected ? participantDetail(selected) : '<div class="search-empty"><span class="empty-search-icon">' + icon("search", 25) + '</span><h2>没有匹配的参会者</h2><p>试试姓名、企业或行业关键词，或清空搜索查看本场全部档案。</p><button class="button secondary" data-action="clear-participant-search">清空搜索</button></div>'}</article>
    </section>`;
}

function renderMatches(event) {
  const counts = ["pending", "accepted", "rejected"].map((status) => [status, event.matches.filter((item) => item.status === status).length]);
  const staleCount = event.matches.filter((item) => item.stale).length;
  return `
    ${staleCount ? `<section class="stale-match-notice">${icon("warning", 17)}<div><strong>${staleCount} 组候选依据已变化</strong><span>相关供给或需求被修改、否定后，旧候选已退回待判断。</span></div><button class="button secondary compact" data-action="rebuild-matches">重新生成未决候选</button></section>` : ""}
    <section class="summary-strip">
      ${counts.map(([status, count]) => `<div><span>${statusLabel(status)}</span><strong>${count}</strong></div>`).join("")}
      <p>${icon("warning", 16)} 匹配只代表文字层面的供需重合，不代表对方可靠或一定成交。</p>
    </section>
    <section class="match-list">
      ${event.matches.map((match, index) => {
        const provider = findParticipant(match.providerId);
        const receiver = findParticipant(match.receiverId);
        const acceptanceBlockers = getMatchAcceptanceBlockers(match, event.participants);
        const acceptanceReady = acceptanceBlockers.length === 0;
        return `<article class="match-card panel reveal ${match.status} ${match.stale ? "is-stale" : ""}" style="--delay:${index * 60}ms">
          <div class="match-score"><strong>${match.evidence.length}</strong><span>条双方原文证据</span></div>
          <div class="match-body">
            <div class="match-meta"><div class="match-statuses">${statusPill(match.status)}${match.stale ? '<span class="status-pill status-revision"><i></i>依据已变化</span>' : ""}${match.status !== "rejected" ? `<span class="match-readiness ${acceptanceReady ? "ready" : "blocked"}">${acceptanceReady ? "依据已确认，可引荐" : `待确认 ${acceptanceBlockers.length} 项`}</span>` : ""}</div><span>${match.tags.map((tag) => `#${escapeHtml(tag)}`).join(" ")}</span></div>
            <h3>${escapeHtml(match.title)}</h3>
            <p>${escapeHtml(match.rationale)}</p>
            ${match.migrationNote ? `<p class="match-migration-note">${icon("warning", 14)} ${escapeHtml(match.migrationNote)}</p>` : ""}
            <div class="match-people">
              <button data-open-participant="${provider?.id}" class="person-chip">${avatarMarkup(provider)}<span><small>供给方</small><strong>${escapeHtml(provider?.name)}</strong></span></button>
              <div class="match-arrow">${icon("arrow", 18)}</div>
              <button data-open-participant="${receiver?.id}" class="person-chip">${avatarMarkup(receiver)}<span><small>需求方</small><strong>${escapeHtml(receiver?.name)}</strong></span></button>
            </div>
            <div class="evidence-pair">${match.evidence.map((item) => { const person = findParticipant(item.participantId); return `<blockquote><b>${escapeHtml(person?.name)}</b><span>“${escapeHtml(item.quote)}”</span></blockquote>`; }).join("")}</div>
            <div class="conditions"><strong>引荐前必须确认</strong>${match.conditions.map((condition) => `<span>${condition}</span>`).join("")}</div>
            ${!acceptanceReady && match.status !== "rejected" ? `<p class="match-blocker-copy">${icon("warning", 14)} ${escapeHtml(acceptanceBlockers.join("；"))}</p>` : ""}
          </div>
          <div class="decision-rail">
            ${[["accepted", "接受引荐"], ["pending", "暂不确定"], ["rejected", "拒绝匹配"]].map(([status, label]) => `<button class="decision-button ${match.status === status ? "selected" : ""}" data-match-id="${match.id}" data-status="${status}">${label}</button>`).join("")}
          </div>
        </article>`;
      }).join("") || '<div class="empty-state panel"><h2>暂无匹配候选</h2><p>录入更多参会者并确认供需信息后再生成候选。</p></div>'}
    </section>`;
}

function renderServices(event) {
  const confirmed = event.opportunities.filter((item) => item.status === "confirmed").length;
  const catalog = state.settings.serviceCatalog;
  return `
    <section class="services-layout">
      <aside class="service-catalog panel">
        <div class="section-head"><div><span class="eyebrow">CATALOG</span><h3>演示服务目录</h3></div><button class="icon-button small" data-action="open-services" aria-label="编辑演示服务目录">${icon("edit", 15)}</button></div>
        <p class="boundary-copy">此目录可编辑，不代表九疆集团真实服务范围与报价。</p>
        <div class="catalog-list">${catalog.map((service, index) => `<div><b>${String(index + 1).padStart(2, "0")}</b><span>${escapeHtml(service.name)}</span></div>`).join("")}</div>
        <div class="catalog-foot"><strong>${confirmed}</strong><span>条已人工确认服务线索</span></div>
      </aside>
      <section class="opportunity-list">
        <div class="summary-strip service-summary"><div><span>全部机会</span><strong>${event.opportunities.length}</strong></div><div><span>人工确认</span><strong>${confirmed}</strong></div><div><span>需要复核</span><strong>${event.opportunities.filter((item) => item.status === "needs-review").length}</strong></div><p>关键词命中不等于购买意愿。</p></div>
        ${event.opportunities.map((opportunity, index) => {
          const participant = findParticipant(opportunity.participantId);
          const service = catalog.find((item) => item.id === opportunity.serviceId);
          return `<article class="opportunity-card panel reveal" style="--delay:${index * 55}ms">
            <div class="opportunity-head"><div>${avatarMarkup(participant)}<span><strong>${escapeHtml(participant?.name)}</strong><small>${escapeHtml(participant?.company)}</small></span></div><div>${statusPill(opportunity.level)} ${statusPill(opportunity.status)}</div></div>
            <span class="service-label">${escapeHtml(service?.name || "服务目录已调整")}</span>
            <h3>${escapeHtml(opportunity.title)}</h3>
            <p>${escapeHtml(opportunity.rationale)}</p>
            <blockquote>${icon("quote", 14)}“${escapeHtml(opportunity.evidence)}”</blockquote>
            <div class="opportunity-actions">
              <button class="button small ${opportunity.status === "confirmed" ? "primary" : "ghost"}" data-opportunity-id="${opportunity.id}" data-status="confirmed">确认线索</button>
              <button class="button small ${opportunity.status === "needs-review" ? "secondary" : "ghost"}" data-opportunity-id="${opportunity.id}" data-status="needs-review">继续核实</button>
              <button class="button small ghost danger-text" data-opportunity-id="${opportunity.id}" data-status="rejected">排除</button>
            </div>
          </article>`;
        }).join("") || '<div class="empty-state panel"><h2>暂无服务机会</h2><p>服务机会必须有原文依据，并由工作人员确认。</p></div>'}
      </section>
    </section>`;
}

function renderTasks(event) {
  const columns = [
    ["todo", "待联系", "先确认资料与合作意愿"],
    ["doing", "沟通中", "已有负责人正在推进"],
    ["done", "已完成", "记录结果，不等于成交"],
    ["invalid", "无效", "取消、拒绝或风险动作"],
  ];
  const openTasks = event.tasks.filter((task) => ["todo", "doing"].includes(task.status));
  const overdueTasks = openTasks.filter(isTaskOverdue);
  const unassignedTasks = openTasks.filter((task) => !task.assignee || ["待分配", "—"].includes(task.assignee));
  const visibleTasks = taskFilter === "overdue" ? overdueTasks : taskFilter === "unassigned" ? unassignedTasks : event.tasks;
  return `
    <section class="toolbar-row">
      <div class="result-count"><strong>${visibleTasks.length}</strong> / ${event.tasks.length} 项跟进任务</div>
      <div class="task-filters" aria-label="筛选跟进任务">${[["all", "全部任务", event.tasks.length], ["overdue", "已逾期", overdueTasks.length], ["unassigned", "待分配", unassignedTasks.length]].map(([value, label, count]) => `<button class="filter-chip ${taskFilter === value ? "active" : ""}" data-task-filter="${value}" aria-pressed="${taskFilter === value}">${label}<b>${count}</b></button>`).join("")}</div>

    </section>
    <section class="task-health-summary">
      <div><span>推进中</span><strong>${openTasks.length}</strong><small>待联系＋沟通中</small></div>
      <div class="${overdueTasks.length ? "warning" : ""}"><span>已逾期</span><strong>${overdueTasks.length}</strong><small>${overdueTasks.length ? "需要重新确定日期" : "当前没有逾期任务"}</small></div>
      <div class="${unassignedTasks.length ? "warning" : ""}"><span>待分配</span><strong>${unassignedTasks.length}</strong><small>${unassignedTasks.length ? "还没有明确负责人" : "进行中任务均已分配"}</small></div>
      <p>${icon("warning", 16)} “已完成”只表示动作执行完毕，不代表合作成交。</p>
    </section>
    ${taskFilter !== "all" && !visibleTasks.length ? `<div class="task-filter-empty panel"><h2>${taskFilter === "unassigned" ? "没有待分配任务" : "没有逾期任务"}</h2><p>当前筛选没有匹配项，可返回全部任务继续查看。</p><button class="button secondary" data-task-filter="all">查看全部任务</button></div>` : ""}
    <section class="kanban-board" ${taskFilter !== "all" && !visibleTasks.length ? "hidden" : ""}>
      ${columns.map(([status, label, hint]) => {
        const tasks = sortTasksByUrgency(visibleTasks.filter((task) => task.status === status));
        return `<section class="kanban-column status-column-${status}"><div class="kanban-head"><div><span>${label}</span><small>${hint}</small></div><b>${tasks.length}</b></div><div class="kanban-stack">${tasks.map((task) => {
          const participant = findParticipant(task.participantId);
          const taskResult = task.status === "invalid" ? (task.invalidReason || task.result) : task.result;
          return `<article class="task-card ${isTaskOverdue(task) ? "is-overdue" : ""}"><div class="task-card-top"><div class="task-kind">${escapeHtml(task.kind)}</div><button class="text-button" type="button" data-edit-task="${task.id}">编辑</button></div><h3>${escapeHtml(task.title)}</h3>${participant ? `<button class="task-person" data-open-participant="${participant.id}">${avatarMarkup(participant, "tiny")}${escapeHtml(participant.name)}</button>` : '<span class="task-person activity-level"><span class="avatar tiny tone-green">会</span>活动级任务</span>'}${taskResult ? `<p class="task-result"><b>${task.status === "invalid" ? "失效原因" : "执行结果"}</b>${escapeHtml(taskResult)}</p>` : ""}<div class="task-details"><span>负责人 · ${escapeHtml(task.assignee || "待分配")}</span><time>${isTaskOverdue(task) ? '<b>已逾期</b>' : ""}${escapeHtml(task.due || "日期待定")}</time></div><select data-task-id="${task.id}" aria-label="更新任务状态">${columns.map(([optionStatus, optionLabel]) => `<option value="${optionStatus}" ${task.status === optionStatus ? "selected" : ""}>移至：${optionLabel}</option>`).join("")}</select></article>`;
        }).join("") || '<div class="column-empty">暂无任务</div>'}</div></section>`;
      }).join("")}
    </section>`;
}

function renderContent(event) {
  if (!event.contentDrafts.find((item) => item.id === selectedContentId)) selectedContentId = event.contentDrafts[0]?.id ?? null;
  const selected = event.contentDrafts.find((item) => item.id === selectedContentId);
  const participant = selected ? findParticipant(selected.participantId) : null;
  const participantSourceLines = toSourceLines(participant?.transcript || "");
  const approvalBlockers = selected ? getContentApprovalBlockers(selected, participant) : [];
  const contentCounts = {
    draft: event.contentDrafts.filter((item) => !item.status || item.status === "draft").length,
    approved: event.contentDrafts.filter((item) => item.status === "approved").length,
    revision: event.contentDrafts.filter((item) => item.status === "revision").length,
  };
  return `
    <section class="content-workflow-summary">
      <div><span>待审核</span><strong>${contentCounts.draft}</strong></div>
      <div><span>已审核</span><strong>${contentCounts.approved}</strong></div>
      <div><span>退回修改</span><strong>${contentCounts.revision}</strong></div>
      <p>${icon("warning", 16)} 人工审核只确认内容可用，不证明企业自述真实。</p>
    </section>
    <section class="content-layout">
      <aside class="content-list panel">
        <div class="list-header"><span>本地规则草稿</span><small>${event.contentDrafts.length} 份</small></div>
        ${event.contentDrafts.map((draft) => { const person = findParticipant(draft.participantId); const draftStatus = draft.status || "draft"; return `<button class="content-list-item ${draft.id === selectedContentId ? "active" : ""}" data-content-id="${draft.id}">${avatarMarkup(person)}<span><span class="content-list-title"><strong>${escapeHtml(person?.name)}</strong>${statusPill(draftStatus)}</span><small>${escapeHtml(draft.headline)}</small></span></button>`; }).join("") || '<div class="muted-empty">暂无内容草稿</div>'}
      </aside>
      <article class="content-editor panel">
        ${selected ? `
          <div class="content-warning status-${escapeHtml(selected.status || "draft")}">${icon(selected.status === "approved" ? "check" : "warning", 17)}<span><strong>${selected.status === "approved" ? "工作人员已审核" : selected.status === "revision" ? "已退回修改" : approvalBlockers.length ? `暂不能通过：${approvalBlockers.length}项引用事实未确认` : "引用事实已确认，可进行内容审核"}</strong> · ${selected.status === "approved" ? "仍只代表内容通过，不证明其中企业自述真实" : selected.status === "revision" ? "修改后会自动回到待审核状态" : approvalBlockers.length ? "先回到参会者档案完成核实，再审核草稿" : "仍需检查表述、隐私和发布授权"}</span>${participant && approvalBlockers.length ? `<button class="button secondary compact" data-open-participant="${participant.id}">前往核实 ${icon("arrow", 14)}</button>` : ""}</div>
          <div class="editor-head"><div><span class="eyebrow">CONTENT DRAFT</span><h2>${escapeHtml(participant?.name)}的访谈内容包</h2></div><div class="editor-actions"><button class="button ghost compact" data-copy-content="${selected.id}">${icon("copy", 15)} 复制全部</button>${selected.status === "approved" ? `<button class="button secondary compact" data-content-status="${selected.id}" data-status="draft">撤回审核</button>` : `<button class="button ghost compact danger-text" data-content-status="${selected.id}" data-status="revision">退回修改</button><button class="button primary compact" data-content-status="${selected.id}" data-status="approved" ${approvalBlockers.length ? `disabled title="还有${approvalBlockers.length}项引用事实未确认"` : ""}>${icon("check", 15)} 标记已审核</button>`}</div></div>
          <section class="draft-block"><div><span>短视频标题</span><button class="text-button" data-edit-content="${selected.id}" data-field="headline">修改</button></div><h3>${escapeHtml(selected.headline)}</h3></section>
          <section class="draft-block"><div><span>视频 / 图文简介</span><button class="text-button" data-edit-content="${selected.id}" data-field="summary">修改</button></div><p>${escapeHtml(selected.summary)}</p></section>
          <section class="draft-block accent"><div><span>短视频开场</span><button class="text-button" data-edit-content="${selected.id}" data-field="shortVideo">修改</button></div><blockquote>${escapeHtml(selected.shortVideo)}</blockquote></section>
          <section class="source-check"><span class="eyebrow">SOURCE CHECK</span><h3>引用依据</h3><div>${selected.sourceLines.map((lineNumber) => { const line = participantSourceLines.find((item) => item.number === lineNumber)?.text; const linked = [...(participant?.offers || []), ...(participant?.needs || [])].filter((item) => item.line === lineNumber); const confirmed = Boolean(line) && linked.length > 0 && linked.every((item) => item.status === "confirmed" && !item.sourceOutdated); return `<p><b>${String(lineNumber).padStart(2, "0")}</b><span>${escapeHtml(line || "原始段落已被修改，请重新核实")}</span><em class="source-review-state ${confirmed ? "confirmed" : "pending"}">${!line ? "原文已缺失" : !linked.length ? "原始资料段落" : confirmed ? "引用事实已确认" : "引用事实待核实"}</em></p>`; }).join("")}</div></section>
        ` : '<div class="empty-state"><h2>暂无内容草稿</h2><p>录入参会者后，系统会基于同一份材料生成待审核草稿。</p></div>'}
      </article>
    </section>`;
}

function renderReview(event) {
  const stats = officialStats(event);
  const attendees = attendedParticipants(event);
  const attendeeIds = new Set(attendees.map((participant) => participant.id));
  const confirmedStatements = attendees.reduce((sum, participant) => sum + [...participant.fields, ...participant.offers, ...participant.needs].filter((item) => item.status === "confirmed").length, 0);
  const pendingReview = attendees.reduce((sum, participant) => sum + [...participant.fields, ...participant.offers, ...participant.needs].filter((item) => ["ai", "verify"].includes(item.status)).length, 0);
  const completedOfficialTasks = event.tasks.filter((item) => item.status === "done" && (!item.participantId || attendeeIds.has(item.participantId)));
  const completedTasks = completedOfficialTasks.length;
  const approvedDrafts = event.contentDrafts.filter((item) => item.status === "approved" && attendeeIds.has(item.participantId));
  return `
    <section class="report-sheet panel">
      <header class="report-header"><div><span class="eyebrow">EVENT REVIEW / ${event.isDemo ? "DEMO" : "INTERNAL"}</span><h2>${escapeHtml(event.title)} · 活动复盘</h2><p>${escapeHtml(formatDate(event.date))} / ${escapeHtml(event.location)} · ${escapeHtml(eventStatusLabel(event.status))}</p></div></header>
      <div class="report-boundary"><b>口径说明</b><span>${event.isDemo ? "本报告使用虚构演示数据；" : "本报告使用当前浏览器中的内部活动资料；"}未到场人员、未确认信息、AI推测和被拒绝匹配均不计入正式成果。</span></div>
      <div class="report-number-grid">
        <div><strong>${stats.people}/${stats.registrations}</strong><span>到场 / 报名</span></div>
        <div><strong>${confirmedStatements}</strong><span>已确认信息</span></div>
        <div><strong>${stats.acceptedMatches}</strong><span>接受引荐候选</span></div>
        <div><strong>${stats.confirmedLeads}</strong><span>确认服务线索</span></div>
        <div><strong>${completedTasks}</strong><span>完成跟进任务</span></div>
        <div class="warning-number"><strong>${pendingReview}</strong><span>仍待人工复核</span></div>
      </div>
      <section class="report-section"><div class="section-head"><div><span class="eyebrow">CONFIRMED DEMAND</span><h3>已确认需求</h3></div><b>${stats.confirmedNeeds}</b></div><div class="report-list">${attendees.flatMap((participant) => participant.needs.filter((item) => item.status === "confirmed").map((item) => `<div>${avatarMarkup(participant, "tiny")}<strong>${escapeHtml(participant.name)}</strong><p>${escapeHtml(item.text)}</p><small>原文第${item.line}段</small></div>`)).join("") || '<div class="muted-empty">暂无已确认需求</div>'}</div></section>
      <section class="report-section"><div class="section-head"><div><span class="eyebrow">CONFIRMED SERVICE LEADS</span><h3>已确认集团服务线索</h3></div><b>${stats.confirmedLeads}</b></div><div class="report-list">${event.opportunities.filter((item) => item.status === "confirmed" && attendeeIds.has(item.participantId)).map((item) => { const participant = findParticipant(item.participantId); return `<div>${avatarMarkup(participant, "tiny")}<strong>${escapeHtml(participant?.name || "未知")}</strong><p>${escapeHtml(item.title)}<small class="report-result">原文：${escapeHtml(item.evidence)}</small></p><small>线索，不等于成交</small></div>`; }).join("") || '<div class="muted-empty">暂无已确认服务线索</div>'}</div></section>
      <section class="report-section"><div class="section-head"><div><span class="eyebrow">ACCEPTED INTRODUCTIONS</span><h3>已接受引荐候选</h3></div><b>${stats.acceptedMatches}</b></div><div class="report-list">${event.matches.filter((match) => match.status === "accepted" && attendeeIds.has(match.providerId) && attendeeIds.has(match.receiverId)).map((match) => { const provider = findParticipant(match.providerId); const receiver = findParticipant(match.receiverId); return `<div><span class="task-state doing"></span><strong>${escapeHtml(provider?.name || "供给方")} → ${escapeHtml(receiver?.name || "需求方")}</strong><p>${escapeHtml(match.title)}<small class="report-result">${escapeHtml(match.rationale)}</small></p><small>${match.evidence.length}条双方原文证据</small></div>`; }).join("") || '<div class="muted-empty">暂无已接受引荐候选</div>'}</div></section>
      <section class="report-section"><div class="section-head"><div><span class="eyebrow">NEXT ACTIONS</span><h3>未完成跟进</h3></div><b>${stats.pendingTasks}</b></div><div class="report-list">${sortTasksByUrgency(event.tasks.filter((task) => ["todo", "doing"].includes(task.status))).map((task) => `<div><span class="task-state ${task.status}"></span><strong>${escapeHtml(task.assignee)}</strong><p>${escapeHtml(task.title)}</p><small>${isTaskOverdue(task) ? '<b class="report-overdue">已逾期</b>' : ""}${escapeHtml(task.due)}</small></div>`).join("") || '<div class="muted-empty">暂无未完成任务</div>'}</div></section>
      <section class="report-section"><div class="section-head"><div><span class="eyebrow">ACTION RECORDS</span><h3>已完成动作与结果</h3></div><b>${completedTasks}</b></div><div class="report-list">${completedOfficialTasks.map((task) => `<div><span class="task-state done"></span><strong>${escapeHtml(task.assignee)}</strong><p>${escapeHtml(task.title)}${task.result ? `<small class="report-result">结果：${escapeHtml(task.result)}</small>` : '<small class="report-result warning-text">结果尚未补录</small>'}</p><small>${escapeHtml(task.due)}</small></div>`).join("") || '<div class="muted-empty">暂无已完成动作</div>'}</div></section>
      <section class="report-section"><div class="section-head"><div><span class="eyebrow">APPROVED CONTENT</span><h3>已审核内容草稿</h3></div><b>${approvedDrafts.length}</b></div><div class="report-list">${approvedDrafts.map((draft) => { const participant = findParticipant(draft.participantId); return `<div>${avatarMarkup(participant, "tiny")}<strong>${escapeHtml(participant?.name || "未知")}</strong><p>${escapeHtml(draft.headline)}</p><small>内容通过，不代表自述真实</small></div>`; }).join("") || '<div class="muted-empty">暂无已审核内容草稿</div>'}</div></section>
      <footer class="report-footer"><span>生成于浏览器本地 · 不代表老板邦或九疆集团官方结论</span><div><button class="button ghost danger-text" data-action="delete-event">${icon("trash", 15)} 删除本场活动</button></div></footer>
    </section>`;
}

function render() {
  const event = currentEvent();
  renderSidebar();
  renderTopbar();
  if (!event) {
    main.innerHTML = renderPageHeading(null) + renderEmpty();
    return;
  }
  const renderers = {
    dashboard: renderDashboard,
    activities: renderActivities,
    directory: renderMasterDirectory,
    attendance: renderAttendance,
    participants: renderParticipants,
    matches: renderMatches,
    services: renderServices,
    tasks: renderTasks,
    content: renderContent,
    review: renderReview,
  };
  main.innerHTML = renderPageHeading(event) + (renderers[activeView] || renderDashboard)(event);
  main.scrollTop = 0;
}

function setView(view) {
  activeView = view;
  if (location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
  render();
  document.querySelector("#main")?.focus({ preventScroll: true });
}

function updateReviewItem(participantId, type, itemId, status) {
  const participant = findParticipant(participantId);
  const collection = participant?.[type];
  const item = collection?.find((entry) => entry.id === itemId);
  if (!item) return;
  if (status === "confirmed" && ["offers", "needs"].includes(type) && (item.sourceOutdated || !Number.isInteger(item.line) || item.line < 1)) {
    showToast("这条内容的原文依据已失效，请先点“修改”并重新选择原文段落", "warning");
    return;
  }
  item.status = status;
  item.reviewedAt = new Date().toISOString();
  const affectsSupplyDemand = ["offers", "needs"].includes(type);
  const staleDrafts = status !== "confirmed" && affectsSupplyDemand ? invalidateApprovedDrafts(currentEvent().contentDrafts, participantId) : 0;
  const staleMatches = status !== "confirmed" && affectsSupplyDemand ? invalidateParticipantMatches(participantId) : 0;
  saveState();
  render();
  showToast(`已标记为“${statusLabel(status)}”${staleDrafts ? `；${staleDrafts}份已审核草稿已退回修改` : ""}${staleMatches ? `；${staleMatches}组匹配需重算` : ""}`);
}

function invalidateParticipantMatches(participantId) {
  const activeEvent = currentEvent();
  if (!activeEvent) return 0;
  const changedIds = markParticipantMatchesStale(activeEvent, participantId);
  changedIds.forEach((matchId) => {
    reconcileLinkedTask(activeEvent.tasks, {
      sourceKey: "sourceMatchId",
      sourceId: matchId,
      enabled: false,
      createTask: () => ({}),
    });
  });
  return changedIds.length;
}

function updateAttendanceStatus(participantId, nextStatus) {
  const activeEvent = currentEvent();
  const participant = findParticipant(participantId);
  if (!activeEvent || !participant || !["registered", "attended", "absent"].includes(nextStatus)) return;
  const previousStatus = participant.attendanceStatus || "attended";
  if (previousStatus === nextStatus) return;
  participant.attendanceStatus = nextStatus;
  let matchCount = 0;
  if (nextStatus !== "attended") {
    invalidateParticipantMatches(participantId);
    invalidateApprovedDrafts(activeEvent.contentDrafts, participantId);
    activeEvent.opportunities.filter((item) => item.participantId === participantId).forEach((item) => {
      if (item.status === "confirmed") item.status = "needs-review";
      reconcileLinkedTask(activeEvent.tasks, { sourceKey: "sourceOpportunityId", sourceId: item.id, enabled: false, createTask: () => ({}) });
    });
  } else {
    const existingPairKeys = new Set(activeEvent.matches.map((match) => [match.providerId, match.receiverId].sort().join("|")));
    const newMatches = suggestMatches(participant, attendedParticipants(activeEvent).filter((item) => item.id !== participantId))
      .filter((match) => !existingPairKeys.has([match.providerId, match.receiverId].sort().join("|")));
    activeEvent.matches.push(...newMatches);
    matchCount = newMatches.length;
    if (participant.transcript && !activeEvent.contentDrafts.some((draft) => draft.participantId === participantId)) {
      const refreshed = analyzeTranscript({
        name: participant.name,
        company: participant.company,
        title: participant.title,
        city: participant.city === "待确认" ? "" : participant.city,
        transcript: participant.transcript,
        serviceCatalog: state.settings.serviceCatalog,
      });
      refreshed.opportunities.forEach((item) => activeEvent.opportunities.push({ ...item, id: createId("op"), participantId }));
      activeEvent.contentDrafts.push({ ...refreshed.contentDraft, id: createId("content"), participantId });
    }
  }
  saveState();
  render();
  showToast(`${participant.name}已标记为“${attendanceLabel(nextStatus)}”${matchCount ? `，新增 ${matchCount} 组待确认匹配` : ""}`);
}

function updateMatch(id, status) {
  const match = currentEvent()?.matches.find((item) => item.id === id);
  if (!match) return;
  const provider = findParticipant(match.providerId);
  const receiver = findParticipant(match.receiverId);
  const acceptanceBlockers = status === "accepted" ? getMatchAcceptanceBlockers(match, currentEvent().participants) : [];
  if (acceptanceBlockers.length) {
    showToast(`暂不能接受引荐：${acceptanceBlockers.slice(0, 2).join("；")}`, "warning");
    render();
    return;
  }
  delete match.migrationNote;
  match.status = status;
  const taskResult = reconcileLinkedTask(currentEvent().tasks, {
    sourceKey: "sourceMatchId",
    sourceId: match.id,
    enabled: status === "accepted",
    createTask: () => ({
      id: createId("task"),
      title: `核实条件并安排${provider?.name || "供给方"}与${receiver?.name || "需求方"}引荐`,
      participantId: provider?.id || "",
      assignee: "待分配",
      due: inputDateFromNow(2),
      status: "todo",
      kind: "资源引荐",
      sourceMatchId: match.id,
    }),
  });
  saveState();
  render();
  const taskNote = taskResult === "created" ? "，并已生成引荐任务" : taskResult === "reactivated" ? "，原引荐任务已重新启用" : taskResult === "invalidated" ? "，未完成的关联任务已标为无效" : "";
  showToast(`匹配已更新为“${statusLabel(status)}”${taskNote}`);
}

function updateOpportunity(id, status) {
  const item = currentEvent()?.opportunities.find((opportunity) => opportunity.id === id);
  if (!item) return;
  const participant = findParticipant(item.participantId);
  if (status === "confirmed" && (!participant || (participant.attendanceStatus || "attended") !== "attended")) {
    showToast("只有已到场人员的服务机会才能计入本场确认线索", "warning");
    render();
    return;
  }
  item.status = status;
  const taskResult = reconcileLinkedTask(currentEvent().tasks, {
    sourceKey: "sourceOpportunityId",
    sourceId: item.id,
    enabled: status === "confirmed",
    createTask: () => ({
      id: createId("task"),
      title: `跟进${participant?.name || "参会者"}：${item.title}`,
      participantId: participant?.id || "",
      assignee: "待分配",
      due: inputDateFromNow(2),
      status: "todo",
      kind: "服务跟进",
      sourceOpportunityId: item.id,
    }),
  });
  saveState();
  render();
  const taskNote = taskResult === "created" ? "，并已生成跟进任务" : taskResult === "reactivated" ? "，原跟进任务已重新启用" : taskResult === "invalidated" ? "，未完成的关联任务已标为无效" : "";
  showToast(`服务机会已更新为“${statusLabel(status)}”${taskNote}`);
}

function editField(participantId, key) {
  const item = findParticipant(participantId)?.fields.find((entry) => entry.key === key);
  if (!item) return;
  openEditDialog({
    kind: "field",
    participantId,
    key,
    title: `修改“${item.label}”`,
    label: "人工确认后的内容",
    value: item.value,
    hint: "原始访谈依据会保留。保存后，该字段将标记为“人工录入＋已确认”。",
  });
}

function openIdentityDialog(participantId) {
  const participant = findParticipant(participantId);
  if (!participant) return;
  const form = document.querySelector("#identity-form");
  form.reset();
  pendingIdentityPhoto = null;
  form.elements.participantId.value = participant.id;
  form.elements.name.value = participant.name;
  form.elements.company.value = participant.company;
  form.elements.title.value = participant.title || "";
  form.elements.phone.value = participant.phone || "";
  form.elements.wechat.value = participant.wechat || "";
  updateIdentityPhotoPreview(participant.photo || "", participant.name);
  openDialog(identityDialog);
}

function openTranscriptDialog(participantId) {
  const participant = findParticipant(participantId);
  if (!participant) return;
  const form = document.querySelector("#transcript-form");
  form.reset();
  form.elements.participantId.value = participant.id;
  form.elements.transcript.value = participant.transcript || "";
  document.querySelector("#transcript-dialog-title").textContent = participant.transcript
    ? `修改${participant.name}的原始材料`
    : `补充${participant.name}的原始材料`;
  openDialog(transcriptDialog);
  requestAnimationFrame(() => form.elements.transcript.focus());
}

function updateIdentityPhotoPreview(photo, name = "") {
  const preview = document.querySelector("#identity-photo-preview");
  const removeButton = document.querySelector("#remove-identity-photo");
  if (!preview || !removeButton) return;
  preview.innerHTML = photo
    ? `<img src="${escapeHtml(photo)}" alt="${escapeHtml(name ? `${name}的照片预览` : "照片预览")}" width="112" height="112" />`
    : `<span>${escapeHtml(initials(name || "暂无"))}</span>`;
  removeButton.hidden = !photo;
}

function resizeIdentityPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      reject(new Error("请选择JPG、PNG或WebP图片"));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error("照片不能超过8MB"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("照片读取失败"));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("无法识别这张图片"));
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 384;
        canvas.height = 384;
        const context = canvas.getContext("2d");
        const side = Math.min(image.naturalWidth, image.naturalHeight);
        const sourceX = (image.naturalWidth - side) / 2;
        const sourceY = (image.naturalHeight - side) / 2;
        context.drawImage(image, sourceX, sourceY, side, side, 0, 0, 384, 384);
        let dataUrl = canvas.toDataURL("image/jpeg", 0.78);
        if (dataUrl.length > 260000) dataUrl = canvas.toDataURL("image/jpeg", 0.64);
        resolve(dataUrl);
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function openParticipantDialog(defaultAttendance = "attended") {
  if (!currentEvent()) return;
  const form = document.querySelector("#participant-form");
  form.reset();
  participantIntakeDefaultAttendance = defaultAttendance;
  form.elements.attendanceStatus.value = defaultAttendance;
  document.querySelector("#participant-dialog-title").textContent = defaultAttendance === "registered" ? "录入报名企业" : "录入参会者与访谈文字";
  openDialog(participantDialog);
  requestAnimationFrame(() => form.elements.name.focus());
}

function setRosterFileState(message, detail, tone = "default") {
  const element = document.querySelector("#roster-file-state");
  element.className = `roster-file-state ${tone === "default" ? "" : `is-${tone}`}`.trim();
  element.innerHTML = `<span>${escapeHtml(message)}</span><small>${escapeHtml(detail)}</small>`;
}

function openRosterImportDialog() {
  const activeEvent = currentEvent();
  if (!activeEvent) return;
  pendingRosterImport = null;
  rosterImportForm.reset();
  rosterImportWorkspace.hidden = true;
  rosterMappingGrid.innerHTML = "";
  rosterPreviewBody.innerHTML = "";
  rosterPagination.innerHTML = "";
  rosterImportSummary.innerHTML = "";
  rosterImportAlert.hidden = true;
  commitRosterImportButton.disabled = true;
  document.querySelector("#roster-import-event-label").textContent = `导入到：${activeEvent.title}`;
  setRosterFileState("尚未选择文件", "支持 .xlsx 与 UTF-8 编码的 .csv；旧版 .xls 请先另存为 .xlsx。");
  openDialog(rosterImportDialog);
}

function downloadRosterTemplate() {
  const headers = ["姓名", "企业名称", "职务", "城市", "手机号", "微信号", "到场状态", "报名备注"];
  const guide = ["张三", "某某企业（请替换示例）", "总经理", "乌鲁木齐", "13800000000", "wechat_id", "已报名", "这列只作内部备注，不会当作访谈原文"];
  const content = `\uFEFF${headers.map(csvEscape).join(",")}\n${guide.map(csvEscape).join(",")}`;
  downloadBlob(new Blob([content], { type: "text/csv;charset=utf-8" }), "报名名单批量导入模板.csv");
  showToast("模板已下载；填写后请删除示例行或替换为真实报名信息");
}

function rosterStatusMeta(row) {
  if (row.status === "ready") return ["可导入", "ready", "未发现已有档案"];
  if (row.status === "duplicate-current") return ["本场已存在", "current", row.bestCandidate?.reason || "强重复"];
  if (row.status === "duplicate-history") return ["历史强重复", "duplicate", row.bestCandidate?.reason || "强重复"];
  if (row.status === "possible-duplicate") return ["疑似重复", "review", row.bestCandidate?.reason || "需要人工判断"];
  return ["异常", "error", row.errors.join("；") || "请检查数据"];
}

function rosterActionOptions(row) {
  if (row.status === "error") return '<option value="skip">跳过异常行</option>';
  if (row.status === "duplicate-current") return '<option value="skip">跳过（本场已有）</option>';
  const reuseOption = row.bestCandidate && !row.bestCandidate.person.active ? '<option value="reuse">复用历史档案</option>' : "";
  const reviewOption = row.status === "possible-duplicate" ? '<option value="review">请选择处理方式…</option>' : "";
  return `${reviewOption}${reuseOption}<option value="new">导入为新人</option><option value="skip">跳过此行</option>`;
}

function renderRosterMapping() {
  if (!pendingRosterImport) return;
  const headers = pendingRosterImport.matrix[0] || [];
  rosterMappingGrid.innerHTML = ROSTER_FIELDS.map((field) => `
    <label class="roster-mapping-field">
      <span>${escapeHtml(field.label)}${field.required ? " *" : ""}</span>
      <select data-roster-mapping="${field.key}">
        <option value="-1">忽略 / 未提供</option>
        ${headers.map((header, index) => `<option value="${index}" ${Number(pendingRosterImport.mapping[field.key]) === index ? "selected" : ""}>${escapeHtml(header || `第${index + 1}列（空表头）`)}</option>`).join("")}
      </select>
    </label>`).join("");
}

function analyzePendingRoster() {
  if (!pendingRosterImport) return;
  const activeEvent = currentEvent();
  pendingRosterImport.analysis = analyzeRosterRows(
    pendingRosterImport.matrix,
    pendingRosterImport.mapping,
    buildRosterKnownPeople(state.events, activeEvent?.id),
  );
  pendingRosterImport.page = 1;
  renderRosterPreview();
}

function renderRosterPreview() {
  if (!pendingRosterImport?.analysis) return;
  const { analysis } = pendingRosterImport;
  const pageSize = 50;
  const totalPages = Math.max(1, Math.ceil(analysis.rows.length / pageSize));
  pendingRosterImport.page = Math.min(Math.max(Number(pendingRosterImport.page) || 1, 1), totalPages);
  const pageStart = (pendingRosterImport.page - 1) * pageSize;
  const visibleRows = analysis.rows.slice(pageStart, pageStart + pageSize);
  const summary = summarizeRosterRows(analysis.rows);
  analysis.summary = summary;
  rosterImportSummary.innerHTML = `
    <div class="ready"><strong>${summary.importNew}</strong><span>导入新人</span></div>
    <div class="reuse"><strong>${summary.reuse}</strong><span>复用档案</span></div>
    <div class="review"><strong>${summary.unresolved}</strong><span>待人工选择</span></div>
    <div class="skip"><strong>${summary.skip}</strong><span>跳过 / 异常</span></div>`;
  const messages = [
    ...analysis.mappingErrors,
    ...(summary.errors ? [`${summary.errors} 行存在缺少姓名、企业或文件内重复等异常，已默认跳过`] : []),
    ...(summary.unresolved ? [`${summary.unresolved} 行只是疑似重复，必须选择“复用、作为新人或跳过”`] : []),
  ];
  rosterImportAlert.hidden = !messages.length;
  rosterImportAlert.innerHTML = messages.length ? `<strong>导入前还要处理</strong><ul>${messages.map((message) => `<li>${escapeHtml(message)}</li>`).join("")}</ul>` : "";
  document.querySelector("#roster-preview-caption").textContent = `${analysis.rows.length} 条有效数据行${analysis.blankCount ? ` · 已忽略 ${analysis.blankCount} 个空行` : ""}`;
  rosterPreviewBody.innerHTML = visibleRows.map((row) => {
    const [label, tone, detail] = rosterStatusMeta(row);
    const candidate = row.bestCandidate?.person;
    const issueText = [...row.errors, ...row.warnings].join("；");
    return `<tr class="roster-row roster-row-${tone}">
      <td><span class="roster-row-number">${row.rowNumber}</span></td>
      <td><strong>${escapeHtml(row.record.name || "姓名缺失")}</strong><span>${escapeHtml(row.record.company || "企业缺失")}</span>${row.record.title ? `<small>${escapeHtml(row.record.title)}</small>` : ""}</td>
      <td><span>${escapeHtml([row.record.phone, row.record.wechat].filter(Boolean).join(" · ") || "未留联系方式")}</span><small>${escapeHtml(attendanceLabel(row.record.attendanceStatus))}${row.record.city ? ` · ${escapeHtml(row.record.city)}` : ""}</small></td>
      <td><span class="roster-status status-${tone}">${escapeHtml(label)}</span><small>${escapeHtml(detail)}</small>${candidate ? `<em>候选：${escapeHtml(candidate.participant.name)} · ${escapeHtml(candidate.participant.company)}<br>${escapeHtml(candidate.active ? "当前活动" : candidate.eventTitle)}</em>` : ""}${issueText ? `<em class="roster-issue">${escapeHtml(issueText)}</em>` : ""}</td>
      <td><label><span class="sr-only">第${row.rowNumber}行处理方式</span><select data-roster-row-action="${row.id}">${rosterActionOptions(row)}</select></label></td>
    </tr>`;
  }).join("") || '<tr><td colspan="5" class="roster-table-empty">文件中没有可处理的数据行</td></tr>';
  visibleRows.forEach((row) => {
    const select = rosterPreviewBody.querySelector(`[data-roster-row-action="${row.id}"]`);
    if (select) select.value = row.action;
  });
  rosterPagination.innerHTML = totalPages > 1 ? `
    <span>第 ${pendingRosterImport.page} / ${totalPages} 页 · 显示 ${pageStart + 1}—${Math.min(pageStart + pageSize, analysis.rows.length)} 条</span>
    <div>
      <button class="button ghost compact" type="button" data-action="roster-page-prev" ${pendingRosterImport.page === 1 ? "disabled" : ""}>上一页</button>
      <button class="button ghost compact" type="button" data-action="roster-page-next" ${pendingRosterImport.page === totalPages ? "disabled" : ""}>下一页</button>
    </div>` : "";
  const actionable = summary.importNew + summary.reuse;
  commitRosterImportButton.disabled = Boolean(analysis.mappingErrors.length || summary.unresolved || !actionable);
  commitRosterImportButton.textContent = actionable ? `确认导入 ${actionable} 位` : "确认导入";
}

async function inspectRosterFile(file) {
  pendingRosterImport = null;
  rosterImportWorkspace.hidden = true;
  commitRosterImportButton.disabled = true;
  if (!file) {
    setRosterFileState("尚未选择文件", "支持 .xlsx 与 UTF-8 编码的 .csv；旧版 .xls 请先另存为 .xlsx。");
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    setRosterFileState("文件过大", "单个导入文件不能超过 5MB，请拆分后重试。", "error");
    return;
  }
  const extension = file.name.split(".").pop()?.toLocaleLowerCase("zh-CN");
  if (!['xlsx', 'csv'].includes(extension)) {
    setRosterFileState("文件格式不支持", "请选择 .xlsx 或 UTF-8 编码的 .csv 文件；不读取旧版 .xls。", "error");
    return;
  }
  setRosterFileState("正在本地解析…", `${file.name} · ${(file.size / 1024).toFixed(1)}KB`, "loading");
  try {
    let matrix;
    let sheetName = "CSV";
    if (extension === "csv") {
      const source = await file.text();
      if (source.includes("\uFFFD")) throw new Error("CSV 不是 UTF-8 编码，请在 Excel 中另存为 UTF-8 CSV");
      matrix = parseCsvMatrix(source);
    } else {
      const readXlsxFile = await loadExcelReader();
      const sheets = await readXlsxFile(file);
      if (!Array.isArray(sheets) || !sheets.length) throw new Error("工作簿中没有可读取的工作表");
      sheetName = sheets[0].sheet || "第1个工作表";
      matrix = sheets[0].data;
    }
    if (!Array.isArray(matrix) || matrix.length < 2) throw new Error("文件至少需要一行表头和一行人员数据");
    if (matrix.length - 1 > 1000) throw new Error("单次最多处理 1,000 行，请拆分文件后重试");
    const headers = matrix[0].map((value) => String(value ?? "").trim());
    if (!headers.some(Boolean)) throw new Error("首行没有可识别的表头");
    pendingRosterImport = {
      fileName: file.name,
      fileSize: file.size,
      sheetName,
      matrix: [headers, ...matrix.slice(1)],
      mapping: detectRosterMapping(headers),
      analysis: null,
      page: 1,
    };
    rosterImportWorkspace.hidden = false;
    renderRosterMapping();
    analyzePendingRoster();
    setRosterFileState("文件解析完成", `${file.name} · ${sheetName} · ${matrix.length - 1} 行待检查`, "ready");
  } catch (error) {
    pendingRosterImport = null;
    rosterImportWorkspace.hidden = true;
    setRosterFileState("无法读取这份名单", error.message || "文件可能损坏或格式不受支持", "error");
  }
}

function markImportedParticipant(participant, row, batchId, fileName) {
  participant.attendanceStatus = row.record.attendanceStatus;
  participant.phone = row.record.phone;
  participant.wechat = row.record.wechat;
  participant.photo = participant.photo || "";
  participant.registrationNote = row.record.note;
  participant.importBatchId = batchId;
  participant.importedAt = new Date().toISOString();
  participant.importFileName = fileName;
  (participant.fields || []).forEach((field) => {
    if (field.key === "city" && row.record.city) {
      field.value = row.record.city;
      field.quote = "来自批量导入表格，尚未逐人核实";
      field.line = 0;
      field.status = "verify";
      field.origin = "manual-import";
    }
  });
  return participant;
}

function participantFromRosterRow(row, batchId, fileName) {
  const result = analyzeTranscript({
    name: row.record.name,
    company: row.record.company,
    title: row.record.title,
    city: row.record.city,
    transcript: "",
    serviceCatalog: state.settings.serviceCatalog,
  });
  return markImportedParticipant(result.participant, row, batchId, fileName);
}

async function commitRosterImport() {
  const activeEvent = currentEvent();
  const analysis = pendingRosterImport?.analysis;
  if (!activeEvent || !analysis) return;
  const summary = summarizeRosterRows(analysis.rows);
  if (analysis.mappingErrors.length || summary.unresolved) {
    showToast("请先处理表头映射和所有疑似重复行", "warning");
    return;
  }
  const importCount = summary.importNew + summary.reuse;
  if (!importCount) {
    showToast("当前没有要导入的人员", "warning");
    return;
  }
  const reuseKeys = analysis.rows
    .filter((row) => row.action === "reuse")
    .map((row) => `${row.bestCandidate?.person.eventId}|${row.bestCandidate?.person.participantId}`);
  if (new Set(reuseKeys).size !== reuseKeys.length) {
    showToast("多行准备复用同一份历史档案，请返回检查并跳过重复行", "warning");
    return;
  }
  const approved = await askConfirm({
    title: `确认导入 ${importCount} 位报名者？`,
    message: `将新增 ${summary.importNew} 份档案、复用 ${summary.reuse} 份历史档案，并跳过 ${summary.skip} 行。批量导入内容仍需后续人工核实。`,
    confirmLabel: "确认写入本场",
  });
  if (!approved) return;

  const batchId = createId("import");
  const imported = [];
  analysis.rows.forEach((row) => {
    if (row.action === "new") {
      const participant = participantFromRosterRow(row, batchId, pendingRosterImport.fileName);
      activeEvent.participants.push(participant);
      imported.push(participant);
      return;
    }
    if (row.action !== "reuse" || !row.bestCandidate) return;
    const candidate = row.bestCandidate.person;
    if (candidate.active) return;
    const sourceEvent = state.events.find((event) => event.id === candidate.eventId);
    const sourceParticipant = sourceEvent?.participants.find((participant) => participant.id === candidate.participantId);
    if (!sourceEvent || !sourceParticipant) return;
    const clone = cloneParticipantForEvent(sourceParticipant, sourceEvent);
    clone.name = row.record.name || clone.name;
    clone.company = row.record.company || clone.company;
    clone.title = row.record.title || clone.title;
    clone.city = row.record.city || clone.city;
    clone.phone = row.record.phone || clone.phone || "";
    clone.wechat = row.record.wechat || clone.wechat || "";
    markImportedParticipant(clone, { ...row, record: { ...row.record, phone: clone.phone, wechat: clone.wechat } }, batchId, pendingRosterImport.fileName);
    activeEvent.participants.push(clone);
    imported.push(clone);
  });
  activeEvent.importBatches ||= [];
  activeEvent.importBatches.push({
    id: batchId,
    fileName: pendingRosterImport.fileName,
    sheetName: pendingRosterImport.sheetName,
    importedAt: new Date().toISOString(),
    totalRows: summary.total,
    newCount: summary.importNew,
    reusedCount: summary.reuse,
    skippedCount: summary.skip,
    errorCount: summary.errors,
  });
  const missingContact = imported.filter((participant) => !participant.phone && !participant.wechat).length;
  activeEvent.tasks.push({
    id: createId("task"),
    title: `复核“${pendingRosterImport.fileName}”导入的 ${imported.length} 位报名者${missingContact ? `（${missingContact} 位缺联系方式）` : ""}`,
    assignee: "待分配",
    due: inputDateFromNow(2),
    status: "todo",
    kind: "批量导入复核",
    importBatchId: batchId,
  });
  selectedParticipantId = imported[0]?.id || selectedParticipantId;
  attendanceQuery = "";
  attendanceFilter = "all";
  saveState();
  rosterImportForm.reset();
  rosterImportDialog.close();
  pendingRosterImport = null;
  setView("attendance");
  showToast(`已导入 ${imported.length} 位报名者；生成 1 条批次复核任务`);
}

function openStatementDialog(participantId, collection) {
  const participant = findParticipant(participantId);
  if (!participant || !["offers", "needs"].includes(collection)) return;
  const lines = toSourceLines(participant.transcript);
  const form = document.querySelector("#statement-form");
  form.reset();
  form.elements.participantId.value = participant.id;
  form.elements.collection.value = collection;
  form.elements.line.innerHTML = lines.map((line) => `<option value="${line.number}">第${line.number}段：${escapeHtml(line.text.slice(0, 68))}</option>`).join("");
  document.querySelector("#statement-dialog-title").textContent = collection === "offers" ? "人工补充供给" : "人工补充需求";
  openDialog(statementDialog);
  requestAnimationFrame(() => form.elements.text.focus());
}

async function deleteParticipant(participantId) {
  const activeEvent = currentEvent();
  const participant = findParticipant(participantId);
  if (!activeEvent || !participant) return;
  const linkedMatchIds = new Set(
    activeEvent.matches
      .filter((item) => [item.providerId, item.receiverId].includes(participantId))
      .map((item) => item.id),
  );
  const linkedOpportunityIds = new Set(
    activeEvent.opportunities
      .filter((item) => item.participantId === participantId)
      .map((item) => item.id),
  );
  const affected = {
    matches: linkedMatchIds.size,
    opportunities: linkedOpportunityIds.size,
    tasks: activeEvent.tasks.filter((item) => (
      item.participantId === participantId
      || linkedMatchIds.has(item.sourceMatchId)
      || linkedOpportunityIds.has(item.sourceOpportunityId)
    )).length,
    drafts: activeEvent.contentDrafts.filter((item) => item.participantId === participantId).length,
  };
  const totalRelated = Object.values(affected).reduce((sum, count) => sum + count, 0);
  const approved = await askConfirm({
    title: `删除${participant.name}的本场档案？`,
    message: `将同时删除 ${totalRelated} 条关联匹配、服务机会、任务或内容草稿。其他活动中的历史档案不会受影响。`,
    confirmLabel: "确认删除",
    danger: true,
  });
  if (!approved) return;
  removeParticipantFromEvent(activeEvent, participantId);
  selectedParticipantId = activeEvent.participants[0]?.id ?? null;
  selectedContentId = activeEvent.contentDrafts[0]?.id ?? null;
  saveState();
  render();
  showToast(`已删除${participant.name}的本场档案及 ${totalRelated} 条关联数据`);
}

async function deleteStatement(participantId, type, id) {
  const participant = findParticipant(participantId);
  const collection = participant?.[type];
  const item = collection?.find((entry) => entry.id === id);
  if (!participant || !item || !["offers", "needs"].includes(type)) return;
  const approved = await askConfirm({
    title: `删除这条${type === "offers" ? "供给" : "需求"}？`,
    message: "原始访谈文字不会删除；相关匹配会待重算，已审核内容会退回复核。",
    confirmLabel: "删除整理结果",
    danger: true,
  });
  if (!approved) return;
  const staleMatches = invalidateParticipantMatches(participantId);
  const staleDrafts = invalidateApprovedDrafts(currentEvent().contentDrafts, participantId);
  participant[type] = collection.filter((entry) => entry.id !== id);
  participant.questions = buildContextQuestions({ ...participant, gaps: effectiveParticipantGaps(participant) });
  saveState();
  render();
  showToast(`已删除这条整理结果${staleMatches ? `；${staleMatches}组匹配待重算` : ""}${staleDrafts ? `；${staleDrafts}份草稿退回修改` : ""}`);
}

function editStatement(participantId, type, id) {
  const participant = findParticipant(participantId);
  const item = participant?.[type]?.find((entry) => entry.id === id);
  if (!participant || !item) return;
  const sourceLines = toSourceLines(participant.transcript);
  openEditDialog({
    kind: "statement",
    participantId,
    collection: type,
    itemId: id,
    title: type === "offers" ? "修改供给整理结果" : "修改需求整理结果",
    label: "整理后的内容",
    value: item.text,
    hint: item.sourceOutdated
      ? "旧原文依据已经失效。请修改内容并重新选择一段当前原文，保存后才会标记为人工确认。"
      : "修改供给或需求时必须重新查看并选择原文依据；保存后会标记为人工录入和已确认。",
    sourceLines,
    currentLine: item.line,
  });
}

function editContent(id, key) {
  const item = currentEvent()?.contentDrafts.find((draft) => draft.id === id);
  if (!item) return;
  openEditDialog({
    kind: "content",
    itemId: id,
    key,
    title: "修改内容草稿",
    label: "草稿内容",
    value: item[key],
    hint: "这里只修改草稿，不代表已经通过发布审核。",
  });
}

function updateContentStatus(id, status) {
  const item = currentEvent()?.contentDrafts.find((draft) => draft.id === id);
  if (!item || !["draft", "approved", "revision"].includes(status)) return;
  if (status === "approved") {
    const blockers = getContentApprovalBlockers(item, findParticipant(item.participantId));
    if (blockers.length) {
      showToast(`还有 ${blockers.length} 项引用事实未确认，暂不能审核通过`, "warning");
      return;
    }
  }
  item.status = status;
  item.reviewedAt = status === "approved" ? new Date().toISOString() : "";
  saveState();
  render();
  showToast(status === "approved" ? "内容已标记为人工审核通过" : status === "revision" ? "内容已退回修改" : "已撤回审核，恢复为待审核");
}

function openEditDialog({ kind, participantId = "", collection = "", itemId = "", key = "", title, label, value, hint, sourceLines = [], currentLine = 0 }) {
  const form = document.querySelector("#edit-form");
  form.elements.kind.value = kind;
  form.elements.participantId.value = participantId;
  form.elements.collection.value = collection;
  form.elements.itemId.value = itemId;
  form.elements.key.value = key;
  form.elements.value.value = value;
  document.querySelector("#edit-dialog-title").textContent = title;
  document.querySelector("#edit-value-label").textContent = label;
  document.querySelector("#edit-dialog-hint").textContent = hint;
  const sourceField = document.querySelector("#edit-source-field");
  sourceField.hidden = kind !== "statement";
  form.elements.sourceLine.required = kind === "statement";
  form.elements.sourceLine.innerHTML = kind === "statement"
    ? sourceLines.map((line) => `<option value="${line.number}">第${line.number}段：${escapeHtml(line.text.slice(0, 78))}</option>`).join("")
    : "";
  if (kind === "statement" && sourceLines.length) {
    form.elements.sourceLine.value = sourceLines.some((line) => line.number === Number(currentLine)) ? String(currentLine) : String(sourceLines[0].number);
  }
  openDialog(editDialog);
  requestAnimationFrame(() => form.elements.value.focus());
}

function renderDirectoryCandidates(query = "") {
  const entries = directoryEntries();
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  const visible = entries.filter(({ participant }) =>
    [participant.name, participant.company, participant.industry, participant.city]
      .join(" ")
      .toLocaleLowerCase("zh-CN")
      .includes(normalizedQuery),
  );
  directoryCandidateList.innerHTML = visible.length
    ? visible.map(({ event, participant }) => `
      <label class="directory-person">
        <input type="checkbox" name="directoryEntry" value="${escapeHtml(`${event.id}|${participant.id}`)}" />
        <span class="directory-check" aria-hidden="true">${icon("check", 14)}</span>
        ${avatarMarkup(participant)}
        <span class="directory-person-main"><strong>${escapeHtml(participant.name)}</strong><small>${escapeHtml(participant.company)}</small><em>${escapeHtml(participant.industry)} · ${escapeHtml(participant.city)}</em></span>
        <span class="directory-source"><b>${escapeHtml(event.title)}</b><small>${event.isDemo ? "虚构演示来源" : formatDate(event.date)}</small></span>
      </label>`).join("")
    : '<div class="directory-empty">没有匹配的历史参会者</div>';
  updateDirectorySelectedCount();
}

function updateDirectorySelectedCount() {
  const count = directoryCandidateList.querySelectorAll('input[name="directoryEntry"]:checked').length;
  document.querySelector("#directory-selected-count").innerHTML = `<i></i> ${count ? `已选择 ${count} 位` : "尚未选择"}`;
}

async function openExistingParticipantDialog() {
  if (participantDialog.open && !(await closeDialogSafely(participantDialog))) return;
  document.querySelector('[data-action="directory-search"]').value = "";
  renderDirectoryCandidates();
  existingParticipantDialog.showModal();
}

function addHistoricalParticipantToCurrent(sourceEventId, sourceParticipantId) {
  const activeEvent = currentEvent();
  const sourceEvent = state.events.find((item) => item.id === sourceEventId);
  const source = sourceEvent?.participants.find((item) => item.id === sourceParticipantId);
  if (!activeEvent || !sourceEvent || !source) return { error: "找不到历史档案" };
  if (activeEvent.participants.some((participant) => participantIdentityKey(participant) === participantIdentityKey(source))) {
    return { error: `${source.name}已经在当前活动中` };
  }

  const clone = cloneParticipantForEvent(source, sourceEvent);
  clone.attendanceStatus = "registered";
  clone.phone = source.phone || "";
  clone.wechat = source.wechat || "";
  clone.photo = source.photo || "";
  const matches = [];
  activeEvent.participants.push(clone);
  activeEvent.matches.push(...matches);
  activeEvent.tasks.push({
    id: createId("task"),
    title: `确认${clone.name}是否到场，并重新核实历史资料`,
    participantId: clone.id,
    assignee: "待分配",
    due: inputDateFromNow(2),
    status: "todo",
    kind: "历史名单复核",
  });
  return { clone, matchCount: matches.length };
}

function openEventDialog(eventId = "") {
  const item = state.events.find((event) => event.id === eventId);
  const form = document.querySelector("#event-form");
  form.reset();
  form.elements.eventId.value = item?.id || "";
  form.elements.title.value = item?.title || "";
  form.elements.date.value = item?.date || inputDateFromNow();
  form.elements.location.value = item?.location || "乌鲁木齐";
  form.elements.status.value = item?.status || "preparing";
  form.elements.theme.value = item?.theme || "";
  document.querySelector("#event-dialog-mode").textContent = item ? "EDIT SESSION" : "NEW SESSION";
  document.querySelector("#event-dialog-title").textContent = item ? "编辑活动信息" : "创建一场活动";
  document.querySelector("#event-submit-button").textContent = item ? "保存修改" : "创建活动";
  openDialog(eventDialog);
}

function openServicesDialog() {
  const textarea = servicesDialog.querySelector('[name="services"]');
  textarea.value = state.settings.serviceCatalog.map((item) => item.name).join("\n");
  openDialog(servicesDialog);
}

function openBackupDialog() {
  pendingBackupImport = null;
  const form = document.querySelector("#backup-form");
  form.reset();
  document.querySelector("#import-backup-button").disabled = true;
  document.querySelector("#backup-preview").textContent = "尚未选择备份文件";
  const previousButton = document.querySelector('[data-action="export-previous-demo-backup"]');
  try { previousButton.hidden = !localStorage.getItem(DEMO_REFRESH_BACKUP_KEY); }
  catch { previousButton.hidden = true; }
  const allRecords = state.events.reduce((sum, event) => sum + (event.participants?.length || 0), 0);
  const uniquePeople = buildMasterDirectory(state.events).length;
  document.querySelector("#backup-overview").innerHTML = `
    <div><strong>${state.events.length}</strong><span>场活动</span></div>
    <div><strong>${uniquePeople}</strong><span>位去重人员</span></div>
    <div><strong>${allRecords}</strong><span>条活动内档案</span></div>
    <p>上次本地保存：${escapeHtml(formatSavedAt(state.updatedAt))}</p>`;
  backupDialog.showModal();
}

function validateBackupPayload(payload) {
  return validateBackupState(payload);
}

function exportBackup(previousDemo = false) {
  let backupState = state;
  if (previousDemo) {
    try {
      backupState = JSON.parse(localStorage.getItem(DEMO_REFRESH_BACKUP_KEY));
      // An explicit restore should retain that snapshot rather than auto-upgrading it again.
      backupState.settings = { ...backupState.settings, demoCatalogVersion: DEMO_CATALOG_VERSION };
    } catch {
      showToast("没有可读取的更新前备份", "warning");
      return;
    }
  }
  const payload = {
    format: "bossbang-activity-ops-backup",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    state: backupState,
  };
  try {
    validateBackupPayload(payload);
  } catch (error) {
    showToast(`备份未导出：${error.message || "当前数据完整性校验未通过"}`, "warning");
    return;
  }
  const content = JSON.stringify(payload, null, 2);
  const url = URL.createObjectURL(new Blob([content], { type: "application/json;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `企业家活动运营助手-${previousDemo ? "演示更新前" : "完整备份"}-${inputDateFromNow()}.json`;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1200);
  showToast("完整JSON备份已导出，请妥善保存");
}

async function inspectBackupFile(file) {
  const preview = document.querySelector("#backup-preview");
  pendingBackupImport = null;
  document.querySelector("#import-backup-button").disabled = true;
  if (!file) {
    preview.textContent = "尚未选择备份文件";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    preview.innerHTML = '<strong>无法导入</strong><span>文件超过5MB，请确认它是否为本工具导出的JSON备份。</span>';
    return;
  }
  try {
    const parsed = JSON.parse(await file.text());
    pendingBackupImport = validateBackupPayload(parsed);
    const records = pendingBackupImport.events.reduce((sum, event) => sum + event.participants.length, 0);
    preview.innerHTML = `<strong>备份校验通过</strong><span>${escapeHtml(file.name)} · ${pendingBackupImport.events.length} 场活动 · ${records} 条活动内档案</span>`;
  } catch (error) {
    preview.innerHTML = `<strong>无法导入</strong><span>${escapeHtml(error.message || "文件不是有效JSON备份")}</span>`;
  }
  updateBackupImportButton();
}

function updateBackupImportButton() {
  const form = document.querySelector("#backup-form");
  document.querySelector("#import-backup-button").disabled = !(pendingBackupImport && form.elements.confirmReplace.checked);
}

function openTaskDialog(taskId = "") {
  const activeEvent = currentEvent();
  if (!activeEvent) return;
  const task = activeEvent.tasks.find((item) => item.id === taskId);
  const form = document.querySelector("#task-form");
  form.reset();
  form.elements.taskId.value = task?.id || "";
  form.elements.participantId.innerHTML = [
    '<option value="">活动级任务（不关联个人）</option>',
    ...activeEvent.participants.map((participant) => `<option value="${escapeHtml(participant.id)}">${escapeHtml(participant.name)} · ${escapeHtml(participant.company)}</option>`),
  ].join("");
  form.elements.title.value = task?.title || "";
  form.elements.participantId.value = task?.participantId || findParticipant(selectedParticipantId)?.id || "";
  form.elements.assignee.value = task?.assignee && task.assignee !== "—" ? task.assignee : "待分配";
  form.elements.due.value = task?.due || inputDateFromNow(2);
  form.elements.kind.querySelectorAll("option[data-dynamic]").forEach((option) => option.remove());
  if (task?.kind && ![...form.elements.kind.options].some((option) => option.value === task.kind)) {
    const customOption = new Option(task.kind, task.kind, true, true);
    customOption.dataset.dynamic = "true";
    form.elements.kind.add(customOption, 0);
  }
  form.elements.kind.value = task?.kind || "信息核实";
  form.elements.status.value = task?.status || "todo";
  form.elements.result.value = task?.result || "";
  form.elements.result.required = form.elements.status.value === "done";
  document.querySelector("#task-dialog-title").textContent = task ? "编辑跟进任务" : "添加跟进任务";
  openDialog(taskDialog);
  requestAnimationFrame(() => form.elements.title.focus());
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("已复制到剪贴板");
  } catch {
    showToast("浏览器未允许复制，请手动选择文本", "warning");
  }
}

function confirmedParticipantData(participant, includeContact = false) {
  return {
    participant,
    fields: (participant?.fields || []).filter((item) => item.status === "confirmed" && item.value && item.value !== "未提及"),
    offers: (participant?.offers || []).filter((item) => item.status === "confirmed" && item.line > 0 && !item.sourceOutdated),
    needs: (participant?.needs || []).filter((item) => item.status === "confirmed" && item.line > 0 && !item.sourceOutdated),
    contacts: includeContact ? [participant?.phone ? `手机：${participant.phone}` : "", participant?.wechat ? `微信：${participant.wechat}` : ""].filter(Boolean) : [],
  };
}

function renderParticipantExportPreview() {
  const form = document.querySelector("#participant-export-form");
  const participant = findParticipant(form.elements.participantId.value);
  const preview = document.querySelector("#participant-export-preview");
  if (!participant || !preview) return;
  const data = confirmedParticipantData(participant, form.elements.includeContact.checked);
  const confirmedCount = data.fields.length + data.offers.length + data.needs.length;
  preview.innerHTML = `
    <div class="export-profile-head">${avatarMarkup(participant, "large")}<div><span class="eyebrow">CONFIRMED PROFILE</span><h3>${escapeHtml(participant.name)}</h3><p>${escapeHtml(participant.title)} · ${escapeHtml(participant.company)}</p><small>${escapeHtml(attendanceLabel(participant.attendanceStatus))} · ${confirmedCount} 条已确认业务信息</small></div></div>
    ${data.contacts.length ? `<div class="export-contact-row">${data.contacts.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>` : ""}
    <div class="export-confirmed-grid">
      <section><span>已确认基础信息</span>${data.fields.map((item) => `<p><b>${escapeHtml(item.label)}</b>${escapeHtml(item.value)}</p>`).join("") || "<p class='empty'>暂无已确认内容</p>"}</section>
      <section><span>已确认供给</span>${data.offers.map((item) => `<p>${escapeHtml(item.text)}</p>`).join("") || "<p class='empty'>暂无已确认内容</p>"}</section>
      <section><span>已确认需求</span>${data.needs.map((item) => `<p>${escapeHtml(item.text)}</p>`).join("") || "<p class='empty'>暂无已确认内容</p>"}</section>
    </div>
    <p class="export-preview-foot">不含待核实、已否定和缺失信息；“已确认”表示工作人员完成当前审核，不构成资质或履约背书。</p>`;
}

function openParticipantExportDialog(participantId) {
  const participant = findParticipant(participantId);
  if (!participant) return;
  const form = document.querySelector("#participant-export-form");
  form.reset();
  form.elements.participantId.value = participant.id;
  form.elements.includeContact.checked = false;
  renderParticipantExportPreview();
  participantExportDialog.showModal();
}

function safeFileName(value) {
  return String(value || "档案").replace(/[\\/:*?"<>|]/g, "-").slice(0, 80);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1200);
}

function exportParticipantCsv() {
  const form = document.querySelector("#participant-export-form");
  const participant = findParticipant(form.elements.participantId.value);
  if (!participant) return;
  const event = currentEvent();
  const data = confirmedParticipantData(participant, form.elements.includeContact.checked);
  const rows = [["类型", "字段", "已确认内容", "原文依据", "活动", "姓名", "企业"]];
  rows.push(["身份", "到场状态", attendanceLabel(participant.attendanceStatus), "人工记录", event.title, participant.name, participant.company]);
  data.contacts.forEach((item) => rows.push(["联系方式", item.split("：")[0], item.split("：").slice(1).join("："), "人工录入", event.title, participant.name, participant.company]));
  data.fields.forEach((item) => rows.push(["基础信息", item.label, item.value, item.quote, event.title, participant.name, participant.company]));
  data.offers.forEach((item) => rows.push(["供给", "可以提供", item.text, item.quote, event.title, participant.name, participant.company]));
  data.needs.forEach((item) => rows.push(["需求", "正在寻找", item.text, item.quote, event.title, participant.name, participant.company]));
  const csv = `\uFEFF${rows.map((row) => row.map(csvEscape).join(",")).join("\r\n")}`;
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${safeFileName(participant.name)}-已确认档案.csv`);
  showToast("个人已确认档案CSV已导出");
}

function loadCanvasImage(source) {
  return new Promise((resolve) => {
    if (!source) {
      resolve(null);
      return;
    }
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source;
  });
}

async function exportParticipantCard() {
  const form = document.querySelector("#participant-export-form");
  const selected = findParticipant(form.elements.participantId.value);
  const trigger = form.querySelector('[data-action="export-participant-card"]');
  if (!selected || trigger.disabled) return;
  const participant = structuredClone(selected);
  const event = { ...currentEvent() };
  const data = confirmedParticipantData(participant, form.elements.includeContact.checked);
  const canvas = document.createElement("canvas");
  let context = canvas.getContext("2d");
  const plan = layoutProfileCard({ participant, event, data,
    generatedDate: new Intl.DateTimeFormat("zh-CN").format(new Date()),
    measure: (text, font) => { context.font = font; return context.measureText(text).width; },
  });
  if (plan.height > 30000) {
    showToast("档案过长，请导出确认CSV以完整保存全部内容", "warning");
    return;
  }
  trigger.disabled = true;
  trigger.textContent = "正在生成图片…";
  try {
    canvas.width = plan.width;
    canvas.height = plan.height;
    context = canvas.getContext("2d");
    context.fillStyle = "#f4f6fa";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#2453bf";
    context.fillRect(0, 0, canvas.width, plan.headerHeight);
    context.fillStyle = "#ffffff";
    plan.sections.forEach((section) => context.fillRect(48, section.y, 984, section.height));
    const photo = await loadCanvasImage(participant.photo);
    context.save();
    context.beginPath();
    context.arc(142, 145, 68, 0, Math.PI * 2);
    context.clip();
    if (photo) context.drawImage(photo, 74, 77, 136, 136);
    else {
      context.fillStyle = "#e8efff";
      context.fillRect(74, 77, 136, 136);
      context.fillStyle = "#2453bf";
      context.font = "700 42px sans-serif";
      context.textAlign = "center";
      context.fillText(initials(participant.name), 142, 162);
    }
    context.restore();
    context.textAlign = "left";
    for (const line of plan.text) {
      context.font = line.font;
      context.fillStyle = line.color;
      context.fillText(line.value, line.x, line.y);
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("图片生成失败，请重试或导出确认CSV");
    downloadBlob(blob, `${safeFileName(participant.name)}-已确认信息卡.png`);
    showToast("信息卡已生成，包含全部已确认条目");
  } catch (error) {
    showToast(error.message || "信息卡图片生成失败，请导出确认CSV", "warning");
  } finally {
    trigger.disabled = false;
    trigger.textContent = "保存信息卡图片";
  }
}
function exportCsv() {
  const event = currentEvent();
  const rows = [["类型", "活动", "参会者", "企业", "内容", "状态", "原文依据或说明", "负责人", "截止日期", "演示数据"]];
  event.participants.forEach((participant) => {
    participant.offers.forEach((item) => rows.push(["供给", event.title, participant.name, participant.company, item.text, statusLabel(item.status), item.quote, "", "", isDemoData(event, participant) ? "是" : "否"]));
    participant.needs.forEach((item) => rows.push(["需求", event.title, participant.name, participant.company, item.text, statusLabel(item.status), item.quote, "", "", isDemoData(event, participant) ? "是" : "否"]));
  });
  event.matches.forEach((match) => {
    const provider = findParticipant(match.providerId);
    const receiver = findParticipant(match.receiverId);
    rows.push(["匹配候选", event.title, `${provider?.name || ""} → ${receiver?.name || ""}`, `${provider?.company || ""} / ${receiver?.company || ""}`, match.title, statusLabel(match.status), match.rationale, "", "", isDemoData(event, provider, receiver) ? "是" : "否"]);
  });
  event.opportunities.forEach((opportunity) => {
    const participant = findParticipant(opportunity.participantId);
    rows.push(["服务机会", event.title, participant?.name || "", participant?.company || "", opportunity.title, statusLabel(opportunity.status), opportunity.evidence, "", "", isDemoData(event, participant) ? "是" : "否"]);
  });
  event.tasks.forEach((task) => {
    const participant = findParticipant(task.participantId);
    const taskNote = task.status === "invalid" ? (task.invalidReason || task.result) : task.result;
    rows.push(["跟进任务", event.title, participant?.name || "活动级", participant?.company || "", task.title, statusLabel(task.status), `${task.kind}${taskNote ? `｜${task.status === "invalid" ? "失效原因" : "结果"}：${taskNote}` : ""}`, task.assignee, task.due, isDemoData(event, participant) ? "是" : "否"]);
  });
  event.contentDrafts.forEach((draft) => {
    const participant = findParticipant(draft.participantId);
    const source = (draft.sourceLines || []).map((line) => `原文第${line}段`).join("；") || "未关联原文段落";
    rows.push(["内容草稿", event.title, participant?.name || "", participant?.company || "", `${draft.headline}｜${draft.summary}`, statusLabel(draft.status || "draft"), source, "", "", isDemoData(event, participant) ? "是" : "否"]);
  });
  const csv = `\uFEFF${rows.map((row) => row.map(csvEscape).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${event.title}-活动资料.csv`;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1200);
  showToast("活动资料CSV已导出");
}

document.addEventListener("cancel", async (event) => {
  const dialog = event.target;
  if (!(dialog instanceof HTMLDialogElement) || dialog === confirmDialog || !hasUnsavedDialogChanges(dialog)) return;
  event.preventDefault();
  await closeDialogSafely(dialog);
}, true);

document.addEventListener("click", async (event) => {
  const taskFilterButton = event.target.closest("[data-task-filter]");
  if (taskFilterButton) {
    taskFilter = taskFilterButton.dataset.taskFilter;
    render();
    return;
  }
  if (event.target.closest("#remove-identity-photo")) {
    const approved = await askConfirm({
      title: "移除这张企业家照片？",
      message: "照片会在保存身份资料后从这份本地档案中移除。",
      confirmLabel: "移除照片",
      danger: true,
    });
    if (!approved) return;
    pendingIdentityPhoto = "";
    identityDialog.dataset.forceDirty = "true";
    const name = document.querySelector('#identity-form [name="name"]')?.value || "";
    document.querySelector('#identity-form input[name="photo"]').value = "";
    updateIdentityPhotoPreview("", name);
    return;
  }
  const closeButton = event.target.closest("[data-close-dialog]");
  if (closeButton) {
    await closeDialogSafely(closeButton.closest("dialog"));
    return;
  }
  const dashboardAttendance = event.target.closest("[data-dashboard-attendance]");
  if (dashboardAttendance) {
    attendanceFilter = dashboardAttendance.dataset.dashboardAttendance;
    attendanceQuery = "";
    setView("attendance");
    return;
  }
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    setView(viewButton.dataset.view);
    return;
  }
  const participantButton = event.target.closest("[data-open-participant]");
  if (participantButton?.dataset.openParticipant) {
    selectedParticipantId = participantButton.dataset.openParticipant;
    if (!event.target.closest(".participant-list")) participantQuery = "";
    setView("participants");
    return;
  }
  const masterPersonButton = event.target.closest("[data-master-person]");
  if (masterPersonButton) {
    selectedMasterDirectoryKey = masterPersonButton.dataset.masterPerson;
    render();
    return;
  }
  const masterOpenButton = event.target.closest("[data-master-open-participant]");
  if (masterOpenButton) {
    state.activeEventId = masterOpenButton.dataset.masterOpenEvent;
    selectedParticipantId = masterOpenButton.dataset.masterOpenParticipant;
    participantQuery = "";
    attendanceQuery = "";
    attendanceFilter = "all";
    saveState();
    setView("participants");
    return;
  }
  const masterAddButton = event.target.closest("[data-master-add-participant]");
  if (masterAddButton && !masterAddButton.disabled) {
    const result = addHistoricalParticipantToCurrent(masterAddButton.dataset.masterAddEvent, masterAddButton.dataset.masterAddParticipant);
    if (result.error) {
      showToast(result.error, "warning");
      return;
    }
    saveState();
    render();
    showToast(`已将${result.clone.name}加入当前活动；历史资料全部待核实，并发现 ${result.matchCount} 组匹配候选`);
    return;
  }
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "clear-participant-search") {
    participantQuery = "";
    render();
    document.querySelector('[data-action="participant-search"]')?.focus();
  }
  if (action === "add-event") openEventDialog();
  if (action === "add-participant") {
    if (existingParticipantDialog.open) existingParticipantDialog.close();
    openParticipantDialog("attended");
  }
  if (action === "add-registration") openParticipantDialog("registered");
  if (action === "open-directory") await openExistingParticipantDialog();
  if (action === "open-roster-import") openRosterImportDialog();
  if (action === "download-roster-template") downloadRosterTemplate();
  if (action === "roster-page-prev" && pendingRosterImport?.analysis) {
    pendingRosterImport.page = Math.max(1, (pendingRosterImport.page || 1) - 1);
    renderRosterPreview();
  }
  if (action === "roster-page-next" && pendingRosterImport?.analysis) {
    const totalPages = Math.max(1, Math.ceil(pendingRosterImport.analysis.rows.length / 50));
    pendingRosterImport.page = Math.min(totalPages, (pendingRosterImport.page || 1) + 1);
    renderRosterPreview();
  }
  if (action === "open-services") openServicesDialog();
  if (action === "open-backup") openBackupDialog();
  if (action === "export-backup") exportBackup();
  if (action === "export-previous-demo-backup") exportBackup(true);
  if (action === "rebuild-matches") {
    const count = rebuildPendingMatches(currentEvent());
    saveState();
    render();
    showToast(`未决匹配已重新生成，共 ${count} 组候选`);
  }
  if (action === "add-task") openTaskDialog();
  if (action === "print") window.print();
  if (action === "export-csv") exportCsv();
  if (action === "export-participant-csv") exportParticipantCsv();
  if (action === "export-participant-card") exportParticipantCard();
  if (action === "reset-demo") {
    const approved = await askConfirm({
      title: "恢复初始演示数据？",
      message: "当前浏览器中的活动、名单和人工修改会被初始演示资料覆盖。建议先导出JSON备份。",
      confirmLabel: "恢复并覆盖",
      danger: true,
    });
    if (!approved) return;
    state = createInitialState();
    selectedParticipantId = state.events[0].participants[0].id;
    saveState();
    render();
    showToast("已恢复初始演示数据");
  }
  if (action === "delete-event") {
    const current = currentEvent();
    const approved = await askConfirm({
      title: `删除“${current.title}”？`,
      message: "本场活动及其报名、匹配、任务、内容草稿会从当前浏览器删除；其他活动和总名单中的历史档案不受影响。",
      confirmLabel: "确认删除活动",
      danger: true,
    });
    if (!approved) return;
    state.events = state.events.filter((item) => item.id !== current.id);
    state.activeEventId = state.events[0]?.id ?? "";
    selectedParticipantId = state.events[0]?.participants[0]?.id ?? null;
    saveState();
    setView(state.events.length ? "activities" : "dashboard");
    showToast("活动数据已从当前浏览器删除");
  }

  const attendanceFilterButton = event.target.closest("[data-attendance-filter]");
  if (attendanceFilterButton) {
    attendanceFilter = attendanceFilterButton.dataset.attendanceFilter;
    render();
    return;
  }

  const selectEvent = event.target.closest("[data-select-event]");
  if (selectEvent) {
    state.activeEventId = selectEvent.dataset.selectEvent;
    dashboardReviewQuery = "";
    taskFilter = "all";
    participantQuery = "";
    attendanceQuery = "";
    attendanceFilter = "all";
    selectedParticipantId = currentEvent()?.participants[0]?.id ?? null;
    selectedContentId = currentEvent()?.contentDrafts[0]?.id ?? null;
    saveState();
    render();
  }
  const editEventButton = event.target.closest("[data-edit-event]");
  if (editEventButton) openEventDialog(editEventButton.dataset.editEvent);
  const reviewButton = event.target.closest("[data-review-item]");
  if (reviewButton) updateReviewItem(reviewButton.dataset.reviewItem, reviewButton.dataset.type, reviewButton.dataset.id, reviewButton.dataset.status);
  const matchButton = event.target.closest("[data-match-id]");
  if (matchButton) updateMatch(matchButton.dataset.matchId, matchButton.dataset.status);
  const opportunityButton = event.target.closest("[data-opportunity-id]");
  if (opportunityButton) updateOpportunity(opportunityButton.dataset.opportunityId, opportunityButton.dataset.status);
  const editFieldButton = event.target.closest("[data-edit-field]");
  if (editFieldButton) editField(editFieldButton.dataset.editField, editFieldButton.dataset.key);
  const editIdentityButton = event.target.closest("[data-edit-identity]");
  if (editIdentityButton) openIdentityDialog(editIdentityButton.dataset.editIdentity);
  const editTranscriptButton = event.target.closest("[data-edit-transcript]");
  if (editTranscriptButton) openTranscriptDialog(editTranscriptButton.dataset.editTranscript);
  const exportParticipantButton = event.target.closest("[data-export-participant]");
  if (exportParticipantButton) openParticipantExportDialog(exportParticipantButton.dataset.exportParticipant);
  const addStatementButton = event.target.closest("[data-add-statement]");
  if (addStatementButton) openStatementDialog(addStatementButton.dataset.addStatement, addStatementButton.dataset.collection);
  const deleteParticipantButton = event.target.closest("[data-delete-participant]");
  if (deleteParticipantButton) await deleteParticipant(deleteParticipantButton.dataset.deleteParticipant);
  const editStatementButton = event.target.closest("[data-edit-statement]");
  if (editStatementButton) editStatement(editStatementButton.dataset.editStatement, editStatementButton.dataset.type, editStatementButton.dataset.id);
  const deleteStatementButton = event.target.closest("[data-delete-statement]");
  if (deleteStatementButton) await deleteStatement(deleteStatementButton.dataset.deleteStatement, deleteStatementButton.dataset.type, deleteStatementButton.dataset.id);
  const contentButton = event.target.closest("[data-content-id]");
  if (contentButton) {
    selectedContentId = contentButton.dataset.contentId;
    render();
  }
  const editContentButton = event.target.closest("[data-edit-content]");
  if (editContentButton) editContent(editContentButton.dataset.editContent, editContentButton.dataset.field);
  const contentStatusButton = event.target.closest("[data-content-status]");
  if (contentStatusButton) updateContentStatus(contentStatusButton.dataset.contentStatus, contentStatusButton.dataset.status);
  const editTaskButton = event.target.closest("[data-edit-task]");
  if (editTaskButton) openTaskDialog(editTaskButton.dataset.editTask);
  const copyButton = event.target.closest("[data-copy-text]");
  if (copyButton) copyText(copyButton.dataset.copyText);
  const copyContentButton = event.target.closest("[data-copy-content]");
  if (copyContentButton) {
    const draft = currentEvent()?.contentDrafts.find((item) => item.id === copyContentButton.dataset.copyContent);
    if (draft) {
      const warning = draft.status === "approved" ? "" : "【待审核草稿｜引用事实未全部确认，请勿直接发布】\n\n";
      copyText(`${warning}${draft.headline}\n\n${draft.summary}\n\n短视频开场：${draft.shortVideo}`);
    }
  }
});

document.addEventListener("change", async (event) => {
  if (event.target.matches('#task-form select[name="status"]')) {
    document.querySelector('#task-form [name="result"]').required = event.target.value === "done";
    return;
  }
  if (event.target.matches('#roster-import-form input[name="rosterFile"]')) {
    await inspectRosterFile(event.target.files?.[0]);
    return;
  }
  if (event.target.matches("[data-roster-mapping]")) {
    if (!pendingRosterImport) return;
    pendingRosterImport.mapping[event.target.dataset.rosterMapping] = Number(event.target.value);
    analyzePendingRoster();
    return;
  }
  if (event.target.matches("[data-roster-row-action]")) {
    const row = pendingRosterImport?.analysis?.rows.find((item) => item.id === event.target.dataset.rosterRowAction);
    if (!row) return;
    row.action = event.target.value;
    renderRosterPreview();
    return;
  }
  if (event.target.matches('#identity-form input[name="photo"]')) {
    try {
      pendingIdentityPhoto = await resizeIdentityPhoto(event.target.files?.[0]);
      const name = document.querySelector('#identity-form [name="name"]')?.value || "";
      updateIdentityPhotoPreview(pendingIdentityPhoto, name);
      showToast("照片已在本机压缩，保存资料后生效");
    } catch (error) {
      event.target.value = "";
      showToast(error.message || "照片处理失败", "warning");
    }
    return;
  }
  if (event.target.matches('#participant-export-form [name="includeContact"]')) {
    renderParticipantExportPreview();
    return;
  }
  if (event.target.matches('[name="backupFile"]')) {
    await inspectBackupFile(event.target.files?.[0]);
    return;
  }
  if (event.target.matches('[name="confirmReplace"]')) {
    updateBackupImportButton();
    return;
  }
  if (event.target.matches('[data-action="switch-event"]')) {
    state.activeEventId = event.target.value;
    dashboardReviewQuery = "";
    taskFilter = "all";
    participantQuery = "";
    attendanceQuery = "";
    attendanceFilter = "all";
    selectedParticipantId = currentEvent()?.participants[0]?.id ?? null;
    selectedContentId = currentEvent()?.contentDrafts[0]?.id ?? null;
    saveState();
    render();
  }
  if (event.target.matches("[data-task-id]")) {
    const task = currentEvent()?.tasks.find((item) => item.id === event.target.dataset.taskId);
    if (!task) return;
    const nextStatus = event.target.value;
    if (nextStatus === "done" && !String(task.result || "").trim()) {
      event.target.value = task.status;
      openTaskDialog(task.id);
      const form = document.querySelector("#task-form");
      form.elements.status.value = "done";
      form.elements.result.required = true;
      form.elements.result.focus();
      showToast("标记完成前，请先补充执行结果", "warning");
      return;
    }
    task.status = nextStatus;
    saveState();
    render();
    showToast(`任务已移至“${statusLabel(task.status)}”`);
  }
  if (event.target.matches("[data-attendance-status]")) {
    updateAttendanceStatus(event.target.dataset.attendanceStatus, event.target.value);
    return;
  }
  if (event.target.matches("[data-field-status]")) {
    const participantId = event.target.dataset.fieldStatus;
    const item = findParticipant(participantId)?.fields.find((field) => field.key === event.target.dataset.key);
    if (!item) return;
    item.status = event.target.value;
    item.reviewedAt = new Date().toISOString();
    const staleDrafts = item.status === "rejected" ? invalidateApprovedDrafts(currentEvent().contentDrafts, participantId) : 0;
    saveState();
    render();
    showToast(`基础字段已标记为“${statusLabel(item.status)}”${staleDrafts ? `；${staleDrafts}份已审核草稿已退回修改` : ""}`);
  }
  if (event.target.matches('input[name="directoryEntry"]')) updateDirectorySelectedCount();
});

document.addEventListener("input", (event) => {
  if (event.target.matches('[data-action="dashboard-review-search"]')) {
    if (!dashboardSearchComposing && !event.isComposing) updateDashboardReviewSearch(event.target);
    return;
  }
  if (event.target.matches('[data-action="directory-search"]')) {
    renderDirectoryCandidates(event.target.value);
    return;
  }
  if (event.target.matches('[data-action="master-directory-search"]')) {
    if (masterDirectorySearchComposing || event.isComposing) return;
    updateMasterDirectorySearch(event.target);
    return;
  }
  if (event.target.matches('[data-action="attendance-search"]')) {
    if (attendanceSearchComposing || event.isComposing) return;
    updateAttendanceSearch(event.target);
    return;
  }
  if (!event.target.matches('[data-action="participant-search"]') || participantSearchComposing || event.isComposing) return;
  updateParticipantSearch(event.target);
});

document.addEventListener("compositionstart", (event) => {
  if (event.target.matches('[data-action="dashboard-review-search"]')) dashboardSearchComposing = true;
  if (event.target.matches('[data-action="participant-search"]')) participantSearchComposing = true;
  if (event.target.matches('[data-action="master-directory-search"]')) masterDirectorySearchComposing = true;
  if (event.target.matches('[data-action="attendance-search"]')) attendanceSearchComposing = true;
});

document.addEventListener("compositionend", (event) => {
  if (event.target.matches('[data-action="dashboard-review-search"]')) {
    dashboardSearchComposing = false;
    updateDashboardReviewSearch(event.target);
    return;
  }
  if (event.target.matches('[data-action="attendance-search"]')) {
    attendanceSearchComposing = false;
    updateAttendanceSearch(event.target);
    return;
  }
  if (event.target.matches('[data-action="master-directory-search"]')) {
    masterDirectorySearchComposing = false;
    updateMasterDirectorySearch(event.target);
    return;
  }
  if (!event.target.matches('[data-action="participant-search"]')) return;
  participantSearchComposing = false;
  updateParticipantSearch(event.target);
});

function updateParticipantSearch(input) {
  participantQuery = input.value;
  const cursor = input.selectionStart;
  render();
  const search = document.querySelector('[data-action="participant-search"]');
  search?.focus();
  search?.setSelectionRange(cursor, cursor);
}

function updateMasterDirectorySearch(input) {
  masterDirectoryQuery = input.value;
  const cursor = input.selectionStart;
  render();
  const search = document.querySelector('[data-action="master-directory-search"]');
  search?.focus();
  search?.setSelectionRange(cursor, cursor);
}

function updateAttendanceSearch(input) {
  attendanceQuery = input.value;
  const cursor = input.selectionStart;
  render();
  const search = document.querySelector('[data-action="attendance-search"]');
  search?.focus();
  search?.setSelectionRange(cursor, cursor);
}

document.querySelector("#event-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const eventId = String(form.get("eventId") || "");
  const values = {
    title: String(form.get("title")).trim(),
    date: String(form.get("date")),
    location: String(form.get("location")).trim() || "地点待定",
    theme: String(form.get("theme")).trim(),
    status: String(form.get("status") || "preparing"),
  };
  const existing = state.events.find((item) => item.id === eventId);
  let savedEvent = existing;
  if (existing) {
    Object.assign(existing, values);
  } else {
    savedEvent = {
      id: createId("event"),
      ...values,
      isDemo: false,
      createdAt: new Date().toISOString(),
      participants: [], matches: [], opportunities: [], tasks: [], contentDrafts: [], importBatches: [],
    };
    state.events.push(savedEvent);
  }
  state.activeEventId = savedEvent.id;
  participantQuery = "";
  saveState();
  event.currentTarget.reset();
  eventDialog.close();
  setView(existing ? activeView : "participants");
  showToast(existing ? "活动信息与阶段已更新" : "活动已创建，接下来录入参会者资料");
});

rosterImportForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await commitRosterImport();
});

document.querySelector("#participant-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const activeEvent = currentEvent();
  if (!activeEvent) return;
  const form = new FormData(event.currentTarget);
  const attendanceStatus = ["registered", "attended", "absent"].includes(String(form.get("attendanceStatus")))
    ? String(form.get("attendanceStatus"))
    : participantIntakeDefaultAttendance;
  const result = analyzeTranscript({
    name: form.get("name"), company: form.get("company"), title: form.get("title"), city: form.get("city"), transcript: form.get("transcript"), serviceCatalog: state.settings.serviceCatalog,
  });
  result.participant.attendanceStatus = attendanceStatus;
  result.participant.phone = String(form.get("phone") || "").trim();
  result.participant.wechat = String(form.get("wechat") || "").trim();
  result.participant.photo = "";
  const newMatches = attendanceStatus === "attended" ? suggestMatches(result.participant, attendedParticipants(activeEvent)) : [];
  activeEvent.participants.push(result.participant);
  if (attendanceStatus === "attended") activeEvent.opportunities.push(...result.opportunities);
  activeEvent.matches.push(...newMatches);
  if (attendanceStatus === "attended" && result.participant.transcript) activeEvent.contentDrafts.push(result.contentDraft);
  const taskTitle = attendanceStatus === "registered"
    ? `确认${result.participant.name}是否到场并补充资料`
    : attendanceStatus === "absent"
      ? `跟进${result.participant.name}未到场原因及后续意愿`
      : `核实${result.participant.name}的信息缺口与合作条件`;
  activeEvent.tasks.push({ id: createId("task"), title: taskTitle, participantId: result.participant.id, assignee: "待分配", due: inputDateFromNow(2), status: "todo", kind: attendanceStatus === "attended" ? "AI建议" : "到场确认" });
  selectedParticipantId = result.participant.id;
  if (attendanceStatus === "attended" && result.participant.transcript) selectedContentId = result.contentDraft.id;
  participantQuery = "";
  saveState();
  event.currentTarget.reset();
  participantDialog.close();
  setView("participants");
  showToast(`${result.participant.name}已录入为“${attendanceLabel(attendanceStatus)}”${newMatches.length ? `，发现 ${newMatches.length} 组待确认匹配` : ""}`);
});

document.querySelector("#identity-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const participant = findParticipant(String(form.get("participantId")));
  if (!participant) return;
  participant.name = String(form.get("name") || "").trim();
  participant.company = String(form.get("company") || "").trim();
  participant.title = String(form.get("title") || "").trim() || "职务未填写";
  participant.phone = String(form.get("phone") || "").trim();
  participant.wechat = String(form.get("wechat") || "").trim();
  if (pendingIdentityPhoto !== null) participant.photo = pendingIdentityPhoto;
  if (!participant.name || !participant.company) return;
  const staleDrafts = invalidateApprovedDrafts(currentEvent().contentDrafts, participant.id);
  saveState();
  identityDialog.close();
  pendingIdentityPhoto = null;
  render();
  showToast(`参会者身份资料已更新${staleDrafts ? `；${staleDrafts}份已审核草稿已退回修改` : ""}`);
});

document.querySelector("#transcript-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const activeEvent = currentEvent();
  const form = new FormData(event.currentTarget);
  const participant = findParticipant(String(form.get("participantId")));
  const transcript = String(form.get("transcript") || "").trim();
  if (!activeEvent || !participant || !transcript) return;
  if (transcript === String(participant.transcript || "").trim()) {
    transcriptDialog.close();
    showToast("原始材料没有变化");
    return;
  }
  if (participant.transcript) {
    const approved = await askConfirm({
      title: "保存原文并重新整理？",
      message: "AI待核实内容会重新生成；旧匹配、服务机会和已审核内容会退回复核。仍能定位原文的人工确认内容会保留。",
      confirmLabel: "保存并重新整理",
    });
    if (!approved) return;
  }

  const refreshed = analyzeTranscript({
    name: participant.name,
    company: participant.company,
    title: participant.title,
    city: participant.city === "待确认" ? "" : participant.city,
    transcript,
    serviceCatalog: state.settings.serviceCatalog,
  });
  const merged = mergeParticipantReanalysis(participant, refreshed.participant);
  const participantIndex = activeEvent.participants.findIndex((item) => item.id === participant.id);
  activeEvent.participants[participantIndex] = merged;

  const staleMatchCount = invalidateParticipantMatches(participant.id);
  const linkedOpportunityIds = new Set(
    activeEvent.opportunities.filter((item) => item.participantId === participant.id).map((item) => item.id),
  );
  activeEvent.tasks.forEach((task) => {
    if (!linkedOpportunityIds.has(task.sourceOpportunityId)) return;
    if (["todo", "doing"].includes(task.status)) task.status = "invalid";
    task.invalidReason = "服务机会已根据新原始材料重新整理";
    delete task.sourceOpportunityId;
  });
  activeEvent.opportunities = activeEvent.opportunities.filter((item) => item.participantId !== participant.id);
  activeEvent.contentDrafts = activeEvent.contentDrafts.filter((item) => item.participantId !== participant.id);

  const isAttended = (merged.attendanceStatus || "attended") === "attended";
  if (isAttended) {
    activeEvent.opportunities.push(...refreshed.opportunities.map((item) => ({
      ...item,
      id: createId("op"),
      participantId: participant.id,
    })));
    const draft = { ...refreshed.contentDraft, id: createId("content"), participantId: participant.id };
    activeEvent.contentDrafts.push(draft);
    selectedContentId = draft.id;
  }
  const rebuiltMatches = rebuildPendingMatches(activeEvent);
  saveState();
  transcriptDialog.close();
  render();
  showToast(`原始材料已更新并重新整理${staleMatchCount ? `；${staleMatchCount}组旧匹配已失效` : ""}${rebuiltMatches ? `；生成${rebuiltMatches}组待确认匹配` : ""}`);
});

document.querySelector("#statement-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const participant = findParticipant(String(form.get("participantId")));
  const collection = String(form.get("collection"));
  const line = Number(form.get("line"));
  const sourceLine = toSourceLines(participant?.transcript || "").find((item) => item.number === line);
  const quote = sourceLine?.text;
  const text = String(form.get("text") || "").trim();
  if (!participant || !["offers", "needs"].includes(collection) || !quote || !text) return;
  participant[collection].push({
    id: createId(collection === "offers" ? "offer" : "need"),
    text,
    quote,
    line,
    status: String(form.get("status")) === "confirmed" ? "confirmed" : "verify",
    origin: "manual",
    kind: collection === "offers" ? "offer" : "need",
    reviewedAt: String(form.get("status")) === "confirmed" ? new Date().toISOString() : "",
  });
  invalidateApprovedDrafts(currentEvent().contentDrafts, participant.id);
  const existingPairKeys = new Set(currentEvent().matches.map((match) => [match.providerId, match.receiverId].sort().join("|")));
  const addedMatches = (participant.attendanceStatus || "attended") === "attended"
    ? suggestMatches(participant, attendedParticipants(currentEvent()).filter((item) => item.id !== participant.id))
      .filter((match) => !existingPairKeys.has([match.providerId, match.receiverId].sort().join("|")))
    : [];
  currentEvent().matches.push(...addedMatches);
  saveState();
  event.currentTarget.reset();
  statementDialog.close();
  render();
  showToast(`人工${collection === "offers" ? "供给" : "需求"}已保存并绑定原文${addedMatches.length ? `；新增 ${addedMatches.length} 组匹配候选` : ""}`);
});

document.querySelector("#existing-participant-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const activeEvent = currentEvent();
  if (!activeEvent) return;
  const selected = [...event.currentTarget.querySelectorAll('input[name="directoryEntry"]:checked')];
  if (!selected.length) {
    showToast("请至少选择一位历史参会者", "warning");
    return;
  }

  let matchCount = 0;
  const added = [];
  selected.forEach((input) => {
    const [sourceEventId, sourceParticipantId] = input.value.split("|");
    const result = addHistoricalParticipantToCurrent(sourceEventId, sourceParticipantId);
    if (result.error) return;
    matchCount += result.matchCount;
    added.push(result.clone);
  });

  if (!added.length) return;
  selectedParticipantId = added[0].id;
  participantQuery = "";
  saveState();
  event.currentTarget.reset();
  existingParticipantDialog.close();
  setView("participants");
  showToast(`已添加 ${added.length} 位历史参会者，全部保持待核实；发现 ${matchCount} 组匹配候选`);
});

document.querySelector("#edit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const kind = String(form.get("kind"));
  const participantId = String(form.get("participantId"));
  const collection = String(form.get("collection"));
  const itemId = String(form.get("itemId"));
  const key = String(form.get("key"));
  const value = String(form.get("value")).trim();
  if (!value) return;

  if (kind === "field") {
    const participant = findParticipant(participantId);
    const item = participant?.fields.find((entry) => entry.key === key);
    if (!item) return;
    item.value = value;
    item.status = "confirmed";
    item.origin = "manual";
    item.reviewedAt = new Date().toISOString();
    if (!item.quote.includes("工作人员已人工修改")) item.quote = `${item.quote}（工作人员已人工修改）`;
    if (key === "industry") participant.industry = value;
    if (key === "city") participant.city = value;
    invalidateApprovedDrafts(currentEvent().contentDrafts, participantId);
  } else if (kind === "statement") {
    const participant = findParticipant(participantId);
    const item = participant?.[collection]?.find((entry) => entry.id === itemId);
    const sourceLine = toSourceLines(participant?.transcript || "").find((entry) => entry.number === Number(form.get("sourceLine")));
    if (!item || !sourceLine) {
      showToast("请为这条内容重新选择有效的原文依据", "warning");
      return;
    }
    item.text = value;
    item.line = sourceLine.number;
    item.quote = sourceLine.text;
    item.sourceOutdated = false;
    item.status = "confirmed";
    item.origin = "manual";
    item.reviewedAt = new Date().toISOString();
    invalidateApprovedDrafts(currentEvent().contentDrafts, participantId);
    invalidateParticipantMatches(participantId);
  } else if (kind === "content") {
    const item = currentEvent()?.contentDrafts.find((draft) => draft.id === itemId);
    if (!item) return;
    item[key] = value;
    item.status = "draft";
    item.reviewedAt = "";
  }

  saveState();
  editDialog.close();
  render();
  showToast(kind === "content" ? "草稿已更新，发布前仍需审核" : "修改已保存并标记为人工确认");
});

document.querySelector("#services-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const names = String(new FormData(event.currentTarget).get("services")).split("\n").map((item) => item.trim()).filter(Boolean);
  state.settings.serviceCatalog = buildServiceCatalog(names, state.settings.serviceCatalog);
  saveState();
  servicesDialog.close();
  render();
  showToast("演示服务目录已更新");
});

document.querySelector("#task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const activeEvent = currentEvent();
  if (!activeEvent) return;
  const form = new FormData(event.currentTarget);
  const taskId = String(form.get("taskId") || "");
  const values = {
    title: String(form.get("title") || "").trim(),
    participantId: String(form.get("participantId") || ""),
    assignee: String(form.get("assignee") || "").trim() || "待分配",
    due: String(form.get("due") || ""),
    kind: String(form.get("kind") || "其他"),
    status: String(form.get("status") || "todo"),
    result: String(form.get("result") || "").trim(),
  };
  if (!values.title || !values.due) return;
  if (values.status === "done" && !values.result) {
    showToast("已完成任务必须填写执行结果", "warning");
    event.currentTarget.elements.result.focus();
    return;
  }

  const existing = activeEvent.tasks.find((task) => task.id === taskId);
  if (existing) Object.assign(existing, values);
  else activeEvent.tasks.push({ id: createId("task"), ...values });

  saveState();
  taskDialog.close();
  render();
  showToast(existing ? "跟进任务已更新" : "任务已加入跟进看板");
});

document.querySelector("#backup-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!pendingBackupImport || !form.elements.confirmReplace.checked) {
    showToast("请先选择通过校验的备份，并确认覆盖风险", "warning");
    return;
  }

  state = pendingBackupImport;
  if (!state.events.some((item) => item.id === state.activeEventId)) {
    state.activeEventId = state.events[0]?.id || "";
  }
  selectedParticipantId = currentEvent()?.participants[0]?.id ?? null;
  selectedContentId = currentEvent()?.contentDrafts[0]?.id ?? null;
  selectedMasterDirectoryKey = "";
  participantQuery = "";
  masterDirectoryQuery = "";
  pendingBackupImport = null;
  saveState();
  backupDialog.close();
  setView("dashboard");
  showToast("备份已恢复；当前浏览器资料已替换");
});

window.addEventListener("beforeunload", (event) => {
  const dirtyDialog = [...document.querySelectorAll("dialog[open]")].some(hasUnsavedDialogChanges);
  if (!storageSaveFailed && !dirtyDialog) return;
  event.preventDefault();
  event.returnValue = "";
});

window.addEventListener("hashchange", () => {
  const requested = location.hash.slice(1);
  if (!validViews.has(requested) || requested === activeView) return;
  activeView = requested;
  render();
});

render();
updateStorageNotice();
if (startupNotice) showToast(startupNotice, startupNotice.includes("未更新") ? "warning" : "success");
