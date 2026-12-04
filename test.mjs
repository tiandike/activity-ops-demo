import assert from "node:assert/strict";
import { createInitialState, DEMO_CATALOG_VERSION, upgradeDemoCatalog } from "./src/data.js";
import {
  analyzeTranscript,
  buildContextQuestions,
  buildServiceCatalog,
  buildMasterDirectory,
  calculateReviewMetrics,
  cloneParticipantForEvent,
  csvEscape,
  detachMissingTaskReferences,
  getContentApprovalBlockers,
  getMatchAcceptanceBlockers,
  invalidateApprovedDrafts,
  isDemoData,
  markParticipantMatchesStale,
  mergeParticipantReanalysis,
  removeParticipantFromEvent,
  reconcileLinkedTask,
  rebuildPendingMatches,
  sortTasksByUrgency,
  suggestMatches,
  toSourceLines,
  validateBackupState,
} from "./src/analysis.js";
import {
  analyzeRosterRows,
  attendanceFromValue,
  buildRosterKnownPeople,
  detectRosterMapping,
  parseCsvMatrix,
} from "./src/roster-import.js";

const state = createInitialState("2026-11-18");
const demoEvent = state.events[0];

assert.equal(state.settings.demoGeneratedOn, "2026-11-18");
assert.deepEqual(state.events.map((event) => event.date), ["2026-11-18", "2026-11-16", "2026-11-13"]);
assert.equal(buildMasterDirectory(state.events).length, 45, "新批次应保留50条活动档案、45位去重人物");
assert.ok(state.events.flatMap((event) => event.tasks).filter((task) => ["todo", "doing"].includes(task.status))
  .every((task) => task.due >= "2026-11-18" && task.due <= "2026-11-25"), "新批次待办应排在当天到未来一周，不应全部逾期");
assert.ok(state.events.flatMap((event) => event.participants).every((person) => !person.phone && !person.wechat && !person.photo), "不生成可识别的联系方式或照片");
assert.equal(createInitialState(new Date("2026-12-31T16:05:00Z")).settings.demoGeneratedOn, "2027-01-01", "生成日期按北京时间跨年");
assert.deepEqual(createInitialState("2027-01-01").events.map((event) => event.date), ["2027-01-01", "2026-12-30", "2026-12-27"]);
assert.throws(() => createInitialState("2026-02-30"), /日期无效/);

const oldCatalog = createInitialState("2026-09-18");
oldCatalog.settings.demoCatalogVersion = 3;
const personalEvent = { ...structuredClone(oldCatalog.events[0]), id: "internal-kept", isDemo: false, title: "自己录入的活动" };
personalEvent.tasks[0].due = "2026-09-01";
oldCatalog.events.push(personalEvent);
oldCatalog.activeEventId = personalEvent.id;
const refreshedCatalog = upgradeDemoCatalog(oldCatalog, "2026-11-18");
assert.notEqual(refreshedCatalog, oldCatalog);
assert.equal(refreshedCatalog.settings.demoCatalogVersion, DEMO_CATALOG_VERSION);
assert.equal(refreshedCatalog.events[0].date, "2026-11-18");
assert.deepEqual(refreshedCatalog.events.find((event) => event.id === personalEvent.id), personalEvent, "手动活动、真实逾期任务和自定义资料必须原样保留");
assert.equal(refreshedCatalog.activeEventId, personalEvent.id);
assert.equal(oldCatalog.events[0].date, "2026-09-18", "升级不应修改旧快照");
assert.equal(upgradeDemoCatalog(refreshedCatalog, "2026-11-20"), refreshedCatalog, "版本已更新后不应在每次打开时重置人工修改");
const idCollision = structuredClone(oldCatalog);
idCollision.events[0].isDemo = false;
assert.deepEqual(upgradeDemoCatalog(idCollision, "2026-11-18").events[0], idCollision.events[0], "同ID的内部活动也不得替换");

const firstDemoCopy = cloneParticipantForEvent(demoEvent.participants[0], demoEvent);
const secondDemoCopy = cloneParticipantForEvent(firstDemoCopy, { id: "internal-intermediate", title: "内部活动", isDemo: false });
assert.equal(secondDemoCopy.sourceIsDemo, true, "虚构资料跨两场历史活动带入后仍必须保留虚构来源");
assert.equal(isDemoData({ isDemo: false }, secondDemoCopy), true, "CSV个人条目不得把虚构来源标为真实资料");
assert.equal(isDemoData({ isDemo: false }, {}, secondDemoCopy), true, "匹配任一方来自虚构数据，都必须标记为演示数据");
assert.equal(isDemoData({ isDemo: false }, {}), false, "真实活动中没有虚构来源的人员不应被误标为演示数据");
assert.equal(isDemoData(demoEvent), true, "虚构活动本身仍需标记为演示数据");

