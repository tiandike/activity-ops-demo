export const STORAGE_KEY = "activity-ops-public-v1";
export const DEMO_CATALOG_VERSION = 4;
export const DEMO_REFRESH_BACKUP_KEY = `${STORAGE_KEY}-before-demo-refresh`;

const statement = (id, text, quote, line, status = "ai", kind = "stated") => ({
  id,
  text,
  quote,
  line,
  status,
  kind,
});

const field = (key, label, value, quote, line, status = "ai") => ({
  key,
  label,
  value,
  quote,
  line,
  status,
});

const participants = [
  {
    id: "p-zhanglan",
    name: "林悦",
    company: "禾川优选供应链有限公司（虚构）",
    title: "联合创始人",
    city: "昌吉",
    industry: "农牧产品供应链",
    avatarTone: "amber",
    attendanceStatus: "attended",
    phone: "",
    wechat: "",
    photo: "",
    completeness: 82,
    transcript: [
      "大家好，我是林悦，来自禾川优选供应链，我们在昌吉做新疆特色农产品的选品和供应链服务。",
      "目前合作的加工厂能提供牛羊肉制品、坚果和乳制品，稳定SKU大概有80个，也能协调冷链运输。",
      "我们主要服务社区团购和一些本地餐饮门店，去年服务过多少家我今天没有带准确数据。",
      "现在希望找到乌鲁木齐的商超、企业福利采购和直播渠道，先从20家稳定网点做起。",
      "如果有团队擅长短视频和直播运营，也希望能谈联合运营，但预算和分成方式还没有定。",
      "另外我们准备更新经销合同，希望有人帮忙看看区域保护和退换货条款。",
    ].join("\n"),
    fields: [
      field("industry", "所属行业", "农牧产品供应链", "做新疆特色农产品的选品和供应链服务", 1, "confirmed"),
      field("city", "经营区域", "昌吉 / 乌鲁木齐", "我们在昌吉做……希望找到乌鲁木齐的商超", 1, "confirmed"),
      field("customer", "目标客户", "社区团购、餐饮门店、商超及企业福利采购", "主要服务社区团购和一些本地餐饮门店", 3, "confirmed"),
      field("scale", "业务规模", "稳定SKU约80个；客户数待核实", "稳定SKU大概有80个", 2, "verify"),
    ],
    offers: [
      statement("s-zl-o1", "新疆特色农产品选品与稳定供货", "能提供牛羊肉制品、坚果和乳制品，稳定SKU大概有80个", 2, "confirmed"),
      statement("s-zl-o2", "可协调冷链运输", "也能协调冷链运输", 2, "confirmed"),
    ],
    needs: [
      statement("s-zl-n1", "寻找乌鲁木齐商超、企业福利采购和直播渠道", "现在希望找到乌鲁木齐的商超、企业福利采购和直播渠道", 4, "confirmed"),
      statement("s-zl-n2", "需要短视频与直播联合运营团队", "如果有团队擅长短视频和直播运营，也希望能谈联合运营", 5, "verify"),
      statement("s-zl-n3", "经销合同条款复核", "希望有人帮忙看看区域保护和退换货条款", 6, "confirmed"),
    ],
    gaps: [
      "去年服务客户数量没有准确数据",
      "直播联合运营的预算与分成方式未确定",
      "食品资质和冷链覆盖范围未在访谈中提及",
    ],
    questions: [
      "目前能够稳定供货的核心SKU是哪10个？",
      "20家网点的目标是铺货、联营还是一次性采购？",
      "直播合作可以接受的预算或分成区间是什么？",
    ],
  },
  {
    id: "p-chenhao",
    name: "周远",
    company: "丝路数创科技有限公司（虚构）",
    title: "总经理",
    city: "乌鲁木齐",
    industry: "电商运营服务",
    avatarTone: "cyan",
    attendanceStatus: "attended",
    phone: "",
    wechat: "",
    photo: "",
    completeness: 76,
    transcript: [
      "我是周远，我们团队在乌鲁木齐做抖音店播、短视频账号代运营和电商客服。",
      "目前团队有12个人，服务过食品、文创和本地生活客户，但具体GMV不方便在公开场合说。",
      "我们能提供从账号定位、拍摄剪辑到直播复盘的一整套运营服务。",
      "最近希望找到有稳定供应链、愿意长期共建账号的新疆特色食品品牌，不接纯佣金且没有库存保障的项目。",
      "团队还缺两名能够出镜的主播和一名懂食品类目的运营，最好下个月到岗。",
      "如果现场有企业想做直播，可以会后先做一次账号诊断。",
    ].join("\n"),
    fields: [
      field("industry", "所属行业", "电商运营服务", "做抖音店播、短视频账号代运营和电商客服", 1, "confirmed"),
      field("city", "经营区域", "乌鲁木齐", "团队在乌鲁木齐", 1, "confirmed"),
      field("team", "团队规模", "12人", "目前团队有12个人", 2, "verify"),
      field("customer", "目标客户", "新疆特色食品品牌、本地生活企业", "希望找到……新疆特色食品品牌", 4, "confirmed"),
    ],
    offers: [
      statement("s-ch-o1", "抖音店播、短视频代运营与电商客服", "做抖音店播、短视频账号代运营和电商客服", 1, "confirmed"),
      statement("s-ch-o2", "提供账号诊断、拍摄剪辑和直播复盘", "从账号定位、拍摄剪辑到直播复盘的一整套运营服务", 3, "confirmed"),
    ],
    needs: [
      statement("s-ch-n1", "寻找有稳定供应链的新疆特色食品品牌", "希望找到有稳定供应链、愿意长期共建账号的新疆特色食品品牌", 4, "confirmed"),
      statement("s-ch-n2", "招聘两名主播和一名食品类目运营", "还缺两名能够出镜的主播和一名懂食品类目的运营", 5, "confirmed"),
    ],
    gaps: [
      "历史项目GMV和可公开案例未提供",
      "合作收费结构未提及",
      "主播岗位薪资与用工方式未说明",
    ],
    questions: [
      "食品品牌需要满足哪些库存和毛利条件？",
      "能否提供一个经过授权的食品类目案例？",
      "招聘岗位的薪资、坐班地点和到岗时间分别是什么？",
    ],
  },
  {
    id: "p-gulinaer",
    name: "阿依夏",
    company: "青禾礼造文创工作室（虚构）",
    title: "主理人",
    city: "乌鲁木齐",
    industry: "文创礼品设计",
    avatarTone: "rose",
    attendanceStatus: "attended",
    phone: "",
    wechat: "",
    photo: "",
    completeness: 68,
    transcript: [
      "大家好，我是阿依夏，做新疆文化主题的企业礼品和文创设计。",
      "我们可以做小批量礼盒、员工礼品和活动伴手礼，从图案设计到包装打样都可以承接。",
      "目前主要订单来自朋友介绍，企业客户不稳定，想认识有团购客户或会务资源的伙伴。",
      "我们正在准备注册一个新的礼品品牌，但商标类别还没有确定，也担心图案版权问题。",
      "最低起订量要看工艺，常规礼盒通常50套起，具体交期要根据方案确认。",
    ].join("\n"),
    fields: [
      field("industry", "所属行业", "文创礼品设计", "做新疆文化主题的企业礼品和文创设计", 1, "confirmed"),
      field("city", "经营区域", "乌鲁木齐", "企业名称及活动报名信息", 1, "verify"),
      field("customer", "目标客户", "企业团购、会务活动客户", "想认识有团购客户或会务资源的伙伴", 3, "confirmed"),
      field("moq", "起订条件", "常规礼盒通常50套起", "常规礼盒通常50套起", 5, "confirmed"),
    ],
    offers: [
      statement("s-gl-o1", "企业礼盒、员工礼品和活动伴手礼定制", "可以做小批量礼盒、员工礼品和活动伴手礼", 2, "confirmed"),
      statement("s-gl-o2", "图案设计、包装与打样", "从图案设计到包装打样都可以承接", 2, "confirmed"),
    ],
    needs: [
      statement("s-gl-n1", "寻找企业团购客户和会务渠道", "想认识有团购客户或会务资源的伙伴", 3, "confirmed"),
      statement("s-gl-n2", "商标类别与图案版权咨询", "商标类别还没有确定，也担心图案版权问题", 4, "confirmed"),
    ],
    gaps: [
      "工作室主体和品牌名称未说明",
      "不同工艺的报价区间未提供",
      "已完成案例是否取得展示授权未确认",
    ],
    questions: [
      "计划注册的品牌名称和主要产品类别是什么？",
      "哪些案例可以用于对外展示？",
      "企业订单的常见预算和交付周期是多少？",
    ],
  },
  {
    id: "p-zhaochen",
    name: "马睿",
    company: "汇才人力服务有限公司（虚构）",
    title: "业务负责人",
    city: "乌鲁木齐",
    industry: "招聘与人力资源服务",
    avatarTone: "blue",
    attendanceStatus: "attended",
    phone: "",
    wechat: "",
    photo: "",
    completeness: 73,
    transcript: [
      "我是马睿，我们为新疆中小企业提供招聘外包、岗位梳理和新员工培训。",
      "过去两年做得比较多的是门店店长、销售、主播和基础运营岗位。",
      "我们手里有高校和社会招聘渠道，也能帮企业设计面试题和试用期考核表。",
      "现在希望对接正在扩团队的电商、连锁零售和本地生活企业，先从明确招聘三人以上的客户开始。",
      "收费通常按岗位难度和招聘人数报价，这次没有准备统一价目表。",
    ].join("\n"),
    fields: [
      field("industry", "所属行业", "招聘与人力资源服务", "提供招聘外包、岗位梳理和新员工培训", 1, "confirmed"),
      field("city", "经营区域", "新疆", "为新疆中小企业提供", 1, "confirmed"),
      field("customer", "目标客户", "扩招中的电商、连锁零售和本地生活企业", "希望对接正在扩团队的电商、连锁零售和本地生活企业", 4, "confirmed"),
      field("pricing", "收费方式", "按岗位难度与招聘人数报价", "收费通常按岗位难度和招聘人数报价", 5, "verify"),
    ],
    offers: [
      statement("s-zc-o1", "招聘外包、岗位梳理与新员工培训", "提供招聘外包、岗位梳理和新员工培训", 1, "confirmed"),
      statement("s-zc-o2", "主播、销售和运营岗位招聘渠道", "做得比较多的是门店店长、销售、主播和基础运营岗位", 2, "confirmed"),
    ],
    needs: [
      statement("s-zc-n1", "寻找计划招聘三人以上的成长型企业", "先从明确招聘三人以上的客户开始", 4, "confirmed"),
    ],
    gaps: [
      "未提供服务成功率和平均交付周期",
      "没有统一价目表",
      "招聘渠道的数据授权边界未说明",
    ],
    questions: [
      "主播与运营岗位的平均推荐周期是多少？",
      "客户需要预付还是按到岗结果付费？",
      "候选人信息如何取得授权并进行保护？",
    ],
  },
  {
    id: "p-yerken",
    name: "阿尔曼",
    company: "融禾商贸渠道服务中心（虚构）",
    title: "负责人",
    city: "乌鲁木齐",
    industry: "商贸渠道与团购",
    avatarTone: "green",
    attendanceStatus: "attended",
    phone: "",
    wechat: "",
    photo: "",
    completeness: 64,
    transcript: [
      "我是阿尔曼，主要帮本地品牌对接便利店、社区团购和企业采购。",
      "目前可以触达一批乌鲁木齐门店和几个企业福利采购联系人，但数量和合作关系需要逐个确认。",
      "我们想找有正规资质、供货稳定、包装成熟的新疆食品和文创礼品，最好能先提供样品和渠道价。",
      "合作可以按渠道服务费，也可以按实际订单提成，具体要看品类。",
      "我今天主要想先看产品，不承诺现场签约。",
    ].join("\n"),
    fields: [
      field("industry", "所属行业", "商贸渠道与团购", "对接便利店、社区团购和企业采购", 1, "confirmed"),
      field("city", "经营区域", "乌鲁木齐", "乌鲁木齐门店", 2, "confirmed"),
      field("customer", "渠道对象", "便利店、社区团购、企业福利采购", "对接便利店、社区团购和企业采购", 1, "confirmed"),
      field("scale", "渠道规模", "待逐个确认", "数量和合作关系需要逐个确认", 2, "verify"),
    ],
    offers: [
      statement("s-yk-o1", "便利店、社区团购和企业福利采购渠道对接", "主要帮本地品牌对接便利店、社区团购和企业采购", 1, "confirmed"),
    ],
    needs: [
      statement("s-yk-n1", "寻找资质正规、稳定供货的新疆食品", "想找有正规资质、供货稳定、包装成熟的新疆食品", 3, "confirmed"),
      statement("s-yk-n2", "寻找可提供样品与渠道价的文创礼品", "和文创礼品，最好能先提供样品和渠道价", 3, "confirmed"),
    ],
    gaps: [
      "可触达门店及采购联系人的数量未核实",
      "渠道服务费和提成比例未明确",
      "没有说明结算周期和退换货责任",
    ],
    questions: [
      "当前能确认合作关系的门店和采购方分别有多少？",
      "食品入场需要哪些资质、毛利和保质期条件？",
      "渠道服务费、账期和退换货责任如何约定？",
    ],
  },
];

