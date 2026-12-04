const FIELD_DEFINITIONS = [
  { key: "name", label: "姓名", required: true, aliases: ["姓名", "企业家姓名", "联系人", "负责人", "老板姓名"] },
  { key: "company", label: "企业", required: true, aliases: ["企业", "企业名称", "公司", "公司名称", "单位", "商户名称"] },
  { key: "title", label: "职务", aliases: ["职务", "职位", "身份", "岗位"] },
  { key: "city", label: "城市/地区", aliases: ["城市", "地区", "经营区域", "所在地", "所在城市"] },
  { key: "phone", label: "手机号", aliases: ["手机号", "手机", "联系电话", "电话", "联系方式"] },
  { key: "wechat", label: "微信号", aliases: ["微信号", "微信", "微信id", "微信账号"] },
  { key: "attendanceStatus", label: "到场状态", aliases: ["到场状态", "参会状态", "报名状态", "是否到场", "签到状态"] },
  { key: "note", label: "报名备注", aliases: ["报名备注", "备注", "说明", "邀约备注"] },
];

export const ROSTER_FIELDS = FIELD_DEFINITIONS.map((field) => ({ ...field, aliases: [...field.aliases] }));

export function normalizeRosterText(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).replace(/\s+/g, " ").trim();
}

function normalizedHeader(value) {
  return normalizeRosterText(value)
    .toLocaleLowerCase("zh-CN")
    .replace(/[\s_（）()【】\[\]：:·.\-/\\]/g, "");
}