assert.equal(demoEvent.participants.length, 5, "演示活动必须包含5位虚构参会者");
assert.equal(state.events.length, 3, "初始数据应包含5人、30人和15人三场虚构演示活动");
const demoEvent30 = state.events.find((event) => event.id === "event-demo-30");
const demoEvent15 = state.events.find((event) => event.id === "event-demo-15");
assert.equal(demoEvent30?.participants.length, 30, "30人虚构示例必须包含30条报名档案");
assert.equal(demoEvent15?.participants.length, 15, "15人虚构示例必须包含15条报名档案");
[demoEvent30, demoEvent15].forEach((event) => {
  assert.ok(event.participants.every((participant) => participant.company.includes("虚构")), `${event.title}不得混入真实企业名称`);
  assert.ok(event.participants.every((participant) => (
    participant.transcript.split("\n").length >= 5
    && participant.fields.length >= 4
    && participant.offers.length >= 2
    && participant.needs.length >= 2
    && participant.gaps.length >= 2
    && participant.questions.length >= 4
  )), `${event.title}每位参会者都应包含完整信息、供需、缺口和追问`);
});
assert.equal(demoEvent.isDemo, true, "演示活动必须明确标记为演示数据");
assert.ok(demoEvent.participants.every((participant) => participant.company.includes("虚构")), "演示企业必须标记为虚构");
assert.ok(demoEvent.participants.every((participant) => participant.attendanceStatus === "attended"), "初始演示参会者必须明确标记为已到场");
assert.ok(
  demoEvent.participants.flatMap((participant) => [...participant.offers, ...participant.needs]).every((item) => item.quote && item.line > 0),
  "供给和需求必须包含原文与段落号",
);

const transcript = [
  "我们在乌鲁木齐提供企业礼品设计和小批量包装服务。",
  "现在希望寻找企业采购渠道，也想咨询商标注册。",
  "目前客户很多，但没有准备准确数量。",
].join("\n");

const result = analyzeTranscript({
  name: "测试人员",
  company: "测试企业（虚构）",
  title: "负责人",
  city: "乌鲁木齐",
  transcript,
  serviceCatalog: state.settings.serviceCatalog,
});

const reanalysisSource = structuredClone(result.participant);
reanalysisSource.offers.push({
  id: "manual-offer-retained",
  text: "可承接50套起订的小批量礼品包装",
  quote: "我们在乌鲁木齐提供企业礼品设计和小批量包装服务。",
  line: 1,
  status: "confirmed",
  origin: "manual",
  kind: "offer",
});
reanalysisSource.needs.push({
  id: "manual-need-outdated",
  text: "希望对接酒店采购",
  quote: "这是一段之后会被删除的旧原文。",
  line: 4,
  status: "confirmed",
  origin: "manual",
  kind: "need",
});
const reanalysisFresh = analyzeTranscript({
  name: reanalysisSource.name,
  company: reanalysisSource.company,
  title: reanalysisSource.title,
  city: reanalysisSource.city,
  transcript: `${transcript}\n补充说明：本月优先核实企业采购合作条件。`,
  serviceCatalog: state.settings.serviceCatalog,
}).participant;
const mergedReanalysis = mergeParticipantReanalysis(reanalysisSource, reanalysisFresh);
assert.equal(mergedReanalysis.id, reanalysisSource.id, "重新分析不得生成另一份人物档案");
assert.equal(mergedReanalysis.offers.find((item) => item.id === "manual-offer-retained")?.status, "confirmed", "新原文仍能定位依据时必须保留人工确认条目");
assert.equal(mergedReanalysis.needs.find((item) => item.id === "manual-need-outdated")?.status, "verify", "新原文找不到旧依据时必须退回待核实");
assert.equal(mergedReanalysis.needs.find((item) => item.id === "manual-need-outdated")?.line, 0, "失去原文依据的人工条目不得继续引用旧段落号");
assert.ok(mergedReanalysis.gaps.some((item) => item.includes("重新绑定原文依据")), "旧依据失效时必须生成醒目的信息缺口");

assert.ok(result.participant.offers.length >= 1, "应识别明确供给");
assert.ok(result.participant.needs.length >= 1, "应识别明确需求");
assert.ok(result.participant.gaps.some((gap) => gap.includes("模糊")), "应识别模糊数量表达");
assert.ok(result.participant.offers.every((item) => item.status === "verify" && item.origin === "ai"), "AI分析结果必须标记来源并保持待核实");
assert.ok(result.opportunities.some((item) => item.serviceId === "svc-ip"), "应识别商标服务机会");
assert.ok(!result.opportunities.some((item) => item.serviceId === "svc-business"), "商标注册不得误判为工商注册");
assert.ok(result.opportunities.every((item) => item.status === "needs-review"), "服务机会默认必须人工复核");