const matches = [
  {
    id: "m-1",
    providerId: "p-zhanglan",
    receiverId: "p-chenhao",
    title: "特色食品供应链 × 电商联合运营",
    rationale: "林悦需要直播运营，周远需要稳定供应链食品品牌，双方需求方向互补。",
    status: "pending",
    tags: ["食品", "直播", "长期共建"],
    evidence: [
      { participantId: "p-zhanglan", quote: "希望能谈联合运营，但预算和分成方式还没有定" },
      { participantId: "p-chenhao", quote: "希望找到有稳定供应链、愿意长期共建账号的新疆特色食品品牌" },
    ],
    conditions: ["确认供货资质与库存", "明确预算和分成方式", "先做单品小规模测试"],
  },
  {
    id: "m-2",
    providerId: "p-zhanglan",
    receiverId: "p-yerken",
    title: "新疆食品供货 × 本地零售渠道",
    rationale: "一方具备食品与冷链供给，另一方正在寻找可稳定供货的新疆食品。",
    status: "accepted",
    tags: ["食品", "商超", "渠道"],
    evidence: [
      { participantId: "p-zhanglan", quote: "稳定SKU大概有80个，也能协调冷链运输" },
      { participantId: "p-yerken", quote: "想找有正规资质、供货稳定、包装成熟的新疆食品" },
    ],
    conditions: ["提供资质与核心SKU清单", "确认渠道价和账期", "核实实际可触达网点"],
  },
  {
    id: "m-3",
    providerId: "p-gulinaer",
    receiverId: "p-yerken",
    title: "文创礼品定制 × 企业福利采购",
    rationale: "阿依夏需要企业团购渠道，阿尔曼明确寻找文创礼品样品与渠道价。",
    status: "pending",
    tags: ["文创", "企业礼品", "团购"],
    evidence: [
      { participantId: "p-gulinaer", quote: "想认识有团购客户或会务资源的伙伴" },
      { participantId: "p-yerken", quote: "和文创礼品，最好能先提供样品和渠道价" },
    ],
    conditions: ["确认可展示案例授权", "准备样品和渠道报价", "明确定制交期"],
  },
  {
    id: "m-4",
    providerId: "p-zhaochen",
    receiverId: "p-chenhao",
    title: "主播招聘渠道 × 电商团队扩招",
    rationale: "马睿擅长主播与运营岗位招聘，周远明确提出三人招聘需求。",
    status: "pending",
    tags: ["招聘", "主播", "运营"],
    evidence: [
      { participantId: "p-zhaochen", quote: "做得比较多的是门店店长、销售、主播和基础运营岗位" },
      { participantId: "p-chenhao", quote: "还缺两名能够出镜的主播和一名懂食品类目的运营" },
    ],
    conditions: ["确认岗位薪资与坐班地点", "明确服务收费方式", "确认下月到岗时间"],
  },
];

