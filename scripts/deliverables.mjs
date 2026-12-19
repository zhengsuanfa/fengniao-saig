#!/usr/bin/env node
// 生成赛题交付物：两个场地的成品（提案 PDF、报价 Excel、物料清单与点位 CSV、点位图 SVG）、
// 印刷 PDF 包、验收进度表，以及每题的关键截图。
// 先运行 `npm run build && npm run serve:offline`，再运行 `npm run deliverables`。
// 用本机 Chrome 无头模式和一次性浏览器资料夹，结束即删除；全部是模拟数据，不连外网、不需要密钥。
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { unzipSync } from "three/addons/libs/fflate.module.js";

const BASE = process.env.BASE || "http://127.0.0.1:4316/";
const OUT = resolve(process.argv[2] || "docs/交付");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const MENTOR = resolve("docs/样例/PRISM-报价单-导师改5处.xlsx");
// PROJECTS=a.json,b.json：用真实链路（SAIG 识图、出图）生成后「保存项目」得到的项目文件出 #26 成品，
// 只重做 #26 的文件与截图（26-2～26-7），#27–#29 不动。服务需以 npm run serve 连真实模型启动，
// 提案文字由模型撰写；不传时沿用两个「数据模拟」示例项目，可离线运行。
const PROJECTS = (process.env.PROJECTS || "").split(",").map((v) => v.trim()).filter(Boolean).map((v) => resolve(v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = (...p) => {
  const d = join(OUT, ...p);
  mkdirSync(d, { recursive: true });
  return d;
};

const profile = mkdtempSync(join(tmpdir(), "fengniao-deliver-"));
const DL = join(profile, "downloads");
mkdirSync(DL);
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile,
  "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--force-color-profile=srgb",
  "--window-size=1440,900", "about:blank",
], { stdio: "ignore" });
// 浏览器路径不对时 spawn 会异步报错：记下来，在等待调试端口时给出提示，不让进程直接崩掉。
let launchError = null;
chrome.on("error", (e) => (launchError = e));
let cleaned = false;
async function cleanup() {
  if (cleaned) return;
  cleaned = true;
  try {
    ws?.close();
  } catch {}
  if (chrome.exitCode === null && !launchError) {
    chrome.kill();
    await Promise.race([once(chrome, "exit"), sleep(3000)]);
    if (chrome.exitCode === null) chrome.kill("SIGKILL");
  }
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => cleanup().finally(() => process.exit(130)));

let ws, session, seq = 0;
const pending = new Map(), handlers = new Set();
function send(method, params = {}, sessionId = session) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    // 单条命令最长 4 分钟（大幅面打印 PDF 较慢）；Chrome 中途退出时由 onclose 统一拒绝。
    const timer = setTimeout(() => pending.has(id) && (pending.delete(id), reject(Error(method + " 超时"))), 240000);
    pending.set(id, { resolve: (v) => (clearTimeout(timer), resolve(v)), reject: (e) => (clearTimeout(timer), reject(e)), method });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}
const listen = (fn) => (handlers.add(fn), () => handlers.delete(fn));