const matched = suggestMatches(result.participant, [demoEvent.participants[4]]);
assert.ok(matched.length >= 1, "文创供给与渠道需求应产生匹配候选");
assert.ok(matched.every((item) => item.status === "pending"), "匹配候选默认不得自动接受");
assert.ok(matched.every((item) => item.evidence.length === 2), "匹配必须包含双方证据");
const matchParticipants = [structuredClone(result.participant), structuredClone(demoEvent.participants[4])];
assert.ok(getMatchAcceptanceBlockers(matched[0], matchParticipants).length >= 1, "含待核实依据的匹配只能作为候选，不能直接接受引荐");
matched[0].evidence.forEach((evidence) => {
  const participant = matchParticipants.find((item) => item.id === evidence.participantId);
  const collection = evidence.participantId === matched[0].providerId ? participant.offers : participant.needs;
  const source = collection.find((item) => item.quote.includes(evidence.quote) || evidence.quote.includes(item.quote));
  source.status = "confirmed";
});
assert.deepEqual(getMatchAcceptanceBlockers(matched[0], matchParticipants), [], "双方供给与需求依据都人工确认后才允许接受引荐");
const sameLineProvider = {
  id: "same-line-provider",
  attendanceStatus: "attended",
  transcript: "我们提供礼品设计，希望找推广合作方。",
  offers: [{ id: "same-line-offer", text: "礼品设计", quote: "我们提供礼品设计", line: 1, status: "confirmed" }],
  needs: [{ id: "same-line-provider-need", text: "推广合作", quote: "希望找推广合作方", line: 1, status: "confirmed" }],
};
const sameLineReceiver = {
  id: "same-line-receiver",
  attendanceStatus: "attended",
  transcript: "我们需要推广合作方。",
  offers: [],
  needs: [{ id: "same-line-receiver-need", text: "推广合作", quote: "需要推广合作方", line: 1, status: "confirmed" }],
};
const wrongRoleMatch = {
  id: "wrong-role-match",
  providerId: sameLineProvider.id,
  receiverId: sameLineReceiver.id,
  evidence: [
    { participantId: sameLineProvider.id, quote: "希望找推广合作方" },
    { participantId: sameLineReceiver.id, quote: "需要推广合作方" },
  ],
};
assert.ok(getMatchAcceptanceBlockers(wrongRoleMatch, [sameLineProvider, sameLineReceiver]).some((item) => item.includes("供给方依据")), "同一原文段落中的需求不能冒充供给依据");
const falseChannelMatch = suggestMatches(result.participant, [demoEvent.participants[3]]);
assert.equal(falseChannelMatch.length, 0, "招聘渠道与采购渠道不得只因‘渠道’二字产生错误匹配");
const absentParticipant = structuredClone(result.participant);
absentParticipant.attendanceStatus = "absent";
assert.equal(suggestMatches(absentParticipant, [demoEvent.participants[4]]).length, 0, "未到场人员不得生成供需匹配");
const outdatedEvidenceParticipant = structuredClone(result.participant);
outdatedEvidenceParticipant.offers = [{
  id: "outdated-offer",
  text: "可提供企业礼品和渠道资源",
  quote: "原始材料已更新，旧依据未能重新定位",
  line: 0,
  status: "verify",
  origin: "manual",
  sourceOutdated: true,
}];
outdatedEvidenceParticipant.needs = [];
assert.equal(suggestMatches(outdatedEvidenceParticipant, [demoEvent.participants[4]]).length, 0, "依据失效或没有段落号的供需内容不得参与匹配");

const employeeGiftProvider = structuredClone(result.participant);
employeeGiftProvider.offers = [{ id: "gift-offer", text: "提供员工礼品和活动伴手礼", quote: "提供员工礼品和活动伴手礼。", line: 1, status: "verify", origin: "ai" }];
employeeGiftProvider.needs = [];
const talentReceiver = structuredClone(result.participant);
talentReceiver.id = "talent-receiver";
talentReceiver.offers = [];
talentReceiver.needs = [{ id: "talent-need", text: "需要招聘两名主播和运营人员", quote: "需要招聘两名主播和运营人员。", line: 1, status: "verify", origin: "ai" }];
assert.equal(suggestMatches(employeeGiftProvider, [talentReceiver]).length, 0, "员工礼品不得因‘员工’二字误配为人才招聘供给");

const shortResult = analyzeTranscript({
  name: "小明",
  company: "天企通公司（虚构）",
  title: "经理",
  city: "",
  transcript: "我是做食品加工的 希望找到能帮我推广的合作伙伴",
  serviceCatalog: state.settings.serviceCatalog,
});
const industryField = shortResult.participant.fields.find((item) => item.key === "industry");
const customerField = shortResult.participant.fields.find((item) => item.key === "customer");
assert.equal(industryField.value, "食品加工", "不得把明确的食品加工改写为宽泛行业名称");
assert.equal(industryField.status, "verify", "AI提取的行业必须保持待核实");
assert.ok(customerField.value.includes("推广") && customerField.value.includes("合作伙伴"), "应识别推广合作伙伴这一合作对象");
assert.ok(shortResult.participant.offers.length === 1, "应识别‘我是做食品加工的’为供给线索");
assert.ok(shortResult.participant.needs.length === 1, "应识别推广合作伙伴需求");
assert.ok(shortResult.participant.questions.some((item) => /资质|保质期|起订量/.test(item)), "食品类追问必须包含行业相关问题");

const personalizedQuestionSets = ["艾山·托合提", "陈露", "米拉·阿不都热依木"].map((name, index) => buildContextQuestions({
  name,
  company: `差异化测试企业${index + 1}（虚构）`,
  industry: ["食品加工", "短视频与直播运营", "文创与礼品设计"][index],
  offers: [{ text: ["坚果礼盒加工", "直播代运营", "企业礼品设计"][index] }],
  needs: [{ text: ["企业福利采购", "稳定食品品牌", "会务采购客户"][index] }],
  gaps: ["合作预算或收费方式未提及"],
}));
assert.equal(new Set(personalizedQuestionSets.map((items) => items.join("|"))).size, 3, "不同参会者不得得到整套相同追问");