const opportunities = [
  {
    id: "op-1",
    participantId: "p-zhanglan",
    serviceId: "svc-legal",
    level: "explicit",
    title: "经销合同条款复核",
    rationale: "本人明确提出需要检查区域保护与退换货条款。",
    evidence: "希望有人帮忙看看区域保护和退换货条款",
    status: "confirmed",
  },
  {
    id: "op-2",
    participantId: "p-gulinaer",
    serviceId: "svc-ip",
    level: "explicit",
    title: "商标类别与图案版权咨询",
    rationale: "本人明确提出品牌注册和版权疑问。",
    evidence: "商标类别还没有确定，也担心图案版权问题",
    status: "confirmed",
  },
  {
    id: "op-3",
    participantId: "p-chenhao",
    serviceId: "svc-hr",
    level: "potential",
    title: "扩招团队的用工与社保咨询",
    rationale: "存在明确招聘计划，但尚未表达购买企业服务的意愿。",
    evidence: "还缺两名能够出镜的主播和一名懂食品类目的运营",
    status: "needs-review",
  },
  {
    id: "op-4",
    participantId: "p-yerken",
    serviceId: "svc-legal",
    level: "inferred",
    title: "渠道合作协议可能需要规范",
    rationale: "AI根据服务费、提成和账期未明确作出的推测，不得直接视为销售线索。",
    evidence: "合作可以按渠道服务费，也可以按实际订单提成，具体要看品类",
    status: "needs-review",
  },
];

const tasks = [
  { id: "t-1", title: "向林悦索取核心SKU与食品资质清单", participantId: "p-zhanglan", assignee: "活动运营", due: "", status: "todo", kind: "补充信息" },
  { id: "t-2", title: "确认周远的招聘岗位薪资和到岗时间", participantId: "p-chenhao", assignee: "客户经理", due: "", status: "doing", kind: "需求核实" },
  { id: "t-3", title: "安排食品供应链与渠道方三人沟通", participantId: "p-zhanglan", assignee: "刘经理", due: "", status: "done", kind: "资源引荐", result: "虚构演示结果：已完成首次联系，具体合作条件仍待双方确认。" },
  { id: "t-4", title: "向阿依夏确认品牌名称与商标类别", participantId: "p-gulinaer", assignee: "企业服务", due: "", status: "todo", kind: "服务跟进" },
  { id: "t-5", title: "核实阿尔曼实际可触达的渠道数量", participantId: "p-yerken", assignee: "活动运营", due: "", status: "doing", kind: "信息核实" },
  { id: "t-6", title: "直接推送未确认的四组匹配", participantId: "p-yerken", assignee: "—", due: "", status: "invalid", kind: "风险动作" },
];

