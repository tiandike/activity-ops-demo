const categoryRules = [
  { label: "会务与活动执行", pattern: /会务服务|企业沙龙|活动策划|会场执行|现场执行/ },
  { label: "仓储与物流服务", pattern: /仓储|仓库|物流|配送|快递|冷链运输|冷链配送/ },
  { label: "餐饮与团餐", pattern: /餐饮|团餐|餐厅|饭店|餐馆/ },
  { label: "服装与刺绣加工", pattern: /服装|服饰|礼服|刺绣|婚纱/ },
  { label: "农牧产品与食品", pattern: /食品|农产品|牛羊肉|乳制品|坚果|冷链/ },
  { label: "电商与新媒体服务", pattern: /电商|抖音|直播|短视频|视频|账号|代运营/ },
  { label: "文创与礼品设计", pattern: /文创|礼品|礼盒|伴手礼|图案|包装/ },
  { label: "招聘与人力资源", pattern: /招聘|人才|岗位|员工|人力资源|培训/ },
  { label: "商贸渠道与零售", pattern: /商超|便利店|团购|采购|渠道|门店/ },
  { label: "企业服务", pattern: /财税|记账|法律|工商|资质|商标|咨询/ },
];

const vagueRules = [
  { pattern: /大量|很多|不少|一批/, label: "数量使用模糊表达，需要补充可核实范围" },
  { pattern: /行业领先|第一|头部|顶级/, label: "包含领先性表述，需要提供依据" },
  { pattern: /资源丰富|实力强|效果好/, label: "能力描述较宽泛，需要补充案例或数据" },
  { pattern: /价格再谈|具体再说|看情况/, label: "合作条件尚未明确" },
];

const tagRules = [
  { tag: "食品", pattern: /食品|农产品|牛羊肉|乳制品|坚果|餐饮/ },
  { tag: "文创", pattern: /文创|礼品|礼盒|伴手礼|设计|包装/ },
  { tag: "渠道", pattern: /渠道|商超|便利店|团购|采购|门店/ },
  { tag: "电商", pattern: /电商|直播|抖音|短视频|运营|主播/ },
  { tag: "人才", pattern: /招聘|人才|岗位|员工(?!礼品|福利)|主播|运营人员/ },
  { tag: "法律", pattern: /法律|合同|协议|条款|版权/ },
  { tag: "品牌", pattern: /品牌|商标|知识产权/ },
  { tag: "财税", pattern: /财税|记账|报税|发票|税务/ },
];