const mixedContextResult = analyzeTranscript({
  name: "验收甲",
  company: "自动化测试企业（虚构）",
  title: "负责人",
  city: "乌鲁木齐",
  transcript: "我们提供企业礼品设计和小批量包装服务。希望寻找食品企业采购客户，也需要商标注册咨询。当前团队5人。",
  serviceCatalog: state.settings.serviceCatalog,
});
assert.equal(mixedContextResult.participant.industry, "文创与礼品设计", "主营行业必须优先依据供给句，不能被需求侧行业带偏");
assert.ok(mixedContextResult.participant.fields.find((item) => item.key === "customer").value.includes("食品企业采购客户"), "目标客户必须优先从明确需求句提取");

const videoSupplyChainResult = analyzeTranscript({
  name: "张先生",
  company: "视频服务企业（虚构）",
  title: "经理",
  city: "乌鲁木齐",
  transcript: "我是张先生，我是干视频供应链的。",
  serviceCatalog: state.settings.serviceCatalog,
});
assert.equal(videoSupplyChainResult.participant.industry, "电商与新媒体服务", "‘视频供应链’不得仅因供应链三字误判为食品行业");
assert.equal(videoSupplyChainResult.participant.offers.length, 1, "应识别‘我是干……’为供给线索");
assert.equal(videoSupplyChainResult.participant.offers[0].status, "verify", "新识别的供给仍必须保持待核实");

const needFirstResult = analyzeTranscript({
  name: "需求先行样例",
  company: "包装服务企业（虚构）",
  title: "负责人",
  city: "乌鲁木齐",
  transcript: "希望寻找食品企业客户。我们提供礼品包装设计服务。",
  serviceCatalog: state.settings.serviceCatalog,
});
const needFirstIndustry = needFirstResult.participant.fields.find((item) => item.key === "industry");
assert.equal(needFirstIndustry.value, "文创与礼品设计", "需求先说时也应以供给句判断主营行业");
assert.ok(needFirstIndustry.quote.includes("礼品包装设计"), "行业字段的原文依据必须来自支撑行业判断的供给句");

const supplierSampleRequestResult = analyzeTranscript({
  name: "渠道测试",
  company: "渠道测试企业（虚构）",
  title: "负责人",
  city: "乌鲁木齐",
  transcript: "我们主要帮本地品牌对接便利店和企业采购。希望寻找新疆食品，最好能先提供样品和渠道价。",
  serviceCatalog: state.settings.serviceCatalog,
});
assert.equal(supplierSampleRequestResult.participant.industry, "商贸渠道与零售", "渠道服务不得被需求句中的食品或样品要求带偏行业");
assert.equal(supplierSampleRequestResult.participant.offers.length, 1, "供应商需要提供样品不能被反向识别为渠道方自己的供给");
assert.ok(supplierSampleRequestResult.participant.offers[0].quote.includes("对接便利店"), "渠道方供给必须引用自己的服务原话");

const eventServiceResult = analyzeTranscript({
  name: "会务测试",
  company: "北庭会务测试有限公司（虚构）",
  title: "负责人",
  city: "乌鲁木齐",
  transcript: [
    "我们主要提供企业沙龙策划和现场执行服务。",
    "希望找到食品企业采购客户和短视频推广伙伴，也想咨询商标注册。",
    "目前团队6人，常规活动提前15天排期，具体预算需要再沟通。",
    "所有对外信息发布前需要本人确认。",
  ].join("\n"),
  serviceCatalog: state.settings.serviceCatalog,
});
assert.equal(eventServiceResult.participant.industry, "会务与活动执行", "企业沙龙策划与现场执行应归入会务行业");
assert.equal(eventServiceResult.participant.needs.length, 1, "预算待沟通和发布前确认不得被误识别成合作需求");
assert.ok(eventServiceResult.participant.needs[0].text.includes("食品企业采购客户"), "应保留真正的客户与推广合作需求");
assert.ok(eventServiceResult.participant.questions.some((item) => /人数范围|场地|物料|应急责任/.test(item)), "会务类追问应覆盖活动交付边界");

const pricingNoteResult = analyzeTranscript({
  name: "报价说明测试",
  company: "包装设计测试企业（虚构）",
  title: "主理人",
  city: "乌鲁木齐",
  transcript: "我们提供企业礼品设计和小批量包装服务。希望寻找食品企业采购客户。常规打样大约7天，价格需要根据材料再报价。",
  serviceCatalog: state.settings.serviceCatalog,
});
assert.equal(pricingNoteResult.participant.needs.length, 1, "报价方式说明不得被误识别成一条合作需求");
assert.ok(pricingNoteResult.participant.needs[0].text.includes("采购客户"), "修正报价误报时必须保留真实客户需求");

const initialReview = calculateReviewMetrics([shortResult.participant]);
assert.equal(initialReview.total, 6, "核实进度必须覆盖基础字段、供给与需求");
assert.equal(initialReview.progress, 0, "全部AI提取结果均待核实时，人工核实进度必须为0");
shortResult.participant.fields[0].status = "confirmed";
const partialReview = calculateReviewMetrics([shortResult.participant]);
assert.equal(partialReview.reviewed, 1, "人工确认后的项目必须计入已审核数量");
assert.equal(partialReview.pending, 5, "未处理项目必须继续保留在待核实数量中");