// 页面内共用的小工具：等待、切标签、取当前工具 iframe、按文字点按钮、填写输入框。
const H = `const wait=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=30000)=>{const t=Date.now();while(Date.now()-t<ms){const v=f();if(v)return v;await wait(150)}throw Error('等待超时：'+f)};
const tab=async t=>{const b=[...document.querySelectorAll('nav.workspace-tabs button')].find(b=>b.textContent.includes(t));if(!b)throw Error('没有标签 '+t);b.click();await wait(900)};
const frame=()=>[...document.querySelectorAll('iframe')].find(f=>!f.hidden&&f.offsetParent!==null);
const press=(root,text)=>{const b=[...root.querySelectorAll('button')].find(b=>!b.disabled&&b.offsetParent!==null&&b.textContent.trim().startsWith(text));if(!b)throw Error('没有按钮 '+text);b.click();return b};
const set=(w,el,v)=>{el.value=v;el.dispatchEvent(new w.Event('input',{bubbles:true}))};`;
async function js(body) {
  const r = await send("Runtime.evaluate", { expression: "(async()=>{" + H + body + "})()", awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function shot(name) {
  const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 82 });
  writeFileSync(join(dir("截图"), name + ".jpg"), Buffer.from(data, "base64"));
  console.log("截图", name);
}
async function viewport(width, height, mobile = false) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
}
// 触发一次下载并等它写完，按网页给的文件名存到目标文件夹。
function download(trigger, target, rename) {
  return new Promise((ok, fail) => {
    let guid, name;
    const timer = setTimeout(() => (off(), fail(Error("下载超时"))), 180000);
    const off = listen((m) => {
      if (m.method === "Browser.downloadWillBegin") ({ guid, suggestedFilename: name } = m.params);
      if (m.method === "Browser.downloadProgress" && m.params.guid === guid) {
        if (m.params.state === "canceled") (clearTimeout(timer), off(), fail(Error("下载被取消 " + name)));
        if (m.params.state === "completed") {
          clearTimeout(timer);
          off();
          const file = join(target, rename || name);
          copyFileSync(join(DL, guid), file);
          console.log("文件", file.slice(OUT.length + 1));
          ok(file);
        }
      }
    });
    Promise.resolve(trigger()).catch((e) => (clearTimeout(timer), off(), fail(e)));
  });
}
// 给当前工具 iframe 里的文件框放入本机文件（等同用户在选择框里选中这些文件）。
async function files(selector, paths) {
  const el = await send("Runtime.evaluate", {
    expression: "[...document.querySelectorAll('iframe')].find(f=>!f.hidden&&f.offsetParent!==null).contentDocument.querySelector(" + JSON.stringify(selector) + ")",
  });
  if (!el.result.objectId) throw Error("没有文件框 " + selector);
  await send("DOM.setFileInputFiles", { files: paths, objectId: el.result.objectId });
}
const exportMenu = (label) => js(`
  if(!document.querySelector('.menu.right'))press(document,'导出提案');
  await until(()=>document.querySelector('.menu.right'));
  press(document.querySelector('.menu.right'),${JSON.stringify(label)});`);

async function venue(name, short, primary) {
  const out = dir("26-方案", short);
  await js(`await tab('平面布局');`);
  await shot((primary ? "26-2" : "26-5") + " 平面布局与点位 · " + short);
  await js(`await tab('现场效果');await wait(1200);`);
  await shot((primary ? "26-3" : "26-6") + " 现场效果图（示意） · " + short);
  if (primary) {
    await js(`await tab('物料清单');`);
    await shot("26-4 物料清单与印刷件 · " + short);
  }
  for (const t of ["物料清单", "点位坐标"]) await download(() => exportMenu(t + " · CSV"), out);
  await download(() => exportMenu("原始点位图"), out);
  await download(() => exportMenu("功能分区图"), out);
  // 完整提案：打开预览后用 Chrome 的打印引擎直接出 PDF（与“导出 PDF”同一套打印样式）。
  await exportMenu("完整提案");
  // 连着模型时会先请 SAIG 撰写提案文字，最多等两分钟。
  await js(`await until(()=>document.querySelector('dialog.book-preview[open]'),150000);await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('.paper img')].map(i=>i.decode().catch(()=>{})));await wait(800);`);
  if (primary) await shot("26-7 完整提案预览 · " + short);
  const pdf = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
  writeFileSync(join(out, name + "-空间设计与活动执行提案.pdf"), Buffer.from(pdf.data, "base64"));
  console.log("文件", "提案 PDF · " + short);
  await js(`document.querySelector('dialog.book-preview[open]').close();await wait(300);`);
  await js(`await tab('报价与复核');await wait(1500);`);
  await download(() => js(`press(frame().contentDocument,'导出报价单');`), out);
}

