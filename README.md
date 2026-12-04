# 企业家活动运营助手

使用虚构活动和人物，演示“名单导入 → 到场管理 → 访谈原文核实 → 跟进任务 → 复盘与导出”的浏览器工作流。个人学习与求职演示，使用 AI 工具辅助实现；非老板邦或其他企业的官方产品，无实际客户交付、成交或增效承诺。

[打开在线演示](https://tiandike-project-demos.pages.dev/portfolio-projects-20261202/activity/)

![活动总览，全部为虚构示例](docs/overview.jpg)

截图保留于 2026 年 11 月，展示虚构数据。在线部署与源码可分别更新，公开入口截至 2026-12-04 已做桌面访问核验，不等于所有手机网络均已验收。

## 本地运行

需要 Node.js 22 或更新版本、npm。

```sh
npm ci
npm start
```

打开 http://127.0.0.1:4173/ 。第一次打开会生成内置虚构示例。Excel 解析依赖仅在导入 XLSX 时加载；CSV 和普通浏览不需要下载它。

## 核心实现

- `src/data.js`：初始演示、数据结构与浏览器存储。
- `src/analysis.js`：从原文提取线索、证据与匹配候选，本地规则，无外部模型调用。
- `src/roster-import.js`：名单校验、重复识别、写入前复核。
- `src/profile-card.js`：已确认档案的信息卡布局。
- `src/app.js`：操作界面、人工确认、任务与备份恢复。

## 验证与构建

```sh
npm run check
npm test
npm run test:server
npm run test:manual-kit
npm run build
```

发布目录为 `dist/`，可以放在静态托管平台。

人工复核：导入提供的合成 CSV，核对重复与异常；确认到场后查看供需原文；人工核实前不能把候选当作成果；导出 JSON，在独立浏览器恢复后比对记录数量和状态。

## 数据与范围

数据只保存在访问者当前浏览器的 localStorage，不跨设备同步。备份可能含使用者自行录入的资料，应自行保管；不提供服务器账号、真实企业资料或生产数据库。

没有自动录音转写、微信群读取、真实 CRM 集成。导出和已完成任务均不等于实际合作成果。

## 许可

本仓库自有源码使用 MIT。Excel 解析使用 `read-excel-file`（MIT），通过 npm 安装，构建时附带其完整许可；构建工具 esbuild 使用 MIT。