const historicalClone = cloneParticipantForEvent(demoEvent.participants[0], demoEvent);
assert.notEqual(historicalClone.id, demoEvent.participants[0].id, "历史名单加入新活动时必须创建新的活动内记录");
assert.ok(
  [...historicalClone.fields, ...historicalClone.offers, ...historicalClone.needs].every((item) => item.status === "verify" && item.origin === "history"),
  "历史资料带入新活动后必须全部重新待核实",
);
assert.equal(historicalClone.sourceIsDemo, true, "必须保留虚构演示来源标记");

const laterEvent = {
  id: "event-later",
  title: "后续活动（虚构）",
  date: "2026-11-25",
  createdAt: "2026-11-25T00:00:00.000Z",
  participants: [historicalClone],
};
const masterDirectory = buildMasterDirectory([demoEvent, laterEvent]);
assert.equal(masterDirectory.length, 5, "总名单必须按姓名和企业去重，而不是重复累计参会记录");
const repeatedPerson = masterDirectory.find((entry) => entry.key === `${demoEvent.participants[0].name.toLocaleLowerCase("zh-CN")}|${demoEvent.participants[0].company.toLocaleLowerCase("zh-CN")}`);
assert.equal(repeatedPerson.eventCount, 2, "总名单应保留同一人的跨活动参会次数");
assert.equal(repeatedPerson.canonical.participant.id, demoEvent.participants[0].id, "总名单应优先使用直接录入档案，避免历史克隆套娃");
assert.equal(repeatedPerson.latest.participant.id, historicalClone.id, "总名单应单独记录最近一次参会档案");

assert.equal(toSourceLines("第一段。第二句！\n第三段").length, 3, "转写文本应拆分并编号");
assert.equal(csvEscape('包含,逗号和"引号"'), '"包含,逗号和""引号"""', "CSV字段必须正确转义");

const validatedBackup = validateBackupState({
  format: "bossbang-activity-ops-backup",
  schemaVersion: 1,
  state,
});
assert.notEqual(validatedBackup, state, "导入校验必须返回副本，避免外部对象继续修改运行中数据");
assert.equal(validatedBackup.events.length, state.events.length, "有效备份必须保留全部活动");
const unsafeAttendanceBackup = structuredClone(state);
unsafeAttendanceBackup.events[0].participants[0].attendanceStatus = "arrived-maybe";
assert.throws(() => validateBackupState(unsafeAttendanceBackup), /到场状态/, "备份不得导入未知到场状态");
const unsafePhotoBackup = structuredClone(state);
unsafePhotoBackup.events[0].participants[0].photo = "https://example.com/tracking-photo.jpg";
assert.throws(() => validateBackupState(unsafePhotoBackup), /照片数据/, "个人照片只能接受本地安全图片数据，不得加载外部跟踪地址");
const brokenBackup = structuredClone(state);
delete brokenBackup.events[0].contentDrafts;
assert.throws(() => validateBackupState(brokenBackup), /contentDrafts/, "损坏的活动子集合必须被拒绝");
const unsafeStatusBackup = structuredClone(state);
unsafeStatusBackup.events[0].participants[0].offers[0].status = "auto-trusted";
assert.throws(() => validateBackupState(unsafeStatusBackup), /核实条目/, "未知核实状态必须被拒绝，不能绕过人工确认口径");
const unboundConfirmedBackup = structuredClone(state);
unboundConfirmedBackup.events[0].participants[0].offers[0].status = "confirmed";
unboundConfirmedBackup.events[0].participants[0].offers[0].line = 0;
unboundConfirmedBackup.events[0].participants[0].offers[0].sourceOutdated = true;
unboundConfirmedBackup.events[0].participants[0].offers[0].quote = "原始材料已更新，旧依据未能重新定位";
assert.throws(() => validateBackupState(unboundConfirmedBackup), /没有有效原文依据|不存在的原文段落/, "没有重新绑定原文的供需条目不得作为已确认内容导入");
const unsafeIdBackup = structuredClone(state);
unsafeIdBackup.events[0].participants[0].id = '\"><img src=x onerror=alert(1)>';
assert.throws(() => validateBackupState(unsafeIdBackup), /资料不完整/, "可能破坏HTML属性的ID必须被拒绝");
const brokenReferenceBackup = structuredClone(state);
brokenReferenceBackup.events[0].matches[0].providerId = "missing-person";
assert.throws(() => validateBackupState(brokenReferenceBackup), /不存在的参会者/, "跨表引用断裂的备份必须被拒绝");
const duplicateRecordIdBackup = structuredClone(state);
duplicateRecordIdBackup.events[0].matches.push(structuredClone(duplicateRecordIdBackup.events[0].matches[0]));
assert.throws(() => validateBackupState(duplicateRecordIdBackup), /ID重复/, "匹配、任务等业务记录不得使用重复ID");
const brokenEvidenceBackup = structuredClone(state);
brokenEvidenceBackup.events[0].matches[0].evidence[0].participantId = "missing-person";
assert.throws(() => validateBackupState(brokenEvidenceBackup), /原文证据/, "匹配证据必须引用当前活动中的参会者");
const staleQuoteBackup = structuredClone(state);
staleQuoteBackup.events[0].matches[0].evidence[0].quote = "这句话不在任何原始访谈段落中";
assert.throws(() => validateBackupState(staleQuoteBackup), /原文证据已经失效/, "非过期匹配的证据必须能回溯到当前原文");
const unconfirmedAcceptedMatchBackup = structuredClone(state);
const acceptedMatch = unconfirmedAcceptedMatchBackup.events[0].matches.find((item) => item.status === "accepted");
const acceptedProvider = unconfirmedAcceptedMatchBackup.events[0].participants.find((item) => item.id === acceptedMatch.providerId);
const acceptedProviderQuote = acceptedMatch.evidence.find((evidence) => evidence.participantId === acceptedProvider.id).quote;
const acceptedProviderLine = toSourceLines(acceptedProvider.transcript).find((line) => line.text.includes(acceptedProviderQuote)).number;
acceptedProvider.offers.filter((item) => item.line === acceptedProviderLine).forEach((item) => { item.status = "verify"; });
assert.throws(() => validateBackupState(unconfirmedAcceptedMatchBackup), /已接受匹配依据未完成确认/, "备份不得绕过双方依据确认门槛直接保留已接受引荐");
const staleOpportunityEvidenceBackup = structuredClone(state);
staleOpportunityEvidenceBackup.events[0].opportunities[0].evidence = "这句话不在关联人员原始材料中";
assert.throws(() => validateBackupState(staleOpportunityEvidenceBackup), /服务机会原文证据已经失效/, "服务机会必须能回溯到关联人员当前原文");
const brokenTaskSourceBackup = structuredClone(state);
brokenTaskSourceBackup.events[0].tasks[0].sourceMatchId = "missing-match";
assert.throws(() => validateBackupState(brokenTaskSourceBackup), /不存在的匹配候选/, "关联任务不得引用不存在的匹配候选");
const brokenSourceLineBackup = structuredClone(state);
brokenSourceLineBackup.events[0].contentDrafts[0].sourceLines = [999];
assert.throws(() => validateBackupState(brokenSourceLineBackup), /不存在的原文段落/, "内容草稿不得引用越界原文段落");
const bypassedApprovalBackup = structuredClone(state);
bypassedApprovalBackup.events[0].matches.filter((item) => item.status === "accepted").forEach((item) => { item.status = "pending"; });
bypassedApprovalBackup.events[0].contentDrafts[0].status = "approved";
const bypassedDraft = bypassedApprovalBackup.events[0].contentDrafts[0];
const bypassedParticipant = bypassedApprovalBackup.events[0].participants.find((item) => item.id === bypassedDraft.participantId);
[...bypassedParticipant.offers, ...bypassedParticipant.needs]
  .filter((item) => bypassedDraft.sourceLines.includes(item.line))
  .forEach((item) => { item.status = "verify"; });