// 从「项目」菜单打开一个项目文件，返回项目名。
async function importProject(file) {
  await js(`press(document.querySelector('header'),document.querySelector('header button.project').textContent.trim());
    await until(()=>document.querySelector('.menu.left'));`);
  const el = await send("Runtime.evaluate", { expression: "document.querySelector('.menu.left input[aria-label=\\'打开项目文件\\']')" });
  if (!el.result.objectId) throw Error("没有「打开项目文件」");
  await send("DOM.setFileInputFiles", { files: [file], objectId: el.result.objectId });
  return js(`await until(()=>[...document.querySelectorAll('.toast,[role=status]')].some(t=>/项目已载入|不是有效/.test(t.textContent)));
    if([...document.querySelectorAll('.toast,[role=status]')].some(t=>/不是有效/.test(t.textContent)))throw Error('项目文件无效');
    await wait(1200);return document.querySelector('header button.project').textContent.trim();`);
}
async function quote27() {
  const out = dir("27-报价复核");
  await js(`await tab('报价与复核');await wait(1500);`);
  await shot("27-1 项目报价 · 实时复核通过");
  await js(`const d=frame().contentDocument,w=frame().contentWindow;const s=d.querySelector('#quoteExamples');s.value='exercise';s.dispatchEvent(new w.Event('change'));await wait(1200);`);
  await shot("27-2 待复核报价 · 逐处定位错漏");
  // 导师在 Excel 里改了 5 处后导回（回到项目报价再导入）。
  await js(`const d=frame().contentDocument,w=frame().contentWindow;const s=d.querySelector('#quoteExamples');s.value='original';s.dispatchEvent(new w.Event('change'));await wait(1000);`);
  await files("#file", [MENTOR]);
  await js(`await until(()=>/已导入/.test(frame().contentDocument.body.innerText)&&frame().contentDocument.querySelectorAll('#report .issue').length);await wait(800);`);
  await shot("27-3 导入导师改过的 Excel · 5 处全部找出");
  const found = await js(`return [...frame().contentDocument.querySelectorAll('#report .issue')].map(x=>x.innerText.replace(/\\s+/g,' '))`);
  writeFileSync(join(out, "导师改5处-复核结果.txt"), found.join("\n") + "\n");
  await js(`const d=frame().contentDocument,w=frame().contentWindow;const s=d.querySelector('#quoteExamples');s.value='original';s.dispatchEvent(new w.Event('change'));await wait(1000);
    set(w,d.querySelector('#taxed'),'5952.00');set(w,d.querySelector('#words'),'人民币玖万玖仟贰佰圆正');await wait(800);`);
  await shot("27-4 原单税额与大写核对");
  await js(`const d=frame().contentDocument,w=frame().contentWindow;set(w,d.querySelector('#taxed'),'');set(w,d.querySelector('#words'),'');await wait(400);
    press(d,'核对基准');await wait(800);`);
  await shot("27-5 核对基准 · 点位清单与价格表");
  await js(`press(frame().contentDocument,'报价单');await wait(400);`);
}