const contentDrafts = [
  {
    id: "c-1",
    participantId: "p-zhanglan",
    headline: "80个新疆特色SKU背后：一位供应链创业者正在寻找什么？",
    summary: "林悦介绍了特色农产品选品、冷链协调和渠道拓展计划。访谈中关于客户数量、合作预算等数据仍需核实，发布前不得写成已确认事实。",
    shortVideo: "从昌吉供应链到乌鲁木齐商超，她希望先跑通20家稳定网点。",
    status: "draft",
    sourceLines: [1, 2, 4],
  },
  {
    id: "c-2",
    participantId: "p-gulinaer",
    headline: "新疆文创礼品如何从朋友订单走向企业采购？",
    summary: "一位文创主理人分享小批量礼盒、员工礼品和活动伴手礼业务，并提出商标与版权方面的实际疑问。",
    shortVideo: "50套也能起订的企业礼盒，真正难的不是设计，而是稳定找到企业客户。",
    status: "draft",
    sourceLines: [1, 2, 3, 4, 5],
  },
];

const serviceCatalog = [
  { id: "svc-tax", name: "财税合规与代理记账", keywords: ["财税", "记账", "报税", "发票"] },
  { id: "svc-business", name: "工商注册与变更", keywords: ["工商注册", "公司注册", "注册公司", "工商变更", "公司变更", "公司注销", "企业注销", "经营主体"] },
  { id: "svc-legal", name: "法律与合同服务", keywords: ["合同", "协议", "版权", "条款", "法律"] },
  { id: "svc-ip", name: "商标、资质与知识产权", keywords: ["商标", "资质", "专利", "版权"] },
  { id: "svc-media", name: "新媒体与品牌运营", keywords: ["直播", "短视频", "品牌", "账号"] },
  { id: "svc-hr", name: "用工与人力资源咨询", keywords: ["招聘", "员工", "社保", "用工"] },
];