assert.throws(() => validateBackupState(bypassedApprovalBackup), /引用事实未确认/, "备份导入不得绕过内容审核前的事实确认门槛");
const duplicateServiceBackup = structuredClone(state);
duplicateServiceBackup.settings.serviceCatalog.push(structuredClone(duplicateServiceBackup.settings.serviceCatalog[0]));
assert.throws(() => validateBackupState(duplicateServiceBackup), /ID重复/, "服务目录项目不得使用重复ID");

const removableEvent = structuredClone(demoEvent);
const removableParticipantId = removableEvent.participants[0].id;
const removal = removeParticipantFromEvent(removableEvent, removableParticipantId);
assert.equal(removal.participantRemoved, 1, "删除参会者必须只删除目标档案");
assert.ok(removableEvent.matches.every((item) => ![item.providerId, item.receiverId].includes(removableParticipantId)), "必须清理目标参会者的匹配候选");
assert.ok(removableEvent.opportunities.every((item) => item.participantId !== removableParticipantId), "必须清理目标参会者的服务机会");
assert.ok(removableEvent.tasks.every((item) => item.participantId !== removableParticipantId), "必须清理目标参会者的任务");
assert.ok(removableEvent.contentDrafts.every((item) => item.participantId !== removableParticipantId), "必须清理目标参会者的内容草稿");

const receiverCascadeEvent = structuredClone(demoEvent);
const receiverCascadeMatch = receiverCascadeEvent.matches[0];
receiverCascadeEvent.tasks.push({
  id: "task-receiver-cascade",
  title: "由匹配候选产生的引荐任务",
  participantId: receiverCascadeMatch.providerId,
  assignee: "活动运营",
  due: "2026-10-01",
  status: "todo",
  kind: "资源引荐",
  sourceMatchId: receiverCascadeMatch.id,
});
removeParticipantFromEvent(receiverCascadeEvent, receiverCascadeMatch.receiverId);
assert.ok(!receiverCascadeEvent.tasks.some((item) => item.id === "task-receiver-cascade"), "删除需求方时也必须清理以供给方为负责人载体的关联引荐任务");

