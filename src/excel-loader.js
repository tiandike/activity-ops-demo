let readerPromise;

// The spreadsheet parser is optional: browsing and CSV import never wait for it.
export function loadExcelReader() {
  if (typeof window.readXlsxFile === "function") return Promise.resolve(window.readXlsxFile);
  if (readerPromise) return readerPromise;

  readerPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      readerPromise = undefined;
      reject(new Error("Excel 组件下载失败，请检查网络后重新选择文件；也可另存为 UTF-8 CSV 导入"));
    };
    const timer = setTimeout(fail, 15000);
    script.async = true;
    script.src = new URL("../vendor/read-excel-file.min.js", import.meta.url).href;
    script.onerror = fail;
    script.onload = () => {
      if (typeof window.readXlsxFile !== "function") return fail();
      clearTimeout(timer);
      resolve(window.readXlsxFile);
    };
    document.head.append(script);
  });
  return readerPromise;
}