const scaleDemoBlueprints = [
  {
    industry: "特色农产品加工",
    title: "供应链负责人",
    companySuffix: "农业食品有限公司",
    customer: "商超、社区团购和餐饮供应链",
    scale: "目前可稳定供应8个核心品类，实际日产能待核实",
    offers: ["提供新疆特色干果和农副产品小批量供货", "支持样品、礼盒组合和定制包装"],
    needs: ["寻找乌鲁木齐稳定零售网点", "需要检查渠道合同中的账期和退换货条款"],
    gaps: ["产品资质清单尚未逐项核对", "渠道账期和退换货责任未明确"],
    questions: ["哪三个产品最适合先进入本地零售渠道？", "样品、渠道价和最小起订量分别是多少？", "哪些资质可以授权给渠道方审核？"],
    offerTags: ["food", "gift"],
    needTags: ["channel", "legal"],
    serviceId: "svc-legal",
    opportunityTitle: "经销和退换货条款咨询",
  },
  {
    industry: "生鲜冷链与仓配",
    title: "运营总监",
    companySuffix: "冷链物流有限公司",
    customer: "食品厂、连锁门店和电商商家",
    scale: "拥有2条固定干线和1个中转仓，空余容量待确认",
    offers: ["提供乌鲁木齐至南北疆的冷链干线运输", "支持小批量仓储、分拣和同城配送"],
    needs: ["寻找有稳定发货量的食品和农产品客户", "需要完善货损责任和温控记录规则"],
    gaps: ["各线路最低起运量未统一", "货损理赔范围尚未细化"],
    questions: ["哪条线路目前最有空余运力？", "不同温区的最低起运量和计价方式是什么？", "发生货损时需要哪些记录才能界定责任？"],
    offerTags: ["logistics", "cold-chain"],
    needTags: ["food", "legal"],
    serviceId: "svc-legal",
    opportunityTitle: "物流合同与货损责任咨询",
  },
  {
    industry: "棉纺服装与刺绣加工",
    title: "生产负责人",
    companySuffix: "纺织服饰有限公司",
    customer: "文旅品牌、企业团购和服装设计机构",
    scale: "现有15人生产团队，同期订单承载量待核实",
    offers: ["承接棉麻服饰、活动服和小批量刺绣加工", "提供打样、面料建议和刺绣工艺配合"],
    needs: ["寻找稳定的文旅零售和企业团购订单", "需要确认图案版权和品牌商标使用边界"],
    gaps: ["常用工艺的起订量未分类", "可对外展示的客户案例未获授权"],
    questions: ["哪三种工艺最适合做标准化报价？", "打样、量产和返工的边界怎么定？", "客户提供图案时如何确认使用授权？"],
    offerTags: ["apparel", "gift"],
    needTags: ["channel", "ip"],
    serviceId: "svc-ip",
    opportunityTitle: "图案版权与商标使用咨询",
  },
  {
    industry: "文创礼品设计",
    title: "品牌主理人",
    companySuffix: "文化创意有限公司",
    customer: "景区、会务活动和企业福利采购",
    scale: "常规礼盒50套起订，定制交付周期待方案确认",
    offers: ["提供新疆文化主题礼盒和活动伴手礼设计", "支持品牌图案、包装打样和小批量生产"],
    needs: ["寻找有企业年节福利需求的采购负责人", "需要咨询商标类别和民族图案使用风险"],
    gaps: ["定制工艺的分档报价未准备", "部分图案的来源和授权记录待补"],
    questions: ["哪两类礼盒最适合企业客户先试单？", "预算、起订量和交期怎么组合才最容易成交？", "现有图案中哪些已有完整来源记录？"],
    offerTags: ["gift", "design"],
    needTags: ["channel", "ip"],
    serviceId: "svc-ip",
    opportunityTitle: "商标类别与图案权利咨询",
  },
  {
    industry: "短视频与直播运营",
    title: "运营负责人",
    companySuffix: "数字营销有限公司",
    customer: "新疆特色消费品牌和本地生活商家",
    scale: "现有8人内容团队，稳定服务客户数待核实",
    offers: ["提供抖音短视频策划、拍摄和账号运营", "支持店播搭建、主播陪跑和数据复盘"],
    needs: ["寻找供应稳定且愿意长期共建内容的品牌", "需要招聘两名能出镜的主播和一名运营"],
    gaps: ["可公开的客户案例未确认", "代运营收费和投放预算边界未说明"],
    questions: ["什么样的供应链和毛利条件才适合长期共建？", "哪个案例可以在取得授权后对外展示？", "主播岗位的薪资、坐班地点和到岗时间是什么？"],
    offerTags: ["media", "ecommerce"],
    needTags: ["food", "talent"],
    serviceId: "svc-hr",
    opportunityTitle: "主播与运营岗位招聘咨询",
  },
  {
    industry: "本地商超与团购渠道",
    title: "渠道采购负责人",
    companySuffix: "商贸服务有限公司",
    customer: "本地品牌、生产厂和企业福利供应商",
    scale: "可触达网点数量待逐家确认，目前不对外承诺覆盖规模",
    offers: ["提供便利店、社区团购和企业福利渠道对接", "支持样品测试、渠道反馈和首批小单验证"],
    needs: ["寻找资质齐全、包装成熟的新疆食品和礼品", "需要明确渠道服务费、账期和区域保护条件"],
    gaps: ["实际可决策的网点数量未核实", "服务费、账期和退货机制未固化"],
    questions: ["哪些网点可以由你直接推进样品测试？", "产品进场的资质、毛利和保质期门槛是什么？", "首批小单如何定义成功或停止？"],
    offerTags: ["channel"],
    needTags: ["food", "gift", "legal"],
    serviceId: "svc-legal",
    opportunityTitle: "渠道合作与区域保护条款咨询",
  },
  {
    industry: "文旅线路与民宿运营",
    title: "项目负责人",
    companySuffix: "文化旅游有限公司",
    customer: "家庭游客、企业团建和小型研学团队",
    scale: "目前运营3条线路，旺季接待上限待核实",
    offers: ["提供北疆文旅线路、企业团建和当地生活体验", "支持民宿、用车和特色餐饮的组合定制"],
    needs: ["寻找稳定的企业团建客户和内容流量合作方", "需要完善旅游合同、退改规则和安全告知"],
    gaps: ["旺季各环节的实际接待上限未核实", "合作商之间的安全责任未完整划分"],
    questions: ["哪条线路最适合企业客户做小规模测试？", "供应商和主办方的安全责任如何留痕？", "哪些场景可以授权用于短视频宣传？"],
    offerTags: ["tourism", "venue"],
    needTags: ["media", "legal"],
    serviceId: "svc-legal",
    opportunityTitle: "旅游合同与安全责任咨询",
  },
  {
    industry: "农业技术与节水设备",
    title: "技术服务负责人",
    companySuffix: "农业科技有限公司",
    customer: "合作社、种植大户和农业园区",
    scale: "现有4支安装服务小组，跨地州交付周期待核实",
    offers: ["提供滴灌系统规划、设备安装和日常维护", "支持农田用水数据记录和方案优化"],
    needs: ["寻找南疆合作社和现代农业园区项目", "需要招聘两名能长期驻场的技术员"],
    gaps: ["典型项目的节水效果缺少统一口径", "驻场技术员的薪资和轮班制度未说明"],
    questions: ["哪种规模的项目最适合先做标准化？", "节水效果用什么数据口径才可以对外使用？", "技术员需要哪些证书和驻场经验？"],
    offerTags: ["agri-tech", "equipment"],
    needTags: ["channel", "talent"],
    serviceId: "svc-hr",
    opportunityTitle: "驻场技术岗位招聘与用工咨询",
  },
  {
    industry: "跨境电商与外贸服务",
    title: "业务合伙人",
    companySuffix: "国际贸易有限公司",
    customer: "有中亚市场意向的生产型企业和品牌方",
    scale: "目前覆盖3个语种服务，可交付国家范围待逐项确认",
    offers: ["提供中亚市场产品信息整理和多语种上架服务", "支持平台基础运营、询盘整理和订单跟进"],
    needs: ["寻找包装标识齐全且供货稳定的新疆产品", "需要咨询跨境合同和商标注册边界"],
    gaps: ["不同国家的准入要求尚未分类整理", "询盘转化和服务收费数据未核实"],
    questions: ["当前最熟悉的两个市场分别需要哪些准入材料？", "询盘翻译、跟进和成交后服务的边界如何划分？", "品牌方需要先准备哪三类资料？"],
    offerTags: ["cross-border", "ecommerce"],
    needTags: ["food", "apparel", "legal", "ip"],
    serviceId: "svc-legal",
    opportunityTitle: "跨境合同与商标边界咨询",
  },
  {
    industry: "企业财税服务",
    title: "项目经理",
    companySuffix: "财税服务有限公司",
    customer: "初创公司、商贸企业和个体工商户",
    scale: "现有6人服务团队，客户数和行业分布待核实",
    offers: ["提供代理记账、申报协助和日常财税答疑", "支持企业财务流程梳理和基础报表规范"],
    needs: ["寻找需要长期财税管理的成长型小微企业", "需要搭建内容获客和客户转介机制"],
    gaps: ["不同行业的服务边界没有清晰对外表达", "可公开的合规案例未准备"],
    questions: ["哪三类客户的服务流程最成熟？", "哪些服务可以标准化，哪些必须单独报价？", "什么内容能展示专业性又不暴露客户信息？"],
    offerTags: ["tax", "business-service"],
    needTags: ["media", "channel"],
    serviceId: "svc-media",
    opportunityTitle: "专业服务内容获客咨询",
  },
  {
    industry: "企业法律与合同服务",
    title: "企业服务顾问",
    companySuffix: "法律咨询服务中心",
    customer: "供应链、渠道合作和用工场景中的中小企业",
    scale: "服务方向涵盖4类高频合同，平均交付周期待核实",
    offers: ["提供经销、采购、用工和知识产权合同检查", "支持业务流程风险清单和合同模板梳理"],
    needs: ["寻找有稳定合同审查需求的中小企业", "需要与财税、人力资源和品牌服务机构联合交付"],
    gaps: ["标准服务与专项服务的价格边界未明确", "联合交付时的客户信息授权流程未固化"],
    questions: ["哪类合同最适合做成标准检查包？", "遇到需要律师正式代理的事项时如何分流？", "联合服务中谁来获取客户的明确授权？"],
    offerTags: ["legal", "business-service"],
    needTags: ["tax", "talent", "ip"],
    serviceId: "svc-business",
    opportunityTitle: "联合企业服务交付方案",
  },
  {
    industry: "招聘与人力资源服务",
    title: "交付负责人",
    companySuffix: "人力资源服务有限公司",
    customer: "连锁零售、电商、文旅和生产型企业",
    scale: "服务覆盖6类常见岗位，平均到岗周期待核实",
    offers: ["提供基础岗位招聘、岗位梳理和面试辅导", "支持主播、销售、店长和基础运营岗位交付"],
    needs: ["寻找一个月内明确招聘三人以上的企业", "需要与高校、行业社群和培训机构共建人才渠道"],
    gaps: ["不同岗位的收费和补人规则未统一", "候选人信息授权和保存期限未说明"],
    questions: ["哪三类岗位的候选人储备最稳定？", "客户需要先提供哪些薪资和岗位信息？", "候选人信息的授权、转交和删除如何留痕？"],
    offerTags: ["talent", "hr"],
    needTags: ["education", "channel"],
    serviceId: "svc-legal",
    opportunityTitle: "候选人数据授权与用工流程咨询",
    opportunityEvidence: "候选人信息授权和保存期限未说明",
  },
  {
    industry: "餐饮连锁与团餐供应",
    title: "运营合伙人",
    companySuffix: "餐饮管理有限公司",
    customer: "写字楼、学校、园区和企业活动",
    scale: "现有2个供餐点位，日均稳定供应能力待核实",
    offers: ["提供企业团餐、会务茶歇和新疆特色餐食配送", "支持按人数、预算和饮食禁忌定制菜单"],
    needs: ["寻找有固定周期用餐需求的企业和园区", "需要完善用工、食品安全记录和发票流程"],
    gaps: ["实际日均供餐上限未核实", "临时用工和食品留样流程待规范"],
    questions: ["哪类客户最适合先签一个月试供？", "不同人数和预算的供餐上限是多少？", "食品留样、配送温度和异常处置谁来记录？"],
    offerTags: ["catering", "food"],
    needTags: ["channel", "tax", "hr"],
    serviceId: "svc-tax",
    opportunityTitle: "团餐发票与成本核算流程咨询",
  },
  {
    industry: "商业空间与活动执行",
    title: "项目总监",
    companySuffix: "会展服务有限公司",
    customer: "商协、企业市场部和品牌活动主办方",
    scale: "可同时执行2场中小型活动，供应商调度上限待核实",
    offers: ["提供场地布置、活动流程和现场执行服务", "支持摄影、物料、茶歇和嘉宾接待资源组合"],
    needs: ["寻找有持续活动需求的商协和企业客户", "需要稳定的文创礼品、摄影和团餐供应商"],
    gaps: ["紧急情况的备用供应商名单不完整", "不同规模活动的报价拆分未标准化"],
    questions: ["哪个活动规模的流程和报价最成熟？", "哪些供应商必须准备备选？", "客户临时变更需求时怎么确认费用和责任？"],
    offerTags: ["venue", "event"],
    needTags: ["gift", "media", "catering"],
    serviceId: "svc-media",
    opportunityTitle: "活动案例内容与获客咨询",
  },
  {
    industry: "企业软件与数字化服务",
    title: "解决方案顾问",
    companySuffix: "数字科技有限公司",
    customer: "商贸、生产、服务业和连锁门店",
    scale: "可交付3类轻量化系统，复杂定制开发周期待评估",
    offers: ["提供客户、库存和任务管理的轻量化工具搭建", "支持现有表格流程梳理、数据导入和人员培训"],
    needs: ["寻找仍使用多张表格协同的成长型企业", "需要与财税、新媒体和人力服务机构共建行业方案"],
    gaps: ["客户数据权限和备份责任未标准化", "系统交付后的维护响应范围未说明"],
    questions: ["哪个流程最适合用两周做出最小验证？", "客户数据的导出、删除和备份责任如何界定？", "行业合作伙伴需要提供哪些标准化资料？"],
    offerTags: ["software", "business-service"],
    needTags: ["tax", "media", "hr"],
    serviceId: "svc-legal",
    opportunityTitle: "软件交付与数据责任条款咨询",
    opportunityEvidence: "客户数据权限和备份责任未标准化",
  },
  {
    industry: "本地生活摄影与内容制作",
    title: "创意总监",
    companySuffix: "影像文化工作室",
    customer: "餐饮、文旅、民宿和特色零售品牌",
    scale: "现有3个固定拍摄组合，月度最大交付量待核实",
    offers: ["提供企业访谈、门店探访和产品短视频制作", "支持脚本、拍摄、剪辑和平台发布素材整理"],
    needs: ["寻找能够持续提供真实场景和人物故事的客户", "需要明确人物肖像、音乐和场地拍摄授权流程"],
    gaps: ["拍摄素材的授权表单未统一", "不同难度项目的修改次数和交期未明确"],
    questions: ["哪类客户最适合做连续三期的内容测试？", "人物肖像和场地授权由谁收集并保存？", "超出修改次数时如何确认额外工作？"],
    offerTags: ["media", "design"],
    needTags: ["tourism", "food", "legal"],
    serviceId: "svc-legal",
    opportunityTitle: "内容版权与肖像授权流程咨询",
  },
];