async function inspection28() {
  const out = dir("28-现场验收");
  await js(`await tab('现场验收');await wait(1800);`);
  const operator = (name) => js(`const d=frame().contentDocument,w=frame().contentWindow;press(d,'项目设置');await until(()=>d.querySelector('#operator'));
    set(w,d.querySelector('#operator'),${JSON.stringify(name)});press(d.querySelector('dialog[open]'),'保存设置');await wait(600);
    for(const b of d.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);`);
  await operator("张师傅（搭建组）");
  await shot("28-1 按物料编号生成的验收点位");
  const example = (code) => js(`const d=frame().contentDocument;for(const b of d.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);
    press(d,'示例照片');await until(()=>d.querySelector('dialog[open] [data-act="useExample"]'));
    [...d.querySelectorAll('dialog[open] [data-act="useExample"]')].find(b=>b.textContent.includes(${JSON.stringify(code)})).click();
    await until(()=>d.querySelector('dialog[open]')&&/相似度/.test(d.querySelector('dialog[open]').innerText),20000);await wait(600);`);
  await example("A-01");
  await shot("28-2 空场照片 · 本机比对判为明显不符");
  await example("D-01");
  await shot("28-3 完工照片 · 待负责人复核");
  // 打卡人是张师傅；换成负责人李经理后再打开 D-01 确认完成，进度表里两人分开记录。
  await js(`for(const b of frame().contentDocument.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);`);
  await operator("李经理（项目负责人）");
  await js(`const d=frame().contentDocument;d.querySelector('article[data-id="D-01"] [data-act="detail"]').click();
    await until(()=>d.querySelector('dialog[open]')&&/D-01/.test(d.querySelector('dialog[open]').innerText));await wait(500);`);
  await js(`press(frame().contentDocument.querySelector('dialog[open]'),'确认完成');await wait(900);
    const d=frame().contentDocument;for(const b of d.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);press(d,'进度表');await wait(900);`);
  await js(`const d=frame().contentDocument;[...d.querySelectorAll('dialog[open] tbody tr')].find(r=>r.querySelector('td b')?.textContent==='D-01')?.scrollIntoView({block:'center'});await wait(400);`);
  await shot("28-4 施工进度表 · 打卡人与复核人分开记录");
  await download(() => js(`press(frame().contentDocument.querySelector('dialog[open]'),'导出 CSV');`), out);
  await js(`for(const b of frame().contentDocument.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);`);
}

// 手机扫码打卡：工作台开“仅接收照片”二维码，用条码识别读出手机链接，在手机尺寸的新标签里走三步打卡。
// 本机没有条码识别或局域网地址时，退回工作台的手机宽度视图。
async function phone28() {
  const name = "28-5 手机扫码打卡 · 三步上传到项目电脑";
  await js(`await tab('现场验收');await wait(1500);`);
  const photo = await js(`const d=frame().contentDocument;press(d,'示例照片');
    await until(()=>[...d.querySelectorAll('dialog[open] [data-act="useExample"]')].some(b=>b.textContent.includes('D-01')),20000);
    const src=[...d.querySelectorAll('dialog[open] .examples article')].find(a=>a.querySelector('[data-act="useExample"]').textContent.includes('D-01')).querySelector('img').src;
    for(const b of d.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);return src;`);
  const file = join(profile, "D-01.jpg");
  writeFileSync(file, Buffer.from(photo.split(",")[1], "base64"));
  const url = await js(`const d=frame().contentDocument;press(d,'手机扫码');
    await until(()=>d.querySelector('dialog[open] [data-act="manualPhone"]'));d.querySelector('dialog[open] [data-act="manualPhone"]').click();
    const img=await until(()=>d.querySelector('#mobileQR'),20000);await img.decode();
    if(!('BarcodeDetector' in window))return '';
    const [r]=await new BarcodeDetector({formats:['qr_code']}).detect(img);return r?.rawValue||'';`).catch(() => "");
  if (!/^http:\/\/[^/]+\/checkin#/.test(url)) {
    console.log("跳过手机页：读不到二维码链接，改用工作台手机宽度视图");
    await js(`for(const b of frame().contentDocument.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);`);
    await viewport(390, 844, true);
    await js(`await wait(1500);frame().contentWindow.scrollTo(0,0);`);
    await shot(name);
    await viewport(1440, 900);
    return;
  }
  const desk = session;
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }, null);
  ({ sessionId: session } = await send("Target.attachToTarget", { targetId, flatten: true }, null));
  try {
    await send("Page.enable");
    await send("Page.setInterceptFileChooserDialog", { enabled: true });
    await viewport(390, 844, true);
    await send("Page.navigate", { url });
    await js(`await until(()=>document.querySelectorAll('#list article').length,20000);
      const op=document.getElementById('operator');op.value='张师傅（搭建组）';op.dispatchEvent(new Event('input',{bubbles:true}));op.dispatchEvent(new Event('change',{bubbles:true}));
      [...document.querySelectorAll('#list article')].find(a=>a.querySelector('b').textContent==='D-01').querySelector('button.take').click();await wait(300);`);
    const { result } = await send("Runtime.evaluate", { expression: "document.getElementById('camera')" });
    await send("DOM.setFileInputFiles", { files: [file], objectId: result.objectId });
    await js(`await until(()=>document.getElementById('notice').dataset.state==='saved'&&!/正在/.test(document.getElementById('notice').innerText),30000);await wait(1200);scrollTo(0,0);await wait(300);`);
    await shot(name);
  } finally {
    await send("Target.closeTarget", { targetId }, null).catch(() => {});
    session = desk;
  }
  await js(`await wait(800);for(const b of frame().contentDocument.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);`);
}