export function createId(prefix = "id") {
  if (globalThis.crypto?.randomUUID) return `${prefix}-${globalThis.crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function normalizeText(value) {
  return String(value ?? "")
    .replace(/\r/g, "")
    .replace(/[\t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function toSourceLines(transcript) {
  const normalized = normalizeText(transcript);
  if (!normalized) return [];
  const rawLines = normalized.split("\n").map((line) => line.trim()).filter(Boolean);
  const lines = [];
  rawLines.forEach((raw) => {
    const parts = raw.split(/(?<=[。！？!?；;])/).map((part) => part.trim()).filter(Boolean);
    (parts.length ? parts : [raw]).forEach((text) => lines.push({ number: lines.length + 1, text }));
  });
  return lines;
}

function firstMatch(lines, pattern) {
  return lines.find((line) => pattern.test(line.text));
}

function matches(lines, pattern) {
  return lines.filter((line) => pattern.test(line.text));
}

function concise(text, limit = 78) {
  if (text.length <= limit) return text.replace(/[。！？!?]$/, "");
  return `${text.slice(0, limit - 1).replace(/[，、；;]$/, "")}…`;
}

function inferIndustry(transcript) {
  if (/食品加工/.test(transcript)) return "食品加工";
  if (/农产品加工/.test(transcript)) return "农产品加工";
  if (/短视频.*(代运营|运营)|直播.*(代运营|运营)/.test(transcript)) return "短视频与直播运营";
  return categoryRules.find((rule) => rule.pattern.test(transcript))?.label || "待人工归类";
}

function isActionableNeedLine(line) {
  const text = line.text;
  const administrativeOnly = [
    /(?:预算|价格|报价|收费|细节|情况|合作方式)?需要(?:再|进一步)(?:沟通|确认|核实|商量)/,
    /(?:价格|报价|费用|预算).{0,12}需要(?:根据|按照|结合|看).{0,18}(?:报价|核算|确认|再定)/,
    /(?:信息|内容|材料|方案|结果|数据|合作关系).*需要(?:本人|逐个|内部|工作人员)?(?:再)?(?:确认|核实|审核)/,
    /(?:发布|转发|公开|对外).*前需要(?:本人|内部|工作人员)?(?:再)?(?:确认|审核)/,
  ];
  if (administrativeOnly.some((pattern) => pattern.test(text))) return false;
  return true;
}

function extractTags(text) {
  return tagRules.filter((rule) => rule.pattern.test(text)).map((rule) => rule.tag);
}

function statementText(line, kind) {
  let text = line.text;
  const needStart = text.search(/希望|需要|想找|寻找|缺少|还缺|对接/);
  if (kind === "offer" && needStart > 0) text = text.slice(0, needStart);
  if (kind === "need" && needStart > 0) text = text.slice(needStart);
  return concise(text.trim());
}

function buildStatement(prefix, line, kind = "stated") {
  return {
    id: createId(prefix),
    text: statementText(line, kind),
    quote: line.text,
    line: line.number,
    status: "verify",
    origin: "ai",
    kind,
  };
}

function stableIndex(value, length) {
  let hash = 0;
  for (const character of String(value || "")) hash = ((hash << 5) - hash + character.codePointAt(0)) | 0;
  return Math.abs(hash) % length;
}

function chooseVariant(seed, variants) {
  return variants[stableIndex(seed, variants.length)];
}

export function buildContextQuestions({ name, company, offers = [], needs = [], gaps = [], industry = "" }) {
  const questions = [];
  const offer = offers[0]?.text;
  const need = needs[0]?.text;
  const identitySeed = `${name || "参会者"}|${company || "企业"}|${industry}`;

  if (offer) {
    const shortOffer = concise(offer, 28);
    questions.push(chooseVariant(`${identitySeed}|offer`, [
      `你提到“${shortOffer}”，其中目前最稳定、最适合本次活动对接的具体产品是什么？请补充交付范围和最低合作条件。`,
      `围绕“${shortOffer}”，过去三个月实际交付最多的是哪一项？通常由谁采购、从确认到交付需要多久？`,
      `如果现场只能重点推荐“${shortOffer}”中的一项，你会选什么？请给出可核实的起订量、报价方式和交期。`,
      `“${shortOffer}”目前有哪些不接、不能接或需要外协的边界？最适合转介绍给你的客户是什么样的？`,
    ]));
  } else {
    questions.push(chooseVariant(`${identitySeed}|empty-offer`, [
      "这次活动中，你能稳定交付的核心产品或服务具体是什么？",
      "如果今天只能介绍一项已经能稳定交付的业务，你会介绍什么？",
      "请用“客户是谁、解决什么问题、如何收费”三点说明你目前最成熟的业务。",
    ]));
  }

  if (need) {
    const shortNeed = concise(need, 30);
    questions.push(chooseVariant(`${identitySeed}|need`, [
      `关于“${shortNeed}”，你希望对方具体提供什么？什么条件满足后你会进入下一步沟通？`,
      `“${shortNeed}”目前卡在哪一步？理想合作方必须具备哪三项条件，最晚何时需要落实？`,
      `针对“${shortNeed}”，你已经尝试过哪些渠道？这次最希望被引荐给哪类具体负责人？`,
      `如果找到符合“${shortNeed}”的对象，你准备先从哪项小合作验证？预算、时间和决策人分别是谁？`,
    ]));
  } else {
    questions.push(chooseVariant(`${identitySeed}|empty-need`, [
      "这次活动最希望对接哪类客户、渠道或合作伙伴？为什么是这类对象？",
      "未来30天最值得通过本次活动解决的一项业务问题是什么？",
      "你希望工作人员优先把你介绍给哪一种人？对方应具备哪些明确条件？",
    ]));
  }

  let industryVariants = [];
  if (/餐饮|团餐/.test(industry)) {
    industryVariants = ["目前稳定承接哪些用餐场景？食品安全资质、菜单、单次接待量和最低预算分别是什么？", "现有餐饮业务中复购最高的是哪类客户？配送半径、结算周期和食品安全责任如何约定？"];
  } else if (/仓储|物流/.test(industry)) {
    industryVariants = ["目前可核实的仓储面积、覆盖区域、温控能力、日均处理量和收费方式分别是什么？", "哪些品类或区域是你们当前的优势线路？异常赔付、时效承诺和结算周期如何约定？"];
  } else if (/服装|刺绣/.test(industry)) {
    industryVariants = ["目前主推哪些产品？可核实的设备、月产能、起订量、打样费和交期分别是什么？", "最能代表你们能力的三类订单是什么？面料、版型、刺绣和交付分别由谁负责？"];
  } else if (/食品|农产品/.test(industry)) {
    industryVariants = ["目前主推的3—5个产品是什么？对应资质、保质期、产能和最低起订量分别是多少？", "哪款产品最适合首次试单？请补充生产资质、样品政策、渠道价和退换货边界。"];
  } else if (/电商|直播|短视频/.test(industry)) {
    industryVariants = ["可公开核实的平台账号、服务案例、收费方式和平均交付周期分别是什么？", "你们最擅长解决的是获客、内容还是成交问题？请提供一个可公开核实的案例口径。"];
  } else if (/文创|礼品|设计/.test(industry)) {
    industryVariants = ["可以公开展示哪些案例？常见预算、起订量、打样费和交期分别是多少？", "企业礼品项目通常从什么需求开始？版权归属、修改轮次、打样和量产分别如何收费？"];
  } else if (/招聘|人力/.test(industry)) {
    industryVariants = ["当前最擅长招聘哪些岗位？平均到岗周期、收费节点和候选人授权方式是什么？", "哪类岗位的真实到岗案例最多？候选人来源、替补期和未到岗责任如何约定？"];
  } else if (/渠道|商贸|零售/.test(industry)) {
    industryVariants = ["目前能核实的渠道类型、覆盖区域、网点数量、入场条件和结算周期分别是什么？", "你能实际触达的是采购决策人、门店还是消费者？首次测试需要什么资料、样品和费用？"];
  } else if (/会务|活动执行/.test(industry)) {
    industryVariants = ["你们最稳定承接哪类活动？请补充人数范围、服务边界、提前排期天数和基础报价方式。", "一场企业活动从策划到复盘由你们负责哪些环节？场地、物料、摄影和应急责任分别如何约定？"];
  }
  if (industryVariants.length) questions.push(chooseVariant(`${identitySeed}|industry`, industryVariants));

  if (gaps.some((gap) => /数量|数据|规模/.test(gap))) {
    questions.push(chooseVariant(`${identitySeed}|scale`, ["你愿意补充哪一项最能说明现状的数量区间？由谁在会后确认？", "现阶段有哪些规模数据可以核实：团队、客户、产能还是营收区间？请选最可靠的一项。"]));
  }
  if (gaps.some((gap) => /预算|收费|条件/.test(gap))) {
    questions.push(chooseVariant(`${identitySeed}|price`, ["这次合作可接受的预算、收费方式和终止条件分别是什么？", "为了避免无效引荐，请说明试单预算、付款节点和不能接受的合作条件。"]));
  }
  questions.push(chooseVariant(`${identitySeed}|privacy`, [
    "哪些信息可以对外发布，哪些只用于工作人员内部跟进？",
    "姓名、企业、案例和联系方式中，哪些可以转发给潜在合作方？",
    "如果形成活动报道，哪些内容必须再次征得你本人确认？",
  ]));
  return [...new Set(questions)].slice(0, 5);
}

function buildOpportunities(participantId, lines, serviceCatalog) {
  const opportunities = [];
  serviceCatalog.forEach((service) => {
    const relevant = lines.find((line) => service.keywords.some((keyword) => line.text.includes(keyword)));
    if (!relevant) return;
    const explicit = /咨询|帮忙|需要.*服务|找.*律师|找.*会计|办理|注册/.test(relevant.text);
    opportunities.push({
      id: createId("op"),
      participantId,
      serviceId: service.id,
      level: explicit ? "explicit" : "inferred",
      title: explicit ? `明确提及：${service.name}` : `可能涉及：${service.name}`,
      rationale: explicit
        ? "原文包含明确的咨询、办理或求助表达，仍需人工确认购买意愿。"
        : "仅根据关键词推测，不得直接视为正式销售线索。",
      evidence: relevant.text,
      status: "needs-review",
    });
  });
  return opportunities.slice(0, 4);
}

export function analyzeTranscript({ name, company, title, city, transcript, serviceCatalog }) {
  const safeTranscript = normalizeText(transcript);
  const lines = toSourceLines(safeTranscript);
  const offerPattern = /我们(主营|提供|可以|能做|能够|主要帮|主要为)|主营|提供|可承接|擅长|手里有|目前可以|能提供|我是(做|从事|干)|我(做|从事|干)|做.{0,12}(加工|服务|设计|运营)/;
  const needPattern = /希望|需要|想找|寻找|缺少|还缺|困难|问题|对接|担心/;
  const offerLines = lines.filter((line) => {
    const offerIndex = line.text.search(offerPattern);
    if (offerIndex < 0) return false;
    const needIndex = line.text.search(needPattern);
    return needIndex < 0 || offerIndex < needIndex;
  });
  const needLines = matches(lines, needPattern).filter(isActionableNeedLine);
  const industry = inferIndustry(offerLines.map((line) => line.text).join(" ") || safeTranscript);
  const industryLine = offerLines.find((line) => categoryRules.some((rule) => rule.pattern.test(line.text)))
    || lines.find((line) => categoryRules.some((rule) => rule.pattern.test(line.text)));
  const offers = offerLines.slice(0, 4).map((line) => buildStatement("offer", line, "offer"));
  const needs = needLines.slice(0, 4).map((line) => buildStatement("need", line, "need"));

  const regionLine = firstMatch(lines, /乌鲁木齐|昌吉|新疆|喀什|伊犁|博乐|阿克苏|库尔勒|克拉玛依/);
  const customerPattern = /客户|企业|商超|门店|消费者|团购|采购|品牌|合作伙伴|推广伙伴|推广渠道|营销伙伴/;
  const customerLine = needLines.find((line) => customerPattern.test(line.text)) || firstMatch(lines, customerPattern);
  const scaleLine = firstMatch(lines, /\d+\s*(人|家|个|万|套|店|年|名)/);
  const customerValue = customerLine
    ? concise(customerLine.text.replace(/^.*?(?:希望|想找|寻找|对接|需要)/, "").replace(/^(?:找到|找|对接到)/, "") || customerLine.text, 42)
    : "未提及";
  const fields = [
    {
      key: "industry",
      label: "所属行业",
      value: industry,
      quote: industryLine?.text || "根据全文关键词推测",
      line: industryLine?.number || 0,
      status: "verify",
      origin: "ai",
    },
    {
      key: "city",
      label: "经营区域",
      value: city || (regionLine ? concise(regionLine.text, 24) : "未提及"),
      quote: regionLine?.text || "原文未提及",
      line: regionLine?.number || 0,
      status: city ? "confirmed" : "verify",
      origin: city ? "manual" : regionLine ? "ai" : "missing",
    },
    {
      key: "customer",
      label: "目标客户",
      value: customerValue,
      quote: customerLine?.text || "原文未提及",
      line: customerLine?.number || 0,
      status: "verify",
      origin: customerLine ? "ai" : "missing",
    },
    {
      key: "scale",
      label: "规模线索",
      value: scaleLine ? concise(scaleLine.text, 42) : "未提及",
      quote: scaleLine?.text || "原文未提及",
      line: scaleLine?.number || 0,
      status: "verify",
      origin: scaleLine ? "ai" : "missing",
    },
  ];

  const gaps = vagueRules
    .filter((rule) => rule.pattern.test(safeTranscript))
    .map((rule) => rule.label);
  if (!offerLines.length) gaps.push("没有识别到明确、稳定的供给描述");
  if (!needLines.length) gaps.push("没有识别到明确的合作需求");
  if (!scaleLine) gaps.push("没有提供可核实的业务规模数据");
  if (!/预算|价格|报价|收费|分成|提成/.test(safeTranscript)) gaps.push("合作预算或收费方式未提及");

  const participantId = createId("participant");
  const participant = {
    id: participantId,
    analysisVersion: 4,
    name: normalizeText(name),
    company: normalizeText(company),
    title: normalizeText(title) || "职务未提及",
    city: normalizeText(city) || "待确认",
    industry,
    avatarTone: ["amber", "cyan", "rose", "blue", "green"][Math.floor(Math.random() * 5)],
    completeness: Math.max(28, Math.min(92, 34 + fields.filter((item) => item.value !== "未提及").length * 9 + offers.length * 6 + needs.length * 6)),
    transcript: safeTranscript,
    fields,
    offers,
    needs,
    gaps: [...new Set(gaps)].slice(0, 5),
    questions: [],
  };
  participant.questions = buildContextQuestions(participant);

  const firstOffer = offers[0]?.text || "企业供给与服务";
  const firstNeed = needs[0]?.text || "尚待明确的合作需求";
  const contentDraft = {
    id: createId("content"),
    participantId,
    headline: `${normalizeText(name)}：从“${concise(firstOffer, 20)}”到“${concise(firstNeed, 20)}”`,
    summary: `这是一份基于现场文字生成的内容草稿。${normalizeText(name)}介绍了${firstOffer}，并提到${firstNeed}。所有数据和宣传性表达必须在发布前人工确认。`,
    shortVideo: `一位新疆企业经营者的供给与需求，哪些已经明确，哪些还需要继续追问？`,
    status: "draft",
    sourceLines: [...new Set([...offers, ...needs].map((item) => item.line))].filter(Boolean),
  };

  return {
    participant,
    opportunities: buildOpportunities(participantId, lines, serviceCatalog),
    contentDraft,
  };
}

export function participantIdentityKey(participant) {
  return [participant?.name, participant?.company]
    .map((value) => normalizeText(value).toLocaleLowerCase("zh-CN"))
    .join("|");
}

export function mergeParticipantReanalysis(existingParticipant, freshParticipant) {
  const existing = structuredClone(existingParticipant);
  const fresh = structuredClone(freshParticipant);
  const freshLines = toSourceLines(fresh.transcript || "");
  const findFreshLine = (quote) => freshLines.find((line) => (
    line.text === quote
    || (quote && line.text.includes(quote))
    || (line.text && quote?.includes(line.text))
  ));

  const oldFields = new Map((existing.fields || []).map((item) => [item.key, item]));
  const fields = (fresh.fields || []).map((item) => {
    const old = oldFields.get(item.key);
    if (!old) return item;
    if (old.origin === "manual" && old.status === "confirmed") return old;
    if (old.value === item.value && old.quote === item.quote && ["confirmed", "rejected"].includes(old.status)) {
      return { ...item, status: old.status, origin: old.origin || item.origin, reviewedAt: old.reviewedAt || "" };
    }
    return item;
  });

  const mergeStatements = (freshItems, oldItems) => {
    const usedIds = new Set();
    const refreshed = freshItems.map((item) => {
      const old = oldItems.find((entry) => !usedIds.has(entry.id) && entry.text === item.text && entry.quote === item.quote);
      if (!old) return item;
      usedIds.add(old.id);
      return ["confirmed", "rejected"].includes(old.status)
        ? { ...item, id: old.id, status: old.status, origin: old.origin || item.origin, reviewedAt: old.reviewedAt || "" }
        : { ...item, id: old.id };
    });
    const manualExtras = oldItems
      .filter((item) => item.origin === "manual" && !usedIds.has(item.id))
      .map((item) => {
        const line = findFreshLine(item.quote);
        if (line) return { ...item, line: line.number, quote: line.text, sourceOutdated: false };
        return {
          ...item,
          line: 0,
          quote: "原始材料已更新，旧依据未能重新定位",
          status: "verify",
          reviewedAt: "",
          sourceOutdated: true,
        };
      });
    return [...refreshed, ...manualExtras];
  };

  const offers = mergeStatements(fresh.offers || [], existing.offers || []);
  const needs = mergeStatements(fresh.needs || [], existing.needs || []);
  const hasOutdatedManualEvidence = [...offers, ...needs].some((item) => item.sourceOutdated);
  const gaps = [...new Set([
    ...(fresh.gaps || []),
    ...(hasOutdatedManualEvidence ? ["原始材料已更新，部分人工补充内容需要重新绑定原文依据"] : []),
  ])].slice(0, 6);

  const merged = {
    ...fresh,
    id: existing.id,
    name: existing.name,
    company: existing.company,
    title: existing.title,
    phone: existing.phone || "",
    wechat: existing.wechat || "",
    photo: existing.photo || "",
    attendanceStatus: existing.attendanceStatus || "attended",
    avatarTone: existing.avatarTone || fresh.avatarTone,
    sourceParticipantId: existing.sourceParticipantId,
    sourceEventId: existing.sourceEventId,
    sourceEventTitle: existing.sourceEventTitle,
    sourceIsDemo: existing.sourceIsDemo,
    fields,
    offers,
    needs,
    gaps,
    analysisVersion: 4,
  };
  merged.questions = buildContextQuestions(merged);
  return merged;
}

export function buildMasterDirectory(events = []) {
  const directory = new Map();

  events.forEach((event) => {
    (event.participants || []).forEach((participant) => {
      const key = participantIdentityKey(participant);
      if (!key || key === "|") return;
      if (!directory.has(key)) directory.set(key, { key, participations: [] });
      directory.get(key).participations.push({ event, participant });
    });
  });

  return [...directory.values()]
    .map((entry) => {
      entry.participations.sort((a, b) => {
        const aDate = String(a.event.date || a.event.createdAt || "");
        const bDate = String(b.event.date || b.event.createdAt || "");
        return bDate.localeCompare(aDate);
      });
      const latest = entry.participations[0];
      // 优先使用工作人员直接录入的最近档案，避免历史克隆继续套娃。
      const canonical = entry.participations.find(({ participant }) => !participant.sourceEventId) || latest;
      const reviewItems = [
        ...(canonical.participant.fields || []),
        ...(canonical.participant.offers || []),
        ...(canonical.participant.needs || []),
      ];
      return {
        ...entry,
        latest,
        canonical,
        eventCount: new Set(entry.participations.map(({ event }) => event.id)).size,
        pendingCount: reviewItems.filter((item) => ["ai", "verify"].includes(item.status)).length,
        confirmedCount: reviewItems.filter((item) => item.status === "confirmed").length,
      };
    })
    .sort((a, b) => {
      const aDate = String(a.latest.event.date || a.latest.event.createdAt || "");
      const bDate = String(b.latest.event.date || b.latest.event.createdAt || "");
      return bDate.localeCompare(aDate) || a.canonical.participant.name.localeCompare(b.canonical.participant.name, "zh-CN");
    });
}

export function calculateReviewMetrics(participants = []) {
  const participantMetrics = participants.map((participant) => {
    const items = [
      ...(participant.fields || []),
      ...(participant.offers || []),
      ...(participant.needs || []),
    ];
    const reviewed = items.filter((item) => ["confirmed", "rejected"].includes(item.status)).length;
    const pending = items.filter((item) => ["ai", "verify"].includes(item.status)).length;
    return { participantId: participant.id, total: items.length, reviewed, pending };
  });
  const total = participantMetrics.reduce((sum, item) => sum + item.total, 0);
  const reviewed = participantMetrics.reduce((sum, item) => sum + item.reviewed, 0);
  const pending = participantMetrics.reduce((sum, item) => sum + item.pending, 0);
  return {
    total,
    reviewed,
    pending,
    progress: total ? Math.round((reviewed / total) * 100) : 0,
    readyPeople: participantMetrics.filter((item) => item.total > 0 && item.pending === 0).length,
    participantMetrics,
  };
}

function statementSupportsEvidence(statement, evidence) {
  if (!statement || !evidence) return false;
  const statementQuote = normalizeText(statement.quote);
  const evidenceQuote = normalizeText(evidence.quote);
  if (!statementQuote || !evidenceQuote) return false;
  if (statementQuote.includes(evidenceQuote) || evidenceQuote.includes(statementQuote)) return true;
  const compactStatement = statementQuote.replace(/[^\p{L}\p{N}]/gu, "");
  const compactEvidence = evidenceQuote.replace(/[^\p{L}\p{N}]/gu, "");
  const [shorter, longer] = compactStatement.length <= compactEvidence.length
    ? [compactStatement, compactEvidence]
    : [compactEvidence, compactStatement];
  if (shorter.length < 6) return false;
  for (let index = 0; index <= shorter.length - 6; index += 1) {
    if (longer.includes(shorter.slice(index, index + 6))) return true;
  }
  return false;
}

export function getMatchAcceptanceBlockers(match, participants = []) {
  if (!match) return ["匹配候选不存在"];
  const provider = participants.find((participant) => participant.id === match.providerId);
  const receiver = participants.find((participant) => participant.id === match.receiverId);
  const blockers = [];

  if (!provider) blockers.push("供给方档案不存在");
  if (!receiver) blockers.push("需求方档案不存在");
  if (provider && (provider.attendanceStatus || "attended") !== "attended") blockers.push("供给方尚未确认到场");
  if (receiver && (receiver.attendanceStatus || "attended") !== "attended") blockers.push("需求方尚未确认到场");
  if (match.stale) blockers.push("匹配依据已经变化，需要重新生成候选");

  const providerEvidence = (match.evidence || []).find((item) => item.participantId === match.providerId);
  const receiverEvidence = (match.evidence || []).find((item) => item.participantId === match.receiverId);
  const confirmedProviderOffer = providerEvidence && (provider?.offers || []).some((item) => (
    item.status === "confirmed"
    && !item.sourceOutdated
    && Number.isInteger(item.line)
    && item.line > 0
    && statementSupportsEvidence(item, providerEvidence)
  ));
  const confirmedReceiverNeed = receiverEvidence && (receiver?.needs || []).some((item) => (
    item.status === "confirmed"
    && !item.sourceOutdated
    && Number.isInteger(item.line)
    && item.line > 0
    && statementSupportsEvidence(item, receiverEvidence)
  ));

  if (provider && !confirmedProviderOffer) blockers.push("供给方依据尚未作为已确认供给核实");
  if (receiver && !confirmedReceiverNeed) blockers.push("需求方依据尚未作为已确认需求核实");
  return [...new Set(blockers)];
}

export function validateBackupState(payload) {
  const isSafeId = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{1,120}$/.test(value);
  const registerId = (set, value, label) => {
    if (!isSafeId(value)) throw new Error(`${label}的ID无效`);
    if (set.has(value)) throw new Error(`${label}的ID重复`);
    set.add(value);
  };
  if (payload?.format && payload.format !== "bossbang-activity-ops-backup") {
    throw new Error("不是本工具生成的备份格式");
  }
  if (payload?.format === "bossbang-activity-ops-backup" && payload.schemaVersion !== 1) {
    throw new Error("备份结构版本不兼容");
  }
  const candidate = payload?.format === "bossbang-activity-ops-backup" ? payload.state : payload;
  if (!candidate || typeof candidate !== "object") throw new Error("文件中没有可识别的数据对象");
  if (candidate.version !== 1) throw new Error("备份版本不兼容，只支持V0.1数据");
  if (!Array.isArray(candidate.events)) throw new Error("备份缺少活动列表");
  if (candidate.events.length > 500) throw new Error("活动数量异常，已拒绝导入");

  const eventIds = new Set();
  let participantCount = 0;
  candidate.events.forEach((event, eventIndex) => {
    if (!event || typeof event !== "object" || !isSafeId(event.id) || typeof event.title !== "string" || !event.title) {
      throw new Error(`第${eventIndex + 1}场活动缺少必要字段`);
    }
    if (![undefined, "preparing", "active", "completed"].includes(event.status)) throw new Error(`活动“${event.title}”的阶段无效`);
    if (eventIds.has(event.id)) throw new Error(`活动“${event.title}”的ID重复`);
    eventIds.add(event.id);
    const collections = ["participants", "matches", "opportunities", "tasks", "contentDrafts"];
    collections.forEach((key) => {
      if (!Array.isArray(event[key])) throw new Error(`活动“${event.title}”的${key}数据格式不正确`);
    });
    participantCount += event.participants.length;
    const participantIds = new Set();
    event.participants.forEach((participant, participantIndex) => {
      if (!participant || !isSafeId(participant.id) || typeof participant.name !== "string" || typeof participant.company !== "string") {
        throw new Error(`活动“${event.title}”第${participantIndex + 1}位参会者资料不完整`);
      }
      if (participantIds.has(participant.id)) throw new Error(`活动“${event.title}”存在重复参会者ID`);
      participantIds.add(participant.id);
      if (participant.avatarTone && !["amber", "cyan", "rose", "blue", "green"].includes(participant.avatarTone)) throw new Error(`${participant.name || "未命名参会者"}的头像色值无效`);
      if (participant.attendanceStatus && !["registered", "attended", "absent"].includes(participant.attendanceStatus)) throw new Error(`${participant.name || "未命名参会者"}的到场状态无效`);
      if (participant.phone !== undefined && typeof participant.phone !== "string") throw new Error(`${participant.name || "未命名参会者"}的手机号格式无效`);
      if (participant.wechat !== undefined && typeof participant.wechat !== "string") throw new Error(`${participant.name || "未命名参会者"}的微信号格式无效`);
      if (participant.photo !== undefined && participant.photo !== "" && (typeof participant.photo !== "string" || !/^data:image\/(?:png|jpeg|webp);base64,/i.test(participant.photo) || participant.photo.length > 1500000)) {
        throw new Error(`${participant.name || "未命名参会者"}的照片数据无效或过大`);
      }
      ["fields", "offers", "needs", "gaps", "questions"].forEach((key) => {
        if (!Array.isArray(participant[key])) throw new Error(`${participant.name || "未命名参会者"}的${key}数据格式不正确`);
      });
      if (typeof participant.transcript !== "string") throw new Error(`${participant.name || "未命名参会者"}缺少原始访谈文字`);
      [...participant.fields, ...participant.offers, ...participant.needs].forEach((item) => {
        if (!item || !["confirmed", "verify", "rejected", "ai"].includes(item.status) || typeof item.quote !== "string") {
          throw new Error(`${participant.name || "未命名参会者"}包含损坏的核实条目`);
        }
      });
      const sourceLines = toSourceLines(participant.transcript);
      [...participant.offers, ...participant.needs].forEach((item) => {
        if (!Number.isInteger(item.line) || item.line < 0 || item.line > sourceLines.length) {
          throw new Error(`${participant.name || "未命名参会者"}的供需条目引用了不存在的原文段落`);
        }
        const sourceText = sourceLines[item.line - 1]?.text || "";
        if (item.line > 0 && !sourceText.includes(item.quote) && !item.quote.includes(sourceText)) {
          throw new Error(`${participant.name || "未命名参会者"}的供需条目与原文段落不一致`);
        }
        if (item.status === "confirmed" && (item.line < 1 || item.sourceOutdated)) {
          throw new Error(`${participant.name || "未命名参会者"}包含没有有效原文依据的已确认供需条目`);
        }
      });
    });
    const matchIds = new Set();
    event.matches.forEach((match, matchIndex) => {
      if (!match || !isSafeId(match.id) || !["pending", "accepted", "rejected"].includes(match.status) || !Array.isArray(match.evidence) || !Array.isArray(match.conditions)) {
        throw new Error(`活动“${event.title}”包含损坏的匹配候选`);
      }
      registerId(matchIds, match.id, `活动“${event.title}”第${matchIndex + 1}条匹配候选`);
      if (!participantIds.has(match.providerId) || !participantIds.has(match.receiverId)) throw new Error(`活动“${event.title}”的匹配候选引用了不存在的参会者`);
      if (match.providerId === match.receiverId) throw new Error(`活动“${event.title}”的匹配候选不能由同一人同时作为供需双方`);
      match.evidence.forEach((evidence) => {
        if (!evidence || !participantIds.has(evidence.participantId) || typeof evidence.quote !== "string" || !evidence.quote.trim()) {
          throw new Error(`活动“${event.title}”的匹配候选包含损坏的原文证据`);
        }
        const evidenceParticipant = event.participants.find((item) => item.id === evidence.participantId);
        const evidenceExists = toSourceLines(evidenceParticipant?.transcript || "").some((line) => line.text.includes(evidence.quote) || evidence.quote.includes(line.text));
        if (!match.stale && !evidenceExists) throw new Error(`活动“${event.title}”的匹配候选原文证据已经失效`);
      });
      if (match.status === "accepted") {
        const acceptanceBlockers = getMatchAcceptanceBlockers(match, event.participants);
        if (acceptanceBlockers.length) {
          throw new Error(`活动“${event.title}”的已接受匹配依据未完成确认：${acceptanceBlockers.join("；")}`);
        }
      }
    });
    const opportunityIds = new Set();
    event.opportunities.forEach((opportunity, opportunityIndex) => {
      if (!opportunity || !isSafeId(opportunity.id) || !["needs-review", "confirmed", "rejected"].includes(opportunity.status) || typeof opportunity.evidence !== "string") {
        throw new Error(`活动“${event.title}”包含损坏的服务机会`);
      }
      registerId(opportunityIds, opportunity.id, `活动“${event.title}”第${opportunityIndex + 1}条服务机会`);
      if (!participantIds.has(opportunity.participantId)) throw new Error(`活动“${event.title}”的服务机会引用了不存在的参会者`);
      const opportunityParticipant = event.participants.find((item) => item.id === opportunity.participantId);
      const opportunityEvidenceExists = toSourceLines(opportunityParticipant?.transcript || "").some((line) => line.text.includes(opportunity.evidence) || opportunity.evidence.includes(line.text));
      if (!opportunityEvidenceExists) throw new Error(`活动“${event.title}”的服务机会原文证据已经失效`);
    });
    const taskIds = new Set();
    event.tasks.forEach((task, taskIndex) => {
      if (!task || !isSafeId(task.id) || typeof task.title !== "string" || !["todo", "doing", "done", "invalid"].includes(task.status)) {
        throw new Error(`活动“${event.title}”包含损坏的跟进任务`);
      }
      registerId(taskIds, task.id, `活动“${event.title}”第${taskIndex + 1}条跟进任务`);
      if (task.participantId && !participantIds.has(task.participantId)) throw new Error(`活动“${event.title}”的任务引用了不存在的参会者`);
      if (task.sourceMatchId && !matchIds.has(task.sourceMatchId)) throw new Error(`活动“${event.title}”的任务引用了不存在的匹配候选`);
      if (task.sourceOpportunityId && !opportunityIds.has(task.sourceOpportunityId)) throw new Error(`活动“${event.title}”的任务引用了不存在的服务机会`);
    });
    const draftIds = new Set();
    event.contentDrafts.forEach((draft, draftIndex) => {
      if (!draft || !isSafeId(draft.id) || !Array.isArray(draft.sourceLines) || ![undefined, "draft", "approved", "revision"].includes(draft.status)) {
        throw new Error(`活动“${event.title}”包含损坏的内容草稿`);
      }
      registerId(draftIds, draft.id, `活动“${event.title}”第${draftIndex + 1}份内容草稿`);
      if (!participantIds.has(draft.participantId)) throw new Error(`活动“${event.title}”的内容草稿引用了不存在的参会者`);
      const participant = event.participants.find((item) => item.id === draft.participantId);
      const sourceLineCount = toSourceLines(participant?.transcript || "").length;
      if (draft.sourceLines.some((line) => !Number.isInteger(line) || line < 1 || line > sourceLineCount)) {
        throw new Error(`活动“${event.title}”的内容草稿引用了不存在的原文段落`);
      }
      if (draft.status === "approved" && getContentApprovalBlockers(draft, participant).length) {
        throw new Error(`活动“${event.title}”包含引用事实未确认却标为已审核的内容草稿`);
      }
    });
  });
  if (participantCount > 10000) throw new Error("参会档案数量异常，已拒绝导入");
  if (!candidate.settings || !Array.isArray(candidate.settings.serviceCatalog)) throw new Error("备份缺少服务目录设置");
  if (candidate.settings.serviceCatalog.length > 100) throw new Error("服务目录数量异常，已拒绝导入");
  const serviceIds = new Set();
  candidate.settings.serviceCatalog.forEach((service, serviceIndex) => {
    if (!service || !isSafeId(service.id) || typeof service.name !== "string" || !Array.isArray(service.keywords)) {
      throw new Error("服务目录中存在损坏项目");
    }
    registerId(serviceIds, service.id, `服务目录第${serviceIndex + 1}项`);
  });
  if (candidate.activeEventId && !eventIds.has(candidate.activeEventId)) throw new Error("当前活动引用不存在");
  return structuredClone(candidate);
}

export function removeParticipantFromEvent(event, participantId) {
  const linkedMatchIds = new Set(
    event.matches
      .filter((item) => [item.providerId, item.receiverId].includes(participantId))
      .map((item) => item.id),
  );
  const linkedOpportunityIds = new Set(
    event.opportunities
      .filter((item) => item.participantId === participantId)
      .map((item) => item.id),
  );
  const before = {
    participants: event.participants.length,
    matches: event.matches.length,
    opportunities: event.opportunities.length,
    tasks: event.tasks.length,
    drafts: event.contentDrafts.length,
  };
  event.participants = event.participants.filter((item) => item.id !== participantId);
  event.matches = event.matches.filter((item) => ![item.providerId, item.receiverId].includes(participantId));
  event.opportunities = event.opportunities.filter((item) => item.participantId !== participantId);
  event.tasks = event.tasks.filter((item) => (
    item.participantId !== participantId
    && !linkedMatchIds.has(item.sourceMatchId)
    && !linkedOpportunityIds.has(item.sourceOpportunityId)
  ));
  event.contentDrafts = event.contentDrafts.filter((item) => item.participantId !== participantId);
  return {
    participantRemoved: before.participants - event.participants.length,
    matches: before.matches - event.matches.length,
    opportunities: before.opportunities - event.opportunities.length,
    tasks: before.tasks - event.tasks.length,
    drafts: before.drafts - event.contentDrafts.length,
  };
}

export function reconcileLinkedTask(tasks, { sourceKey, sourceId, enabled, createTask }) {
  const existing = tasks.find((task) => task[sourceKey] === sourceId);
  if (enabled) {
    if (!existing) {
      tasks.push(createTask());
      return "created";
    }
    if (existing.status === "invalid") {
      existing.status = "todo";
      return "reactivated";
    }
    return "unchanged";
  }
  if (existing && ["todo", "doing"].includes(existing.status)) {
    existing.status = "invalid";
    return "invalidated";
  }
  return "unchanged";
}

export function detachMissingTaskReferences(event) {
  const matchIds = new Set((event.matches || []).map((item) => item.id));
  const opportunityIds = new Set((event.opportunities || []).map((item) => item.id));
  let changed = 0;
  (event.tasks || []).forEach((task) => {
    const missingMatch = task.sourceMatchId && !matchIds.has(task.sourceMatchId);
    const missingOpportunity = task.sourceOpportunityId && !opportunityIds.has(task.sourceOpportunityId);
    if (!missingMatch && !missingOpportunity) return;
    if (["todo", "doing"].includes(task.status)) task.status = "invalid";
    task.invalidReason = task.invalidReason || (missingMatch
      ? "原匹配候选已被重新计算或删除"
      : "原服务机会已被重新整理或删除");
    if (missingMatch) delete task.sourceMatchId;
    if (missingOpportunity) delete task.sourceOpportunityId;
    changed += 1;
  });
  return changed;
}

export function invalidateApprovedDrafts(drafts, participantId) {
  let changed = 0;
  drafts.forEach((draft) => {
    if (draft.participantId !== participantId || draft.status !== "approved") return;
    draft.status = "revision";
    draft.reviewedAt = "";
    changed += 1;
  });
  return changed;
}

export function buildServiceCatalog(names, existingCatalog = []) {
  const seen = new Set();
  return names
    .map((name) => String(name || "").trim())
    .filter((name) => {
      const key = name.toLocaleLowerCase("zh-CN");
      if (!name || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((name) => {
      const existing = existingCatalog.find((item) => String(item.name || "").trim() === name);
      if (existing) return structuredClone(existing);
      return {
        id: createId("service"),
        name,
        keywords: name.split(/[与、及\s/]+/).map((item) => item.trim()).filter((item) => item.length > 1),
      };
    });
}

export function sortTasksByUrgency(tasks, today = new Date().toISOString().slice(0, 10)) {
  const rank = { doing: 0, todo: 1, done: 2, invalid: 3 };
  return [...tasks].sort((a, b) => {
    const aOverdue = ["todo", "doing"].includes(a.status) && a.due && a.due < today ? 0 : 1;
    const bOverdue = ["todo", "doing"].includes(b.status) && b.due && b.due < today ? 0 : 1;
    if (aOverdue !== bOverdue) return aOverdue - bOverdue;
    const dateOrder = String(a.due || "9999-12-31").localeCompare(String(b.due || "9999-12-31"));
    if (dateOrder) return dateOrder;
    return (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
  });
}

export function markParticipantMatchesStale(event, participantId) {
  const changed = [];
  event.matches.forEach((match) => {
    if (![match.providerId, match.receiverId].includes(participantId) || match.status === "rejected") return;
    match.status = "pending";
    match.stale = true;
    changed.push(match.id);
  });
  return changed;
}

export function getContentApprovalBlockers(draft, participant) {
  if (!draft || !participant) return ["找不到关联参会者档案"];
  if ((participant.attendanceStatus || "attended") !== "attended") return ["关联人员未标记为已到场"];
  const sourceLines = new Set(draft.sourceLines || []);
  if (!sourceLines.size) return ["草稿没有绑定原文段落"];
  const referencedItems = [
    ...(participant.offers || []),
    ...(participant.needs || []),
  ].filter((item) => item.line && sourceLines.has(item.line));
  if (!referencedItems.length) return ["引用段落没有对应的结构化事实"];
  return referencedItems
    .filter((item) => item.status !== "confirmed")
    .map((item) => item.label || item.text || `原文第${item.line}段`);
}

export function rebuildPendingMatches(event) {
  const decisions = event.matches.filter((match) => ["accepted", "rejected"].includes(match.status));
  const replacedMatchIds = new Set(
    event.matches
      .filter((match) => !["accepted", "rejected"].includes(match.status))
      .map((match) => match.id),
  );
  event.tasks.forEach((task) => {
    if (!replacedMatchIds.has(task.sourceMatchId)) return;
    if (["todo", "doing"].includes(task.status)) task.status = "invalid";
    task.invalidReason = "匹配候选已根据新资料重新计算";
    delete task.sourceMatchId;
  });
  const decidedPairs = new Set(decisions.map((match) => [match.providerId, match.receiverId].sort().join("|")));
  const generated = [];
  const attendees = event.participants.filter((participant) => (participant.attendanceStatus || "attended") === "attended");
  attendees.forEach((participant, index) => {
    suggestMatches(participant, attendees.slice(0, index)).forEach((match) => {
      const pairKey = [match.providerId, match.receiverId].sort().join("|");
      if (decidedPairs.has(pairKey) || generated.some((item) => [item.providerId, item.receiverId].sort().join("|") === pairKey)) return;
      generated.push({ ...match, stale: false });
    });
  });
  event.matches = [...decisions, ...generated];
  return generated.length;
}

export function isDemoData(event, ...participants) {
  return Boolean(event?.isDemo || participants.some((participant) => participant?.sourceIsDemo));
}

export function cloneParticipantForEvent(source, sourceEvent) {
  const participantId = createId("participant");
  const sourceLabel = sourceEvent?.title || "历史活动";
  const cloneStatement = (item, prefix) => ({
    ...structuredClone(item),
    id: createId(prefix),
    status: "verify",
    origin: "history",
  });

  const clone = {
    ...structuredClone(source),
    id: participantId,
    analysisVersion: 4,
    sourceParticipantId: source.id,
    sourceEventId: sourceEvent?.id || "",
    sourceEventTitle: sourceLabel,
    sourceIsDemo: isDemoData(sourceEvent, source),
    fields: source.fields.map((item) => ({ ...structuredClone(item), status: "verify", origin: "history" })),
    offers: source.offers.map((item) => cloneStatement(item, "offer")),
    needs: source.needs.map((item) => cloneStatement(item, "need")),
    gaps: [
      `来自“${sourceLabel}”的历史资料尚未在本场重新确认`,
      ...source.gaps,
    ].filter((item, index, array) => array.indexOf(item) === index).slice(0, 5),
    questions: [
      `上次记录的“${source.offers[0]?.text || source.industry}”目前是否仍然有效？有哪些变化？`,
      `本场活动最希望优先对接什么对象？与“${source.needs[0]?.text || "历史需求"}”相比是否发生变化？`,
      "哪些历史资料可以继续对外使用，哪些需要撤回或更新？",
    ],
    completeness: Math.min(source.completeness || 50, 68),
  };
  return clone;
}

export function suggestMatches(newParticipant, existingParticipants) {
  const suggestions = [];
  if ((newParticipant.attendanceStatus || "attended") !== "attended") return suggestions;
  const hasUsableEvidence = (item) => (
    item
    && item.status !== "rejected"
    && Number.isInteger(item.line)
    && item.line > 0
    && Boolean(String(item.quote || "").trim())
    && !item.sourceOutdated
  );
  const newOfferText = newParticipant.offers.filter(hasUsableEvidence).map((item) => item.text).join(" ");
  const newNeedText = newParticipant.needs.filter(hasUsableEvidence).map((item) => item.text).join(" ");
  const newOfferTags = extractTags(newOfferText);
  const newNeedTags = extractTags(newNeedText);

  existingParticipants.forEach((other) => {
    if ((other.attendanceStatus || "attended") !== "attended") return;
    const otherOfferText = other.offers.filter(hasUsableEvidence).map((item) => item.text).join(" ");
    const otherNeedText = other.needs.filter(hasUsableEvidence).map((item) => item.text).join(" ");
    const otherOfferTags = extractTags(otherOfferText);
    const otherNeedTags = extractTags(otherNeedText);
    const forward = newOfferTags.filter((tag) => otherNeedTags.includes(tag));
    const reverse = otherOfferTags.filter((tag) => newNeedTags.includes(tag));
    const overlap = [...new Set([...forward, ...reverse])];
    if (!overlap.length) return;
    // “渠道”是一个过宽的词。招聘渠道、采购渠道、媒体渠道并不等价，
    // 因此它不能在缺少食品、文创、电商等具体领域标签时单独触发匹配。
    if (overlap.length === 1 && overlap[0] === "渠道") return;

    const newProvides = forward.length >= reverse.length;
    const provider = newProvides ? newParticipant : other;
    const receiver = newProvides ? other : newParticipant;
    const providerEvidence = provider.offers.find((item) => hasUsableEvidence(item) && extractTags(item.text).some((tag) => overlap.includes(tag)));
    const receiverEvidence = receiver.needs.find((item) => hasUsableEvidence(item) && extractTags(item.text).some((tag) => overlap.includes(tag)));
    if (!providerEvidence || !receiverEvidence) return;

    suggestions.push({
      id: createId("match"),
      providerId: provider.id,
      receiverId: receiver.id,
      title: `${provider.name}的供给 × ${receiver.name}的需求`,
      rationale: `双方在“${overlap.join("、")}”方面存在文字层面的供需重合，需由工作人员进一步核实合作条件。`,
      status: "pending",
      tags: overlap,
      evidence: [
        { participantId: provider.id, quote: providerEvidence.quote },
        { participantId: receiver.id, quote: receiverEvidence.quote },
      ],
      conditions: ["核实双方合作意愿", "确认预算、交付与时间条件", "由工作人员决定是否引荐"],
    });
  });
  return suggestions.slice(0, 4);
}

export function csvEscape(value) {
  const stringValue = String(value ?? "");
  if (/[",\n]/.test(stringValue)) return `"${stringValue.replaceAll('"', '""')}"`;
  return stringValue;
}