const scaleDemoPeople = [
  ["ayipali","阿依帕丽","昌吉","禾谷优品"],
  ["reheman","热合曼","喀什","昆峰仓配"],
  ["liusining","刘思宁","石河子","绿洲衣创"],
  ["dilixiati","迪力夏提","乌鲁木齐","西庭礼造"],
  ["chenyue","陈玥","伊宁","伊谷新媒"],
  ["aibulaiti","艾布来提","阿勒泰","禾新团购"],
  ["zhenghao","郑皓","库尔勒","远境旅居"],
  ["maierdan","麦尔丹","阿克苏","润田智灌"],
  ["suning","苏宁","乌鲁木齐","启疆跨境"],
  ["aziguli","阿孜古丽","霍尔果斯","西庭财税"],
  ["liwenjing","李文静","昌吉","明序法务"],
  ["buerhan","布尔汉","塔城","北域汇才"],
  ["zhangning","张宁","乌鲁木齐","禾味团膳"],
  ["renaguli","热娜古丽","喀什","古巷会展"],
  ["zhouhang","周航","克拉玛依","云阶数科"],
  ["miherayi","米合热依","和田","玉河映像"],
  ["wangchen","王晨","乌鲁木齐","北麓果香"],
  ["gulixian","古丽仙","吐鲁番","葡乡冷运"],
  ["chenxinyu","陈欣雨","博乐","青岚织造"],
  ["ailixier","艾力希尔","喀什","丝途礼集"],
  ["zhaomeng","赵萌","石河子","绿野新播"],
  ["guzhaer","古扎尔","伊宁","伊城好物"],
  ["lihaoran","李浩然","哈密","东疆慢旅"],
  ["saierguli","赛尔古丽","和田","玉泉智农"],
  ["hejiayi","何嘉怡","库尔勒","梨城出海"],
  ["nureman","努热曼","阿克苏","汇禾财务"],
  ["yangning","杨宁","昌吉","方序法务"],
  ["yasin","亚森","喀什","疆才共创"],
  ["tangyue","唐悦","乌鲁木齐","四季团餐"],
  ["ayixiemu","阿依谢姆","和田","玉都会务"],
  ["linbowen","林博文","克拉玛依","智衡应用"],
  ["zumereti","祖木热提","喀什","古城光影"],
  ["gaoyuan","高原","石河子","绿禾供销"],
  ["murati","穆拉提","伊宁","伊谷仓运"],
  ["zhouxin","周欣","乌鲁木齐","锦禾服饰"],
  ["yilimu","伊力木","吐鲁番","火洲礼序"],
  ["chengyu","程宇","库尔勒","焕新内容"],
  ["ayidan","阿依丹","阿勒泰","雪川甄选"],
  ["tianyu","田宇","哈密","东麓旅创"],
  ["zuhra","祖赫拉","博乐","赛湖智灌"],
].map(([key, name, city, brand]) => ({ key, name, city, brand }));

