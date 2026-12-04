import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { layoutProfileCard, wrapCardText } from "./src/profile-card.js";
import { loadExcelReader } from "./src/excel-loader.js";
import { STORAGE_KEY, DEMO_REFRESH_BACKUP_KEY, createInitialState, upgradeDemoCatalog } from "./src/data.js";
import * as analysis from "./src/analysis.js";

const measure = (text, font = "26px sans-serif") => [...text].length * Number(font.match(/(\d+)px/)?.[1] || 26);
const unicode = "国内柯尔克孜语资料ABC123（完整）".repeat(8);
const wrapped = wrapCardText(unicode, 200, (text) => measure(text));
assert.equal(wrapped.join(""), unicode, "长文本换行不得丢失字符");
assert.ok(wrapped.every((line) => measure(line) <= 200));
assert.deepEqual(wrapCardText("第一行\n\n第三行", 300, (text) => measure(text)), ["第一行", "", "第三行"]);

const participant = { name: "阿布都热合曼".repeat(8), title: "负责人", company: "长企业名称".repeat(18), phone: "不得默认导出的联系方式" };
const event = { title: "虚构活动".repeat(12), isDemo: true };
const data = {
  contacts: [],
  fields: Array.from({ length: 6 }, (_, index) => ({ label: `字段${index}`, value: unicode })),
  offers: Array.from({ length: 8 }, (_, index) => ({ text: `供给${index}：${unicode}` })),
  needs: Array.from({ length: 9 }, (_, index) => ({ text: `需求${index}：${unicode}` })),
};
const plan = layoutProfileCard({ participant, event, data, generatedDate: "2026/11/17", measure });
const fullText = plan.text.map((line) => line.value).join("");
assert.ok(plan.height > 1920, "较长档案必须增高，不能截断固定画布");
assert.ok(fullText.includes(participant.name));
assert.ok(fullText.includes(participant.company));
for (const item of [...data.offers, ...data.needs]) assert.ok(fullText.includes(item.text), "不得截断或漏掉已确认条目");
assert.ok(!fullText.includes(participant.phone), "仅布局已选择的导出数据，不从人物对象补入联系方式");
assert.ok(fullText.includes("虚构演示数据"));
assert.ok(fullText.includes("到场状态：已到场"));
assert.ok(plan.text.every((line) => line.y > 0 && line.y < plan.height), "页脚与正文必须在画布范围内");
assert.ok(plan.sections.every((section, index) => index === 0 || section.y > plan.sections[index - 1].y + plan.sections[index - 1].height));

// Exercise the real persistence function with a quota failure, then a successful retry.
const source = await readFile(new URL("./src/app.js", import.meta.url), "utf8");
const saveSource = source.slice(source.indexOf("function saveState()"), source.indexOf("function currentEvent()"));
const notice = { hidden: true };
const context = vm.createContext({
  state: { updatedAt: "previous-save", events: [{ id: "retained" }] },
  STORAGE_KEY: "test-only", storageSaveFailed: false,
  document: { querySelector: () => notice },
  localStorage: { setItem: () => { throw new Error("QuotaExceededError"); } },
  showToast: () => {},
});
vm.runInContext(saveSource, context);
assert.equal(vm.runInContext("saveState()", context), false);
assert.equal(context.state.updatedAt, "previous-save", "失败不能伪造上次保存时间");
assert.equal(context.storageSaveFailed, true);
assert.equal(notice.hidden, false, "保存失败提示必须持续可见");
let saved;
context.localStorage.setItem = (_key, value) => { saved = JSON.parse(value); };
assert.equal(vm.runInContext("saveState()", context), true);
assert.equal(notice.hidden, true);
assert.equal(context.storageSaveFailed, false);
assert.equal(saved.events[0].id, "retained");
assert.equal(saved.updatedAt, context.state.updatedAt);
console.log("✓ 信息卡长文本、完整条目、默认联系方式边界与动态画布");
console.log("✓ 浏览器存储失败不伪报保存时间，成功重试后清除提示");

// The optional download must be retryable, with one request for concurrent callers.
const originalWindow = globalThis.window;
const originalDocument = globalThis.document;
const scripts = [];
try {
  globalThis.window = {};
  globalThis.document = {
    createElement: () => ({ remove() { this.removed = true; } }),
    head: { append: (script) => scripts.push(script) },
  };
  const failed = loadExcelReader();
  assert.equal(failed, loadExcelReader(), "并发调用应复用组件下载");
  assert.equal(scripts.length, 1);
  assert.match(scripts[0].src, /vendor\/read-excel-file\.min\.js$/);
  scripts[0].onerror();
  await assert.rejects(failed, /UTF-8 CSV/);
  assert.equal(scripts[0].removed, true);
  const retry = loadExcelReader();
  assert.equal(scripts.length, 2, "失败后应能重试，无需刷新页面");
  const reader = () => {};
  window.readXlsxFile = reader;
  scripts[1].onload();
  assert.equal(await retry, reader);
  assert.equal(await loadExcelReader(), reader);
  assert.equal(scripts.length, 2, "已加载后不应重复下载");
} finally {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
}
console.log("✓ Excel组件按需下载、并发复用、失败重试与已加载复用");

// Run the actual startup migration against browser-storage doubles, including quota failures.
const loadSource = source.slice(source.indexOf("function loadState()"), source.indexOf("function saveState()"));
const previous = createInitialState("2026-09-18");
previous.settings.demoCatalogVersion = 3;
previous.events.push({ id: "personal", title: "手动活动", isDemo: false, date: "2026-09-01", importBatches: [], participants: [], matches: [], opportunities: [], tasks: [], contentDrafts: [] });
const previousRaw = JSON.stringify(previous);
for (const failure of [null, DEMO_REFRESH_BACKUP_KEY, STORAGE_KEY]) {
  const stored = new Map([[STORAGE_KEY, previousRaw]]);
  const writes = [];
  const migrationContext = vm.createContext({
    ...analysis, STORAGE_KEY, DEMO_REFRESH_BACKUP_KEY, createInitialState, upgradeDemoCatalog,
    startupNotice: "", startupSaveFailed: false,
    localStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => {
        writes.push(key);
        if (key === failure) throw new Error("QuotaExceededError");
        stored.set(key, value);
      },
    },
  });
  vm.runInContext(loadSource, migrationContext);
  const loaded = vm.runInContext("loadState()", migrationContext);
  assert.equal(loaded.events.find((event) => event.id === "personal").date, "2026-09-01", "启动升级不得丢弃手动活动");
  if (failure) {
    assert.equal(loaded.settings.demoCatalogVersion, 3, "备份或写入失败时不得在内存里擅自替换旧示例");
    assert.equal(stored.get(STORAGE_KEY), previousRaw, "存储失败必须保留原始数据");
    assert.match(migrationContext.startupNotice, /未更新/);
  } else {
    assert.equal(writes[0], DEMO_REFRESH_BACKUP_KEY, "必须先备份再替换示例");
    assert.equal(stored.get(DEMO_REFRESH_BACKUP_KEY), previousRaw);
    assert.equal(loaded.settings.demoCatalogVersion, 4);
    vm.runInContext("loadState()", migrationContext);
    assert.equal(stored.get(DEMO_REFRESH_BACKUP_KEY), previousRaw, "再次打开不得覆盖更新前快照");
  }
}
console.log("✓ 浏览器启动更新先备份、保留手动活动、存储失败保留旧资料与重开幂等");