function normalizedIdentity(value) {
  return normalizeRosterText(value)
    .toLocaleLowerCase("zh-CN")
    .replace(/[\s（）()【】\[\]·.，,。'"“”‘’\-_/\\]/g, "");
}

export function normalizePhone(value) {
  const raw = normalizeRosterText(value);
  if (!raw) return "";
  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  return `${hasPlus ? "+" : ""}${digits}`;
}

function normalizeWechat(value) {
  return normalizeRosterText(value).toLocaleLowerCase("zh-CN");
}

export function detectRosterMapping(headers = []) {
  const normalizedHeaders = headers.map(normalizedHeader);
  const used = new Set();
  const mapping = {};
  FIELD_DEFINITIONS.forEach((field) => {
    const aliases = field.aliases.map(normalizedHeader);
    let index = normalizedHeaders.findIndex((header, headerIndex) => !used.has(headerIndex) && aliases.includes(header));
    if (index < 0) {
      index = normalizedHeaders.findIndex((header, headerIndex) => !used.has(headerIndex) && aliases.some((alias) => (
        header.length >= 2 && (header.includes(alias) || alias.includes(header))
      )));
    }
    mapping[field.key] = index;
    if (index >= 0) used.add(index);
  });
  return mapping;
}

export function parseCsvMatrix(source = "") {
  const text = String(source || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}

export function attendanceFromValue(value) {
  const normalized = normalizedIdentity(value);
  if (!normalized) return "registered";
  if (["已到场", "到场", "已签到", "签到", "参加", "是", "yes", "y", "1"].includes(normalized)) return "attended";
  if (["未到场", "缺席", "未参加", "爽约", "否", "no", "n", "0"].includes(normalized)) return "absent";
  return "registered";
}

export function buildRosterKnownPeople(events = [], activeEventId = "") {
  const grouped = new Map();
  events.forEach((event) => {
    (event.participants || []).forEach((participant) => {
      const nameKey = normalizedIdentity(participant.name);
      const companyKey = normalizedIdentity(participant.company);
      const identityKey = nameKey && companyKey
        ? `${nameKey}|${companyKey}`
        : `${event.id}|${participant.id}`;
      const record = {
        eventId: event.id,
        eventTitle: event.title,
        eventDate: event.date || "",
        active: event.id === activeEventId,
        participantId: participant.id,
        participant,
        nameKey,
        companyKey,
        phoneKeys: normalizePhone(participant.phone) ? [normalizePhone(participant.phone)] : [],
        wechatKeys: normalizeWechat(participant.wechat) ? [normalizeWechat(participant.wechat)] : [],
      };
      const existing = grouped.get(identityKey);
      if (!existing) {
        grouped.set(identityKey, record);
        return;
      }
      existing.phoneKeys = [...new Set([...existing.phoneKeys, ...record.phoneKeys])];
      existing.wechatKeys = [...new Set([...existing.wechatKeys, ...record.wechatKeys])];
      const shouldReplace = (!existing.active && record.active)
        || (existing.active === record.active && record.eventDate > existing.eventDate);
      if (shouldReplace) {
        record.phoneKeys = existing.phoneKeys;
        record.wechatKeys = existing.wechatKeys;
        grouped.set(identityKey, record);
      }
    });
  });
  return [...grouped.values()];
}

function dedupeCandidates(candidates) {
  const byRecord = new Map();
  candidates.forEach((candidate) => {
    const key = `${candidate.person.eventId}|${candidate.person.participantId}`;
    const existing = byRecord.get(key);
    if (!existing || candidate.score > existing.score) byRecord.set(key, candidate);
    else if (candidate.score === existing.score && !existing.reasons.includes(candidate.reason)) existing.reasons.push(candidate.reason);
  });
  return [...byRecord.values()].sort((a, b) => b.score - a.score || Number(b.person.active) - Number(a.person.active));
}

function matchKnownPeople(record, knownPeople) {
  const nameKey = normalizedIdentity(record.name);
  const companyKey = normalizedIdentity(record.company);
  const phoneKey = normalizePhone(record.phone);
  const wechatKey = normalizeWechat(record.wechat);
  const candidates = [];
  knownPeople.forEach((person) => {
    const phoneKeys = person.phoneKeys || (person.phoneKey ? [person.phoneKey] : []);
    const wechatKeys = person.wechatKeys || (person.wechatKey ? [person.wechatKey] : []);
    if (phoneKey && phoneKeys.includes(phoneKey)) candidates.push({ person, score: 100, reason: "手机号一致", reasons: ["手机号一致"] });
    if (wechatKey && wechatKeys.includes(wechatKey)) candidates.push({ person, score: 98, reason: "微信号一致", reasons: ["微信号一致"] });
    if (nameKey && companyKey && nameKey === person.nameKey && companyKey === person.companyKey) candidates.push({ person, score: 92, reason: "姓名与企业一致", reasons: ["姓名与企业一致"] });
    else if (nameKey && nameKey === person.nameKey) candidates.push({ person, score: 62, reason: "姓名一致，企业不同或缺失", reasons: ["姓名一致，企业不同或缺失"] });
  });
  return dedupeCandidates(candidates);
}

function isBlankRow(row) {
  return !row.some((value) => normalizeRosterText(value));
}

function valueAt(row, mapping, key) {
  const index = Number(mapping[key]);
  return Number.isInteger(index) && index >= 0 ? normalizeRosterText(row[index]) : "";
}

export function analyzeRosterRows(matrix = [], mapping = {}, knownPeople = [], options = {}) {
  const maxRows = options.maxRows || 1000;
  const headers = matrix[0] || [];
  const dataRows = matrix.slice(1);
  if (dataRows.length > maxRows) throw new Error(`单次最多处理 ${maxRows} 行，请拆分文件后重试`);
  const results = [];
  const batchIdentity = new Map();
  const batchPhone = new Map();
  const batchWechat = new Map();
  let blankCount = 0;

  dataRows.forEach((sourceRow, index) => {
    const row = Array.isArray(sourceRow) ? sourceRow : [];
    if (isBlankRow(row)) {
      blankCount += 1;
      return;
    }
    const record = {
      name: valueAt(row, mapping, "name"),
      company: valueAt(row, mapping, "company"),
      title: valueAt(row, mapping, "title"),
      city: valueAt(row, mapping, "city"),
      phone: valueAt(row, mapping, "phone"),
      wechat: valueAt(row, mapping, "wechat"),
      attendanceStatus: attendanceFromValue(valueAt(row, mapping, "attendanceStatus")),
      note: valueAt(row, mapping, "note"),
    };
    const errors = [];
    const warnings = [];
    if (!record.name) errors.push("缺少姓名");
    if (!record.company) errors.push("缺少企业");
    if (record.phone) {
      const normalized = normalizePhone(record.phone);
      if (normalized.replace(/^\+/, "").length < 6 || normalized.replace(/^\+/, "").length > 20) warnings.push("手机号格式需要人工确认");
    }
    const identityKey = `${normalizedIdentity(record.name)}|${normalizedIdentity(record.company)}`;
    if (identityKey !== "|" && batchIdentity.has(identityKey)) {
      errors.push(`姓名与企业同文件第 ${batchIdentity.get(identityKey)} 行重复`);
    } else if (identityKey !== "|") {
      batchIdentity.set(identityKey, index + 2);
    }
    const phoneKey = normalizePhone(record.phone);
    if (phoneKey && batchPhone.has(phoneKey)) {
      errors.push(`手机号与文件第 ${batchPhone.get(phoneKey)} 行重复`);
    } else if (phoneKey) {
      batchPhone.set(phoneKey, index + 2);
    }
    const wechatKey = normalizeWechat(record.wechat);
    if (wechatKey && batchWechat.has(wechatKey)) {
      errors.push(`微信号与文件第 ${batchWechat.get(wechatKey)} 行重复`);
    } else if (wechatKey) {
      batchWechat.set(wechatKey, index + 2);
    }

    const candidates = errors.length ? [] : matchKnownPeople(record, knownPeople);
    const best = candidates[0];
    const equallyStrong = best ? candidates.filter((candidate) => candidate.score === best.score) : [];
    if (equallyStrong.length > 1) errors.push("多个历史档案具有相同的强匹配依据，请人工选择");
    const exact = best && best.score >= 90 && equallyStrong.length === 1;
    const possible = best && best.score < 90;
    let status = "ready";
    let action = "new";
    if (errors.length) {
      status = "error";
      action = "skip";
    } else if (exact) {
      status = best.person.active ? "duplicate-current" : "duplicate-history";
      action = best.person.active ? "skip" : "reuse";
    } else if (possible) {
      status = "possible-duplicate";
      action = "review";
      warnings.push("仅姓名相同，不能自动判定为同一人");
    }
    results.push({
      id: `row-${index + 2}`,
      rowNumber: index + 2,
      record,
      sourceRow: [...row],
      errors,
      warnings,
      candidates,
      bestCandidate: exact || possible ? best : null,
      status,
      action,
    });
  });

  const mappedColumns = new Set(Object.values(mapping).filter((index) => Number(index) >= 0));
  const duplicateMappings = Object.values(mapping)
    .filter((index) => Number(index) >= 0)
    .filter((index, position, indexes) => indexes.indexOf(index) !== position);
  const mappingErrors = [];
  if (Number(mapping.name) < 0) mappingErrors.push("请指定“姓名”列");
  if (Number(mapping.company) < 0) mappingErrors.push("请指定“企业”列");
  if (duplicateMappings.length) mappingErrors.push("同一列不能映射到多个字段");
  if (!headers.length || !mappedColumns.size) mappingErrors.push("没有识别到可用的表头");

  return {
    headers: headers.map(normalizeRosterText),
    rows: results,
    blankCount,
    mappingErrors,
    summary: summarizeRosterRows(results),
  };
}

export function summarizeRosterRows(rows = []) {
  return rows.reduce((summary, row) => {
    summary.total += 1;
    if (row.status === "ready") summary.ready += 1;
    if (["duplicate-current", "duplicate-history"].includes(row.status)) summary.duplicates += 1;
    if (row.status === "possible-duplicate") summary.review += 1;
    if (row.status === "error") summary.errors += 1;
    if (row.action === "new") summary.importNew += 1;
    if (row.action === "reuse") summary.reuse += 1;
    if (row.action === "skip") summary.skip += 1;
    if (row.action === "review") summary.unresolved += 1;
    return summary;
  }, { total: 0, ready: 0, duplicates: 0, review: 0, errors: 0, importNew: 0, reuse: 0, skip: 0, unresolved: 0 });
}