const tagLabels = {
  food: "食品",
  gift: "礼品",
  channel: "渠道",
  legal: "合同",
  logistics: "物流",
  "cold-chain": "冷链",
  apparel: "服装",
  ip: "知识产权",
  media: "内容",
  ecommerce: "电商",
  talent: "人才",
  tourism: "文旅",
  venue: "场地",
  equipment: "设备",
  tax: "财税",
  hr: "用工",
  catering: "团餐",
  design: "设计",
  "business-service": "企业服务",
};

function createScaleDemoParticipant(seed, blueprint, eventKey, index, attendanceStatus) {
  const isAttended = attendanceStatus === "attended";
  const company = `${seed.brand}${blueprint.companySuffix}（虚构）`;
  const transcript = [
    `大家好，我是${seed.name}，在${seed.city}负责${company}，主要从事${blueprint.industry}。`,
    `我们目前${blueprint.offers[0]}，同时${blueprint.offers[1]}。`,
    `现阶段主要服务${blueprint.customer}，${blueprint.scale}。`,
    `这次主要${blueprint.needs[0]}，另外${blueprint.needs[1]}。`,
    `目前${blueprint.gaps[0]}，同时${blueprint.gaps[1]}，以上均需要会后进一步核实。`,
  ].join("\n");
  const confirmedOrVerify = isAttended ? "confirmed" : "verify";
  const originFor = (status) => (status === "confirmed" ? "manual" : "ai");
  const makeField = (key, label, value, quote, line, status) => ({
    ...field(key, label, value, quote, line, status),
    origin: originFor(status),
  });
  const makeStatement = (kind, itemIndex, text, line, status) => ({
    ...statement(`s-${eventKey}-${seed.key}-${kind}${itemIndex + 1}`, text, text, line, status),
    origin: originFor(status),
  });
  return {
    id: `p-${eventKey}-${seed.key}`,
    name: seed.name,
    company,
    title: blueprint.title,
    city: seed.city,
    industry: blueprint.industry,
    avatarTone: ["amber", "cyan", "rose", "blue", "green"][index % 5],
    attendanceStatus,
    phone: "",
    wechat: "",
    photo: "",
    completeness: isAttended ? 72 + (index % 18) : 62 + (index % 8),
    transcript,
    fields: [
      makeField("industry", "所属行业", blueprint.industry, `主要从事${blueprint.industry}`, 1, confirmedOrVerify),
      makeField("city", "经营区域", seed.city, `在${seed.city}负责`, 1, confirmedOrVerify),
      makeField("customer", "目标客户", blueprint.customer, `主要服务${blueprint.customer}`, 3, confirmedOrVerify),
      makeField("scale", "规模线索", blueprint.scale, blueprint.scale, 3, "verify"),
    ],
    offers: blueprint.offers.map((text, itemIndex) => makeStatement("o", itemIndex, text, 2, isAttended && itemIndex === 0 ? "confirmed" : "verify")),
    needs: blueprint.needs.map((text, itemIndex) => makeStatement("n", itemIndex, text, 4, isAttended && itemIndex === 0 ? "confirmed" : "verify")),
    gaps: [...blueprint.gaps],
    questions: [
      `${seed.name}，请先确认：${blueprint.questions[0]}`,
      blueprint.questions[1],
      blueprint.questions[2],
      `如果下周就推进一步，${company}最希望先验证哪个最小合作？`,
    ],
    analysisVersion: 4,
  };
}

function buildScaleDemoMatches(eventKey, records, limit) {
  const matches = [];
  for (const receiver of records) {
    if (receiver.participant.attendanceStatus !== "attended") continue;
    for (const provider of records) {
      if (provider === receiver || provider.participant.attendanceStatus !== "attended") continue;
      const sharedTag = provider.blueprint.offerTags.find((tag) => receiver.blueprint.needTags.includes(tag));
      if (!sharedTag) continue;
      matches.push({
        id: `m-${eventKey}-${matches.length + 1}`,
        providerId: provider.participant.id,
        receiverId: receiver.participant.id,
        title: `${provider.blueprint.industry} × ${receiver.blueprint.industry}`,
        rationale: `${provider.participant.name}的供给与${receiver.participant.name}在“${tagLabels[sharedTag] || sharedTag}”方向存在继续沟通的基础。`,
        status: "pending",
        tags: [tagLabels[sharedTag] || sharedTag, "虚构演示", "待人工判断"],
        evidence: [
          { participantId: provider.participant.id, quote: `我们目前${provider.blueprint.offers[0]}，同时${provider.blueprint.offers[1]}。` },
          { participantId: receiver.participant.id, quote: `这次主要${receiver.blueprint.needs[0]}，另外${receiver.blueprint.needs[1]}。` },
        ],
        conditions: ["核对双方可对外使用的资料", "明确最小试合作的预算与时间", "由工作人员征得双方同意后再引荐"],
      });
      if (matches.length >= limit) return matches;
    }
  }
  return matches;
}

