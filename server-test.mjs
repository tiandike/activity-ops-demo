import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(new URL(".", import.meta.url));
const child = spawn(process.execPath, ["server.mjs"], {
  cwd: directory,
  env: { ...process.env, PORT: "0" },
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});
let output = "";
try {
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("本机测试服务启动超时")), 10000);
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("exit", code => { clearTimeout(timer); reject(new Error(`本机服务提前退出：${code}`)); });
    child.stdout.on("data", data => {
      output += data;
      const found = output.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (found && Number(found[1]) > 0) { clearTimeout(timer); resolve(Number(found[1])); }
    });
  });
  const base = `http://127.0.0.1:${port}/`;
  const html = await fetch(base).then(response => response.text());
  const assets = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)]
    .map(match => match[1]).filter(path => !path.includes("://"));
  assert.ok(!assets.includes("./vendor/read-excel-file.min.js"), "浏览页面不应提前下载Excel组件");
  for (const path of assets) {
    const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200, `本机资源不可用：${path}`);
  }
  const appSource = await fetch(new URL("src/app.js", base)).then(response => response.text());
  const imports = [...appSource.matchAll(/from\s+"(\.\/[^"?]+\.js)"/g)].map(match => match[1]);
  assert.ok(imports.includes("./profile-card.js"), "信息卡布局模块必须作为真实资源可用");
  assert.ok(imports.includes("./excel-loader.js"), "按需Excel加载模块必须作为真实资源可用");
  for (const dependency of imports) {
    const response = await fetch(new URL(dependency, `${base}src/`));
    assert.equal(response.status, 200, `运行模块不可用：${dependency}`);
  }
  const response = await fetch(new URL("vendor/read-excel-file.min.js", base));
  const bundle = Buffer.from(await response.arrayBuffer());
  const installed = await readFile(new URL("node_modules/read-excel-file/bundle/read-excel-file.min.js", import.meta.url));
  assert.deepEqual(bundle, installed, "本机Excel组件必须与已安装的版本一致");
  assert.match(response.headers.get("content-type"), /javascript/);
  console.log(JSON.stringify({ localServer: true, assets: assets.length, modules: imports.length, excelBundleBytes: bundle.length, matchesInstalledBundle: true }));
} finally {
  child.kill();
  if (child.exitCode === null) await once(child, "exit");
}