const linkedTasks = [];
const createLinkedTask = () => ({ id: "task-linked", sourceMatchId: "match-linked", status: "todo" });
assert.equal(reconcileLinkedTask(linkedTasks, { sourceKey: "sourceMatchId", sourceId: "match-linked", enabled: true, createTask: createLinkedTask }), "created", "接受匹配必须创建关联任务");
assert.equal(reconcileLinkedTask(linkedTasks, { sourceKey: "sourceMatchId", sourceId: "match-linked", enabled: false, createTask: createLinkedTask }), "invalidated", "撤回匹配必须停用未完成任务");
assert.equal(linkedTasks[0].status, "invalid", "被撤回来源的任务不得继续出现在待办中");
assert.equal(reconcileLinkedTask(linkedTasks, { sourceKey: "sourceMatchId", sourceId: "match-linked", enabled: true, createTask: createLinkedTask }), "reactivated", "重新接受匹配必须恢复原任务而不是重复创建");
linkedTasks[0].status = "done";
assert.equal(reconcileLinkedTask(linkedTasks, { sourceKey: "sourceMatchId", sourceId: "match-linked", enabled: false, createTask: createLinkedTask }), "unchanged", "已完成任务必须作为历史记录保留");

const detachedReferenceEvent = {
  matches: [],
  opportunities: [],
  tasks: [{ id: "task-orphan", status: "doing", sourceMatchId: "removed-match", title: "旧引荐任务" }],
};
assert.equal(detachMissingTaskReferences(detachedReferenceEvent), 1, "历史版本留下的孤立任务引用必须被迁移修复");
assert.equal(detachedReferenceEvent.tasks[0].status, "invalid", "孤立的进行中任务必须失效，不能继续显示为推进中");
assert.equal(detachedReferenceEvent.tasks[0].sourceMatchId, undefined, "修复后必须解除不存在的来源ID");
assert.ok(detachedReferenceEvent.tasks[0].invalidReason, "修复孤立任务时必须保留可解释的失效原因");

const contentReviewDrafts = [
  { id: "draft-a", participantId: "person-a", status: "approved", reviewedAt: "2026-09-29T00:00:00.000Z" },
  { id: "draft-b", participantId: "person-b", status: "approved", reviewedAt: "2026-09-29T00:00:00.000Z" },
];
assert.equal(invalidateApprovedDrafts(contentReviewDrafts, "person-a"), 1, "修改来源资料必须退回该参会者的已审核草稿");
assert.equal(contentReviewDrafts[0].status, "revision", "过期内容不得继续保持已审核状态");
assert.equal(contentReviewDrafts[1].status, "approved", "不得影响其他参会者的草稿");

const catalogRevision = buildServiceCatalog(["短视频运营", "商标服务", "短视频运营"], [
  { id: "old-finance", name: "代理记账", keywords: ["财税", "记账"] },
  { id: "existing-ip", name: "商标服务", keywords: ["商标", "知识产权"] },
]);
assert.equal(catalogRevision.length, 2, "服务目录必须去除重复空项");
assert.notEqual(catalogRevision[0].id, "old-finance", "改名后的服务不得按行号继承旧服务关键词");
assert.deepEqual(catalogRevision[1].keywords, ["商标", "知识产权"], "同名服务应保留人工维护的关键词");

const taskOrderSource = [
  { id: "later", status: "todo", due: "2026-10-08" },
  { id: "overdue", status: "todo", due: "2026-09-28" },
  { id: "soon", status: "doing", due: "2026-10-01" },
];
const orderedTasks = sortTasksByUrgency(taskOrderSource, "2026-09-29");
assert.deepEqual(orderedTasks.map((task) => task.id), ["overdue", "soon", "later"], "任务必须按逾期和截止日排序");
assert.equal(taskOrderSource[0].id, "later", "排序不得原地改写活动任务数组");

const staleEvent = structuredClone(demoEvent);
const participantWithMatch = staleEvent.matches[0].providerId;
const staleMatchIds = markParticipantMatchesStale(staleEvent, participantWithMatch);
assert.ok(staleMatchIds.length >= 1, "供需资料变化必须标记相关匹配过期");
assert.ok(staleEvent.matches.filter((match) => staleMatchIds.includes(match.id)).every((match) => match.status === "pending" && match.stale), "过期匹配必须退回待判断");
const rebuiltCount = rebuildPendingMatches(staleEvent);
assert.ok(rebuiltCount >= 1, "重新分析必须生成有双方证据的未决候选");
assert.ok(staleEvent.matches.filter((match) => match.status === "pending").every((match) => match.stale === false), "重算后的候选不得继续标为过期");
assert.doesNotThrow(() => validateBackupState({ version: 1, activeEventId: staleEvent.id, events: [staleEvent], settings: state.settings }), "匹配重算后不得留下引用已删除候选的损坏任务");

const approvalDraft = structuredClone(shortResult.contentDraft);
const approvalParticipant = structuredClone(shortResult.participant);
assert.ok(getContentApprovalBlockers(approvalDraft, approvalParticipant).length >= 1, "引用事实待核实时不得审核内容");
[...approvalParticipant.fields, ...approvalParticipant.offers, ...approvalParticipant.needs].forEach((item) => {
  if (approvalDraft.sourceLines.includes(item.line)) item.status = "confirmed";
});
assert.equal(getContentApprovalBlockers(approvalDraft, approvalParticipant).length, 0, "全部引用事实确认后才可审核内容");
approvalParticipant.attendanceStatus = "absent";
assert.ok(getContentApprovalBlockers(approvalDraft, approvalParticipant).some((item) => item.includes("未标记为已到场")), "未到场人员的内容不得审核通过");

