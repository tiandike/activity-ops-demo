import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";

const root = dirname(fileURLToPath(import.meta.url));
const output = resolve(root, "dist");
const hash = (content) => createHash("sha256").update(content).digest("hex").slice(0, 12);

if (relative(root, output).startsWith("..") || output === root) {
  throw new Error("Refusing to build outside the project directory.");
}

// Finish compilation before replacing the last successful local output.
const target = ["chrome90", "safari14"];
const bundle = await build({
  absWorkingDir: root, entryPoints: ["src/app.js"],
  bundle: true, format: "esm", platform: "browser", target: "es2020",
  minify: true, charset: "utf8", write: false,
});
const css = await transform(await readFile(join(root, "styles.css"), "utf8"), {
  loader: "css", minify: true, charset: "utf8", target,
});
const vendor = await readFile(join(root, "node_modules/read-excel-file/bundle/read-excel-file.min.js"));
const vendorName = `read-excel-file-${hash(vendor)}.min.js`;
const app = bundle.outputFiles[0].text.replaceAll("../vendor/read-excel-file.min.js", `../vendor/${vendorName}`);
if (!app.includes(vendorName)) throw new Error("The optional Excel parser URL was not bundled.");
const appName = `app-${hash(app)}.js`;
const cssName = `styles-${hash(css.code)}.css`;
const assetVersion = hash(app + css.code + vendorName);
let html = await readFile(join(root, "index.html"), "utf8");
html = html
  .replace('href="./styles.css"', `href="./${cssName}"`)
  .replace('src="./src/app.js"', `src="./src/${appName}"`);
if (html.includes("node_modules") || html.includes("read-excel-file") || !html.includes(appName)) {
  throw new Error("The published HTML has an invalid entry or eagerly loads Excel.");
}

await rm(output, { recursive: true, force: true });
await mkdir(join(output, "src"), { recursive: true });
await mkdir(join(output, "vendor"), { recursive: true });
await writeFile(join(output, "index.html"), html);
await writeFile(join(output, cssName), css.code);
await writeFile(join(output, "src", appName), app);
await writeFile(join(output, "vendor", vendorName), vendor);
await cp(join(root, "_headers"), join(output, "_headers"));
await cp(join(root,"LICENSE"),join(output,"LICENSE.txt"));
await cp(join(root,"node_modules/read-excel-file/LICENSE"),join(output,"read-excel-file-LICENSE.txt"));

const manifest = {
  name: "企业家活动运营助手·场景演示版",
  version: "0.1.0",
  generatedAt: new Date().toISOString(),
  assetVersion,
  assets: { app: `src/${appName}`, styles: cssName, excel: `vendor/${vendorName}` },
  initialAssetBytes: Buffer.byteLength(app) + Buffer.byteLength(css.code),
  initialAssetRequests: 2,
  dataBoundary: "Browser-local storage only; fictional demo data; no external transmission.",
};

await writeFile(join(output, "build-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

console.log(JSON.stringify({ output, assetVersion, initialAssetBytes: manifest.initialAssetBytes, initialAssetRequests: 2 }));
