import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createInitialState } from "../src/data.js";
import { analyzeTranscript, suggestMatches } from "../src/analysis.js";

const fixture = JSON.parse(readFileSync(new URL("./participants.json", import.meta.url), "utf8"));
const serviceCatalog = createInitialState().settings.serviceCatalog;
const analyzed = [];
const matches = [];
const opportunitiesByCode = new Map();

for (const input of fixture.participants) {
  const result = analyzeTranscript({ ...input, serviceCatalog });
  const participant = { ...result.participant, testCode: input.code };
  opportunitiesByCode.set(input.code, result.opportunities);
  suggestMatches(participant, analyzed).forEach((match) => matches.push(match));
  analyzed.push(participant);
}

const codeById = new Map(analyzed.map((item) => [item.id, item.testCode]));
const summary = analyzed.map((participant) => ({
  code: participant.testCode,
  industry: participant.industry,
  offers: participant.offers.length,
  needs: participant.needs.length,
  gaps: participant.gaps.length,
}));
const pairSummary = matches.map((match) => ({
  pair: `${codeById.get(match.providerId)} → ${codeById.get(match.receiverId)}`,
  tags: match.tags.join("、"),
}));
const opportunitySummary = [...opportunitiesByCode].flatMap(([code, opportunities]) => opportunities.map((item) => ({
  code,
  serviceId: item.serviceId,
  level: item.level,
  status: item.status,
})));

const expectedIndustries = {
  P01: "食品加工",
  P02: "短视频与直播运营",
  P03: "文创与礼品设计",
  P04: "商贸渠道与零售",
  P05: "招聘与人力资源",
  P06: "餐饮与团餐",
  P07: "仓储与物流服务",
  P08: "服装与刺绣加工",
};

assert.equal(fixture.participants.length, 8, "人工测试套件应包含8位虚构参会者");
assert.ok(fixture.participants.every((item) => item.company.includes("虚构")), "所有测试企业必须明确标记为虚构");
assert.ok(analyzed.every((item) => item.offers.length && item.needs.length), "每位样例都应同时覆盖供给与需求提取");
assert.ok(
  analyzed.flatMap((item) => [...item.fields, ...item.offers, ...item.needs]).every((item) => item.status === "verify" || item.origin === "manual"),
  "自动提取结果必须保持待核实，只有人工录入城市可以直接确认",
);
Object.entries(expectedIndustries).forEach(([code, expected]) => {
  assert.equal(analyzed.find((item) => item.testCode === code)?.industry, expected, `${code}行业归类不符合测试答案`);
});
const p04 = analyzed.find((item) => item.testCode === "P04");
assert.equal(p04.offers.length, 1, "P04不得把‘希望供应商提供样品’反向识别成自己的供给");
assert.ok(p04.offers[0].quote.includes("对接便利店"), "P04供给证据应来自渠道服务原话");
assert.ok(opportunitySummary.every((item) => item.status === "needs-review"), "服务机会必须全部先进入人工复核");
assert.ok(opportunitiesByCode.get("P03").some((item) => item.serviceId === "svc-ip"), "P03应产生商标知识产权服务机会");
assert.ok(opportunitiesByCode.get("P06").some((item) => item.serviceId === "svc-tax"), "P06应产生财税服务机会");
assert.ok(opportunitiesByCode.get("P08").some((item) => item.serviceId === "svc-ip"), "P08应产生商标知识产权服务机会");
const pairKeys = new Set(pairSummary.map((item) => item.pair));
assert.ok(pairKeys.has("P02 → P01"), "短视频供给与食品企业推广需求应形成候选");
assert.ok(pairKeys.has("P05 → P02"), "招聘供给与主播招聘需求应形成候选");
assert.ok(pairKeys.has("P04 → P08"), "渠道供给与服饰品牌合作需求应形成候选");

console.log(JSON.stringify({ activity: fixture.activity, participants: summary, matches: pairSummary, opportunities: opportunitySummary }, null, 2));