async function print29(short, primary) {
  const out = dir("29-印刷出件", short);
  await js(`await tab('印刷出件');await wait(1500);const d=frame().contentDocument;
    if([...d.querySelectorAll('button')].some(b=>b.textContent.trim()==='生成示例稿'))press(d,'生成示例稿');
    await until(()=>/可批量出件|请先修复/.test(d.querySelector('#result')?.textContent||''),120000);await wait(600);`);
  if (primary) {
    // 赛题素材：先把 10 个示例设计稿（以物料编号命名）和尺寸表存成文件，
    // 再按“导入尺寸表 → 导入设计稿”从这些文件重新载入，后面的预检和 PDF 都来自这份输入。
    const src = await download(() => js(`press(frame().contentDocument,'打包源稿');`), out);
    const input = dir("29-印刷出件", short, "输入 · 设计稿与尺寸表");
    const names = [];
    for (const [n, bytes] of Object.entries(unzipSync(readFileSync(src)))) (writeFileSync(join(input, n), bytes), names.push(n));
    rmSync(src);
    await js(`press(frame().contentDocument,'尺寸表');await until(()=>frame().contentDocument.querySelector('#sizeFile'));`);
    await files("#sizeFile", [join(input, "尺寸表.csv")]);
    await js(`const d=frame().contentDocument;await until(()=>/^\ufeff?"?物料编号/.test(d.querySelector('#table').value)&&/D-01-P1/.test(d.querySelector('#table').value));
      press(d.querySelector('dialog[open]'),'校验并导入');await until(()=>!d.querySelector('dialog[open]'));await wait(600);`);
    await files("#designs", names.filter((n) => n.endsWith(".jpg")).map((n) => join(input, n)));
    await js(`const d=frame().contentDocument;await until(()=>/已在本机载入 10 份/.test(d.body.innerText),60000);
      await until(()=>/可批量出件|请先修复/.test(d.querySelector('#result')?.textContent||''),120000);await wait(800);`);
    console.log("导入", names.length, "个输入文件 · " + short);
  }
  if (primary) {
    await shot("29-1 印刷清单 · 按材质预检");
    await js(`const d=frame().contentDocument;const tr=[...d.querySelectorAll('tr[data-index]')].find(r=>r.innerText.includes('D-01-P1'));tr.click();await wait(1200);`);
    await shot("29-2 D-01-P1 合影墙 · 出血与裁切预览");
    await js(`press(frame().contentDocument,'尺寸表');await wait(900);`);
    await shot("29-3 尺寸表 · 30–5000 mm 与分块");
    await js(`for(const b of frame().contentDocument.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);`);
  }
  await download(() => js(`press(frame().contentDocument,'下载尺寸表');`), out);
  const zip = await download(() => js(`press(frame().contentDocument,'生成 PDF 包');`), out);
  const pdfs = unzipSync(readFileSync(zip));
  for (const [n, bytes] of Object.entries(pdfs)) writeFileSync(join(out, n), bytes);
  rmSync(zip);
  console.log("解压", Object.keys(pdfs).length, "份 PDF · " + short);
  if (primary) {
    await js(`await until(()=>/已生成/.test(frame().contentDocument.querySelector('#result').textContent));`);
    await shot("29-4 批量出件完成 · 按编号命名");
    await js(`press(frame().contentDocument,'印前规则');await until(()=>frame().contentDocument.querySelector('dialog[open]'));await wait(600);`);
    await shot("29-5 印前规则 · 出血与分辨率按材质");
    await js(`for(const b of frame().contentDocument.querySelectorAll('dialog[open] [data-act="close"]'))b.click();await wait(300);`);
  }
}