function createScaleDemoEvent({ id, title, date, location, theme, seedIndexes, attendancePlan, matchLimit, opportunityLimit }) {
  const eventKey = id.replace("event-demo-", "");
  const records = seedIndexes.map((seedIndex, index) => {
    const seed = scaleDemoPeople[seedIndex];
    const blueprint = scaleDemoBlueprints[seedIndex % scaleDemoBlueprints.length];
    return {
      seed,
      blueprint,
      participant: createScaleDemoParticipant(seed, blueprint, eventKey, index, attendancePlan(index)),
    };
  });
  const attendedRecords = records.filter(({ participant }) => participant.attendanceStatus === "attended");
  return {
    id,
    title,
    date,
    location,
    theme,
    status: "completed",
    isDemo: true,
    createdAt: `${date}T10:00:00+08:00`,
    importBatches: [],
    participants: records.map(({ participant }) => participant),
    matches: buildScaleDemoMatches(eventKey, records, matchLimit),
    opportunities: attendedRecords.slice(0, opportunityLimit).map(({ participant, blueprint }, index) => ({
      id: `op-${eventKey}-${index + 1}`,
      participantId: participant.id,
      serviceId: blueprint.serviceId,
      level: "explicit",
      title: blueprint.opportunityTitle,
      rationale: `根据${participant.name}在虚构报名资料中表达的具体需求形成，需工作人员人工核实。`,
      evidence: blueprint.opportunityEvidence || participant.needs[1].quote,
      status: "needs-review",
    })),
    tasks: attendedRecords.slice(0, Math.min(6, attendedRecords.length)).map(({ participant }, index) => ({
      id: `t-${eventKey}-${index + 1}`,
      title: `向${participant.name}核实：${participant.gaps[0]}`,
      participantId: participant.id,
      assignee: index === 4 ? "待分配" : ["活动运营", "客户经理", "企业服务"][index % 3],
      due: date,
      status: index % 3 === 1 ? "doing" : "todo",
      kind: "信息核实",
    })),
    contentDrafts: attendedRecords.slice(0, 2).map(({ participant }, index) => ({
      id: `c-${eventKey}-${index + 1}`,
      participantId: participant.id,
      headline: `${participant.name}谈${participant.industry}：从可以提供到正在寻找`,
      summary: `${participant.name}介绍了${participant.offers[0].text}，同时提出${participant.needs[0].text}。本内容为虚构演示草稿，发布前必须再次核实。`,
      shortVideo: `一分钟了解${participant.company}的供给、需求和会后待核实问题。`,
      status: "draft",
      sourceLines: [1, 2, 4],
    })),
  };
}

const bundledScaleDemoEvents = [
  createScaleDemoEvent({
    id: "event-demo-30",
    title: "新疆冬季产业供需对接会（30人虚构示例）",
    date: "",
    location: "乌鲁木齐 · 冬季供需示例会场（虚构）",
    theme: "围绕冬季食品供货、企业年节采购、内容运营与交付协作，形成可核实的会后跟进。",
    seedIndexes: Array.from({ length: 30 }, (_, index) => index),
    attendancePlan: (index) => (index < 26 ? "attended" : index < 28 ? "registered" : "absent"),
    matchLimit: 12,
    opportunityLimit: 10,
  }),
  createScaleDemoEvent({
    id: "event-demo-15",
    title: "新疆小微企业年度经营圆桌（15人虚构示例）",
    date: "",
    location: "乌鲁木齐 · 年度经营示例会场（虚构）",
    theme: "聚焦年末客户维护、用工排期、渠道拓展和小批量交付，逐项核实下一步。",
    seedIndexes: [2, 5, 8, 11, 14, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39],
    attendancePlan: (index) => (index < 13 ? "attended" : index === 13 ? "registered" : "absent"),
    matchLimit: 6,
    opportunityLimit: 6,
  }),
];

export function getBundledDemoEvents(referenceDate) {
  return createInitialState(referenceDate).events;
}

const initialState = {
  version: 1,
  activeEventId: "event-demo-01",
  settings: {
    analysisMode: "local-demo",
    serviceCatalog,
    demoCatalogVersion: DEMO_CATALOG_VERSION,
  },
  events: [
    {
      id: "event-demo-01",
      title: "新疆年节采购与品牌共创沙龙（5人虚构示例）",
      date: "",
      location: "乌鲁木齐 · 品牌共创示例会场（虚构）",
      theme: "围绕年节选品、直播合作、礼品定制和渠道试单，核实条件并安排一周内的跟进。",
      status: "active",
      isDemo: true,
      createdAt: "",
      importBatches: [],
      participants,
      matches,
      opportunities,
      tasks,
      contentDrafts,
    },
    ...bundledScaleDemoEvents,
  ],
};

export function createInitialState(referenceDate = new Date()) {
  const anchor = typeof referenceDate === "string"
    ? referenceDate
    : new Date(referenceDate.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const epoch = Date.parse(`${anchor}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor) || !Number.isFinite(epoch)
      || new Date(epoch).toISOString().slice(0, 10) !== anchor) {
    throw new Error("演示数据参考日期无效");
  }
  const day = (offset) => new Date(epoch + offset * 86400000).toISOString().slice(0, 10);
  const fresh = structuredClone(initialState);
  fresh.settings.demoGeneratedOn = anchor;
  fresh.events.forEach((event, eventIndex) => {
    event.date = day([0, -2, -5][eventIndex]);
    event.createdAt = `${event.date}T10:00:00+08:00`;
    event.tasks.forEach((task, index) => {
      task.due = day(task.status === "done" ? -1 : [0, 1, 2, 4, 5, 7][index]);
    });
  });
  return fresh;
}

export function getInitialEvent(referenceDate) {
  return createInitialState(referenceDate).events[0];
}

// Replace only the known fictional catalog; user-created activities remain intact.
export function upgradeDemoCatalog(state, referenceDate) {
  if ((state.settings?.demoCatalogVersion ?? 1) >= DEMO_CATALOG_VERSION) return state;
  const fresh = createInitialState(referenceDate);
  const bundled = new Map(fresh.events.map((event) => [event.id, event]));
  const next = structuredClone(state);
  next.events = next.events.map((event) => (
    event.isDemo === true && bundled.has(event.id) ? bundled.get(event.id) : event
  ));
  const existing = new Set(next.events.map((event) => event.id));
  fresh.events.forEach((event) => { if (!existing.has(event.id)) next.events.push(event); });
  next.settings = { ...next.settings, demoCatalogVersion: DEMO_CATALOG_VERSION, demoGeneratedOn: fresh.settings.demoGeneratedOn };
  if (!next.events.some((event) => event.id === next.activeEventId)) next.activeEventId = next.events[0]?.id || "";
  return next;
}
