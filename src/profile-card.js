// Layout only: the caller supplies already-confirmed, contact-opted-in data.
export function wrapCardText(text, maxWidth, measure) {
  const lines = [];
  for (const paragraph of String(text ?? "").split(/\r?\n/)) {
    let line = "";
    for (const character of paragraph) {
      if (line && measure(line + character) > maxWidth) {
        lines.push(line);
        line = character;
      } else line += character;
    }
    lines.push(line);
  }
  return lines;
}

export function layoutProfileCard({ participant, event, data, generatedDate, measure }) {
  const width = 1080;
  const text = [];
  const sections = [];
  const addLines = (value, x, y, maxWidth, font, lineHeight, color) => {
    const lines = wrapCardText(value, maxWidth, (line) => measure(line, font));
    lines.forEach((line) => {
      text.push({ value: line, x, y, font, color });
      y += lineHeight;
    });
    return y;
  };
  const isDemo = Boolean(event.isDemo || participant.sourceIsDemo);
  let y = addLines(isDemo ? "虚构演示档案 · 仅供功能演练" : "个人确认档案 · 本机生成", 240, 75, 776, "600 22px sans-serif", 32, "#dce7ff");
  y = addLines(participant.name, 240, y + 24, 776, "700 46px sans-serif", 60, "#ffffff");
  y = addLines([participant.title, participant.company].filter(Boolean).join(" · "), 240, y + 2, 776, "26px sans-serif", 38, "#ffffff");
  y = addLines(event.title, 240, y + 10, 776, "22px sans-serif", 32, "#dce7ff");
  const attendance = { attended: "已到场", registered: "已报名·待确认", absent: "未到场" }[participant.attendanceStatus || "attended"] || "状态待确认";
  y = addLines(`到场状态：${attendance}`, 240, y + 2, 776, "22px sans-serif", 32, "#dce7ff");
  const headerHeight = Math.max(290, y + 24);
  y = headerHeight + 38;
  const groups = [
    ...(data.contacts.length ? [["联系方式（已主动勾选导出）", data.contacts]] : []),
    ["已确认基础信息", data.fields.map((item) => `${item.label}：${item.value}`)],
    ["可以提供 · 已确认", data.offers.map((item) => item.text)],
    ["正在寻找 · 已确认", data.needs.map((item) => item.text)],
  ];
  for (const [title, items] of groups) {
    const top = y;
    y = addLines(title, 80, y + 38, 920, "600 23px sans-serif", 34, "#2453bf") + 14;
    for (const [index, item] of (items.length ? items : ["暂无已确认内容"]).entries()) {
      text.push({ value: String(index + 1).padStart(2, "0"), x: 80, y, font: "20px sans-serif", color: "#718096" });
      y = addLines(item, 128, y, 860, "26px sans-serif", 39, items.length ? "#1c2c44" : "#617087") + 18;
    }
    sections.push({ y: top, height: y - top + 8 });
    y += 30;
  }
  y = addLines("仅含工作人员已确认内容，不构成企业资质、履约能力或成交背书。", 64, y + 14, 952, "20px sans-serif", 30, "#5b6b82");
  y = addLines(`本机生成 · ${generatedDate}${isDemo ? " · 虚构演示数据" : ""}`, 64, y + 8, 952, "20px sans-serif", 30, "#5b6b82");
  return { width, height: Math.ceil(y + 36), headerHeight, sections, text };
}