try {
  let port, path;
  for (let i = 0; i < 150 && !port && !launchError; i++) {
    await sleep(100);
    try {
      [port, path] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n");
    } catch {}
  }
  if (!port || launchError) throw Error("Chrome 没有启动，请设置 CHROME 为浏览器路径（" + CHROME + "）");
  ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((ok, fail) => ((ws.onopen = ok), (ws.onerror = () => fail(Error("连不上 Chrome")))));
  ws.onclose = () => {
    for (const p of pending.values()) p.reject(Error("Chrome 连接已断开（" + p.method + "）"));
    pending.clear();
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.reject(Error(p.method + "：" + m.error.message)) : p.resolve(m.result);
    } else
      handlers.forEach((f) => {
        try {
          f(m);
        } catch (err) {
          console.error(err);
        }
      });
  };
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }, null);
  ({ sessionId: session } = await send("Target.attachToTarget", { targetId, flatten: true }, null));
  await send("Page.enable");
  await send("Runtime.enable");
  // 导入尺寸表时网页会确认“替换清单并清空旧稿”，这里是脚本自己的模拟数据，直接确认。
  listen((m) => {
    if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true }, m.sessionId).catch(() => {});
  });
  await send("Browser.setDownloadBehavior", { behavior: "allowAndName", downloadPath: DL, eventsEnabled: true }, null);
  await viewport(1440, 900);
  const open = async (url) => {
    const nav = await send("Page.navigate", { url });
    if (nav.errorText) throw Error(nav.errorText);
    await js(`await until(()=>document.readyState==='complete');await wait(1500);`);
  };
  try {
    await open(BASE);
  } catch {
    throw Error("打不开 " + BASE + "，请先运行 npm run serve:offline");
  }
  await js(`await until(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='数据模拟');return b&&b.offsetParent!==null&&![...document.querySelectorAll('button')].some(b=>b.textContent.trim().startsWith('跳过')&&b.offsetParent!==null)},30000);await wait(1500);`);
  await shot("26-1 对话首页 · 上传场地照片、平面图并说需求");
  await js(`press(document,'数据模拟');await until(()=>document.querySelector('nav.workspace-tabs'));await wait(1200);`);

  if (PROJECTS.length) {
    for (const [i, file] of PROJECTS.entries()) {
      const name = await importProject(file);
      await venue(name, "ABCDEFGH"[i] + "-" + name.replace(/[\\/:*?"<>|·\s]+/g, ""), i === 0);
    }
    console.log("完成（#26 真实项目）：" + OUT);
  } else {
  const A = "PRISM · 新品发布会", B = "树下见 · 草坪读书会";
  await venue(A, "A-PRISM新品发布会", true);
  await quote27();
  await inspection28();
  await print29("A-PRISM新品发布会", true);
  await js(`await tab('闭环总览');await wait(1200);`);
  await shot("00 闭环总览 · 方案→报价→验收→印刷");
  await phone28();

  await js(`press(document.querySelector('header'),'PRISM');await wait(400);press(document.querySelector('.menu'),'树下见');await wait(1500);`);
  await venue(B, "B-草坪读书会", false);
  // 赛题要 10 份成品 PDF：默认只出 PRISM 一套；ALL=1 时草坪读书会也出一套。
  if (process.env.ALL) await print29("B-草坪读书会", false);
  console.log("完成：" + OUT);
  }
} finally {
  await cleanup();
}