const rosterHeaders = ["企业名称", "姓名", "联系电话", "微信", "参会状态", "备注"];
const rosterMapping = detectRosterMapping(rosterHeaders);
assert.equal(rosterMapping.name, 1, "批量导入必须自动识别姓名列");
assert.equal(rosterMapping.company, 0, "批量导入必须自动识别企业列");
assert.equal(rosterMapping.phone, 2, "批量导入必须识别联系电话别名");
assert.equal(attendanceFromValue("已签到"), "attended", "已签到必须映射为已到场");
assert.equal(attendanceFromValue("未到场"), "absent", "未到场必须保持缺席状态");
assert.equal(attendanceFromValue("待确认"), "registered", "未知状态必须安全回落为待确认");

const historicalEvent = {
  id: "event-history-import",
  title: "历史活动",
  participants: [{
    ...structuredClone(demoEvent.participants[0]),
    id: "history-li-lei",
    name: "李雷",
    company: "新疆远山贸易有限公司",
    phone: "139-0000-1000",
    wechat: "lilei_xj",
  }],
};
const olderHistoricalEvent = {
  id: "event-older-history-import",
  title: "更早活动",
  date: "2025-01-01",
  participants: [{
    ...structuredClone(historicalEvent.participants[0]),
    id: "older-history-li-lei",
    phone: "139-0000-0001",
  }],
};
const knownRosterPeople = buildRosterKnownPeople([demoEvent, historicalEvent, olderHistoricalEvent], demoEvent.id);
assert.equal(knownRosterPeople.filter((person) => person.nameKey === "李雷").length, 1, "同一人参加多场历史活动时不得制造多个强匹配候选");
const currentPerson = demoEvent.participants[0];
const rosterMatrix = [
  rosterHeaders,
  ["新芽科技", "赵敏", "13800002000", "zhaomin", "已报名", "新客"],
  [currentPerson.company, currentPerson.name, "", "", "已到场", "本场重复"],
  ["企业名称有变", "李雷", "13900001000", "", "已报名", "手机号命中历史档案"],
  ["另一家公司", "李雷", "", "", "待确认", "只有姓名相同"],
  ["", "缺企业的人", "", "", "已报名", "异常"],
  ["新芽科技", "赵敏", "", "", "已报名", "文件内重复"],
  ["另一家企业", "王强", "13800002000", "", "已报名", "手机号与首行重复"],
  ["微信重复企业", "周敏", "", "zhaomin", "已报名", "微信号与首行重复"],
];
const rosterAnalysis = analyzeRosterRows(rosterMatrix, rosterMapping, knownRosterPeople);
assert.equal(rosterAnalysis.rows[0].status, "ready", "未命中档案的完整人员必须可导入为新人");
assert.equal(rosterAnalysis.rows[1].status, "duplicate-current", "当前活动中的强重复必须默认跳过");
assert.equal(rosterAnalysis.rows[1].action, "skip", "本场已有人员不得自动再次创建");
assert.equal(rosterAnalysis.rows[2].status, "duplicate-history", "手机号一致必须识别为历史强重复");
assert.equal(rosterAnalysis.rows[2].action, "reuse", "历史强重复应默认复用档案而不是新建");
assert.equal(rosterAnalysis.rows[3].status, "possible-duplicate", "仅姓名相同不能直接自动合并");
assert.equal(rosterAnalysis.rows[3].action, "review", "弱重复必须留给人工选择");
assert.equal(rosterAnalysis.rows[4].status, "error", "缺少企业的行必须进入异常处理");
assert.equal(rosterAnalysis.rows[5].status, "error", "文件内部重复必须被拦截");
assert.ok(rosterAnalysis.rows[6].errors.some((item) => item.includes("手机号")), "同一文件内手机号重复必须明确拦截");
assert.ok(rosterAnalysis.rows[7].errors.some((item) => item.includes("微信号")), "同一文件内微信号重复必须明确拦截");
assert.deepEqual(parseCsvMatrix('姓名,企业,备注\n"阿丽娜","天山,商贸","含""引号"""'), [
  ["姓名", "企业", "备注"],
  ["阿丽娜", "天山,商贸", '含"引号"'],
], "CSV解析必须保留逗号与转义引号");

console.log("✓ 演示数据边界");
console.log("✓ 近期虚构批次、北京时间跨年、仅升级内置示例且保留手动活动");
console.log("✓ 原文证据与人工确认默认值");
console.log("✓ 本地文本分析与信息缺口");
console.log("✓ 服务机会与匹配候选安全边界");
console.log("✓ 短文本提取与个性化追问");
console.log("✓ 人工核实进度按实时状态计算");
console.log("✓ 历史名单复用仍保持待核实");
console.log("✓ 总名单跨活动去重与参会历史");
console.log("✓ CSV导出转义");
console.log("✓ JSON备份结构与损坏数据校验");
console.log("✓ 单人档案删除与关联数据级联清理");
console.log("✓ 匹配与服务状态反悔时关联任务同步");
console.log("✓ 来源资料变化时已审核内容自动失效");
console.log("✓ 服务目录改名不会串用旧关键词");
console.log("✓ 待办按逾期与截止日期排序");
console.log("✓ 供需变化会使匹配失效并支持安全重算");
console.log("✓ 内容审核受引用事实确认状态约束");
console.log("✓ 报名、到场与缺席不会混入正式成果");
console.log("✓ Excel/CSV表头识别、重复人员判断与异常行处理");
console.log("全部核心逻辑测试通过。\n");
