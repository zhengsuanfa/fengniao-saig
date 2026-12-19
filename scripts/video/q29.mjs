// #29 设计稿一键出印刷文件 · 演示视频（评委评分表 7 段，4 分钟内）
//   node scripts/video/q29.mjs              豆包语音合成 3.0 配音，输出 提交视频/29-演示视频.mp4
//   node scripts/video/q29.mjs --preview    系统语音预览，输出 提交视频/预览/
// 真实服务端 + 真实 Chrome 点击；10 个 PDF 下载下来逐个解析成品框、出血框、标注，和尺寸表对照，不一致就中止，不出片。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openStudio, sleep, ROOT } from './studio.mjs';
import { createTTS } from './tts.mjs';
import { codePage, listSlide } from './pages.mjs';
import { unzipSync, strFromU8 } from 'three/addons/libs/fflate.module.js';
import { PREVIEW, must, loadEnv, lineOf, gitSync, testCount, startServer, folderSlide, titleOf, gitSlide, aiSlide, finish, outPath, workDir, REPO, soft, degraded } from './fengniao.mjs';

const NO = '29';
const WORK = workDir(NO);
const OUT = outPath(NO);
fs.mkdirSync(WORK, { recursive: true });

const Q = {
  no: '29', title: '设计稿一键出印刷文件', level: 'B', score: 60,
  bg: '设计稿转印刷文件，要加出血、改尺寸、标材质，很费人。导入尺寸表和按编号命名的设计稿，一键出 10 个可印的 PDF。',
  reqs: ['输入设计稿和尺寸表', '自动出带出血、裁切线、材质标注的 PDF', '按物料编号命名文件'],
  criteria: [['10 个文件尺寸和出血正确', 40], ['标注和命名正确', 25], ['说明完整', 20], ['图片分辨率够印', 15]],
  red: ['设计稿不外传']
};
const SCORE = { size: ['10 个文件尺寸和出血正确', 40], name: ['标注和命名正确', 25], ppi: ['图片分辨率够印', 15], doc: ['说明完整', 20] };

const git = gitSync();
const T = testCount();
const testsOk = T.pass > 0 && T.fail === 0;
const N = {
  p1: '这是蜂鸟工作台，参赛第 29 题：设计稿一键出印刷文件。',
  p2: '设计稿转印刷文件，要加出血、改尺寸、标材质。我们导入尺寸表和按编号命名的设计稿，一键出 10 个能直接送印的 PDF。',
  f1: '这是本地项目目录。前端是 src 目录的 React 工作台，印刷出件工具就是 {src/print29.html|src 下的 print29 点 html}。',
  f2: '后端在 server 和 api 目录，Node.js 服务，只负责调用大模型和手机打卡中转，不接收设计稿。',
  f3: '印刷清单来自共享计算模块：{printItems.js|print items 点 js} 按方案物料生成，浏览器和服务端加载同一份。',
  f4: '项目不用数据库，出件状态存在浏览器本机；启动只要一条 {npm start|npm start}。',
  c1: '再看代码。印刷清单由 {printItems.js|print items} 按方案生成：编号是所属物料编号加 P 序号，比如 D-01-P1 合影墙画面。',
  c2: '前端关键函数是 print29 里的 pdf：在浏览器里直接写 PDF，成品框 TrimBox、出血框 BleedBox、裁切线和材质标注都写进文件。',
  c3: '这一题不经过后端：设计稿只在浏览器里读入和生成，没有上传接口，这是本题的红线。',
  g1: '代码用 Git 管理，这是本地的 git log，最新提交 {' + git.short + '|在这里}。',
  g2: '{GitHub 公开仓库 main 分支的最新提交也是 ' + git.short + '，和本地一致。|GitHub 公开仓库 main 分支的最新提交，和本地是同一个编号。}',
  m1: '下面是完整演示。真实服务端，模拟项目 PRISM 新品发布会，进入「印刷出件」。清单 10 件，示例设计稿已按编号载入。',
  r1a: '评分点一，尺寸和出血。每件都有成品尺寸、出血和材质：4 × 2.5 米的合影墙喷绘出血 20 毫米，写真和板材 5 毫米，纸品 3 毫米。',
  r1b: '点开 D-01-P1 合影墙画面，预览里外框是出血线，里面是成品框，四角是裁切线。',
  r2a: '评分点二，分辨率够印。门槛按材质：喷绘 40 PPI，写真和板材 72，纸品 300，每件都算出实际 PPI。',
  r2b: '换一张低清稿试试：D-01-P1 立刻判“分辨率不足”，并写出至少要多少像素；这时一键出件会停在这一件。',
  r2c: '换回原稿，10 件全部通过预检。',
  r3a: '评分点三，一键出件：点「生成 PDF 包」，10 个 PDF 在浏览器里生成，打成一个压缩包。',
  r3b: '录制脚本把 10 个 PDF 逐个拆开，读出成品框和出血框，和尺寸表逐件对照：全部一致。',
  r3c: '文件按物料编号命名，比如 D-01-P1.pdf；每个文件里都印着编号、名称、成品尺寸、出血和材质，还有裁切线。',
  r4a: '评分点四，说明完整：「印前规则」写清出血、分辨率门槛和命名规则，尺寸表也能一键下载给印刷厂。',
  h1: '亮点：清单直接来自方案，编号和报价、验收一致；30 到 5000 毫米都能出；PDF 在浏览器里生成，设计稿不出本机。',
  ai1: 'AI 使用声明：出件、预检和 PDF 生成全部是确定性代码，不调用大模型；SAIG 的千问 4 max 只用在 26 题识图出方案和 28 题照片核对。配音用豆包语音合成 3.0。',
  ai2: testsOk ? `本项目在 Claude Code 辅助下开发，经过 ${T.pass} 项自动化测试。谢谢评委。` : '本项目在 Claude Code 辅助下开发，由团队审阅。谢谢评委。'
};

if (PREVIEW && git.remote !== git.head) console.warn(`⚠ 预览：本地 ${git.short} ≠ GitHub main ${git.remote.slice(0, 7)}（正式录制会中止）`);
else must(git.remote && git.remote === git.head, `本地最新提交 ${git.short} = GitHub 公开仓库 main 的最新提交（git ls-remote）`);
soft(testsOk, `自动化测试 ${T.pass} 项全部通过`);

const env = loadEnv();
const tts = createTTS({ preview: PREVIEW, cacheDir: path.join(WORK, 'tts'), env });
console.log(`配音：${tts.provider}${tts.api ? ' ' + tts.api : ''}（${tts.voice}）`);
await tts.prepare(Object.values(N));

const srv = await startServer({ port: 4329, offline: true });
const base = srv.base;

const FE = 'src/print29.html', CORE = 'src/printItems.js';
const feA = lineOf(FE, 'async function pdf(r){'), feMarks = lineOf(FE, 'for(const [a,b,c,d] of marks)', feA), feLabel = lineOf(FE, 'cmd+=font.line(line[0]', feA), feBox = lineOf(FE, "/TrimBox '+box(trim)", feA);
const coA = lineOf(CORE, '// 印刷件随方案生成'), coId = lineOf(CORE, '-P', coA + 3);
const slides = {
  title: titleOf(Q),
  folder: folderSlide(),
  code: codePage({
    root: ROOT, title: '#29 一键出件怎么走：方案物料 → 印刷清单 → 浏览器内生成 PDF',
    chain: [
      { t: '方案物料', sub: 'D-01 合影墙 …' },
      { t: 'printItems.js', sub: '编号 = 物料 + P 序号', pane: 1, lines: [coId] },
      { t: '尺寸表 + 设计稿', sub: '按编号匹配、按材质预检' },
      { t: 'print29 · pdf()', sub: '裁切线 + 标注', pane: 0, lines: [feMarks, feLabel] },
      { t: 'TrimBox / BleedBox', sub: '成品框与出血框', pane: 0, lines: [feBox] }
    ],
    panes: [
      { file: FE, from: feA, to: feBox + 1, label: '前端关键函数 pdf()', sub: '设计稿 → 带出血、裁切线、材质标注的 PDF，全部在浏览器里完成', marks: [feMarks, feLabel, feBox] },
      { file: CORE, from: coA, to: coA + 24, label: '共享计算：印刷清单', sub: '按方案物料生成，编号挂在所属物料下', marks: [coId] }
    ],
    note: '#29 不经过后端：设计稿只在浏览器读入并生成 PDF，没有上传接口（红线：设计稿不外传）'
  }),
  git: gitSlide(),
  highlight: listSlide({
    kicker: '6 · 突出亮点', title: '印刷出件的亮点', mascot: 'tt-cheer',
    items: [
      ['清单来自方案', '印刷件随方案物料生成，编号 D-01-P1 与报价、现场验收同一套', '一码贯通'],
      ['按材质定规则', '喷绘出血 20 mm、40 PPI；写真板材 72 PPI；纸品 300 PPI，不够就拦下', '预检'],
      ['30–5000 mm 都能出', '大幅面合影墙 4 × 2.5 m 也是一页 PDF，成品框、出血框写进文件', 'PDF 1.7'],
      ['设计稿不出本机', 'PDF 和压缩包在浏览器里生成，后端没有接收设计稿的接口', '红线']
    ],
    foot: '10 份 PDF 由录制脚本逐个解析核对 · 交付件见 docs/交付/29-印刷出件'
  }),
  ai: aiSlide([['AI 辅助开发声明', `代码、文档与本视频脚本在 Claude Code（Anthropic）辅助下完成，由团队审阅${testsOk ? `，经 ${T.pass} 项自动化测试` : ''}`, '声明']])
};

// 解析一个 PDF：成品框、出血框（pt）、标注（Info /Subject，UTF-16）、裁切线条数
function readPdf(bytes) {
  const s = Buffer.from(bytes).toString('latin1');
  const box = (k) => (s.match(new RegExp('/' + k + ' \\[([^\\]]+)\\]')) || [])[1]?.trim().split(/\s+/).map(Number);
  const hex = (s.match(/\/Subject <FEFF([0-9A-Fa-f]*)>/) || [])[1] || '';
  let subject = ''; for (let i = 0; i + 3 < hex.length; i += 4) subject += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
  return { trim: box('TrimBox'), bleed: box('BleedBox'), subject, marks: (s.match(/ m [\d.]+ [\d.]+ l S/g) || []).length };
}
const PT = 72 / 25.4;
const pdfSlide = (rows) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
html,body{margin:0;width:1920px;height:1080px;overflow:hidden;font-family:"PingFang SC",system-ui,sans-serif;background:linear-gradient(180deg,#DDE8FD,#EEF3FE);color:#15172A}
.s{position:absolute;left:0;top:0;width:1920px;height:960px;padding:40px 70px}
h1{margin:0 0 6px;font-size:42px}p{margin:0 0 18px;font-size:21px;color:#3A3F52}
table{width:100%;border-collapse:separate;border-spacing:0;background:rgba(255,255,255,.85);border-radius:18px;overflow:hidden;box-shadow:0 14px 36px rgba(70,110,190,.13);font-size:20px}
th{background:#2F78FA;color:#fff;text-align:left;padding:10px 16px;font-size:18px}td{padding:9px 16px;border-top:1px solid #E3EAF7;font-variant-numeric:tabular-nums}
td code{font:700 19px "SF Mono",Menlo,monospace;color:#2B5FD9}.ok{color:#1F9D5B;font-weight:800}small{color:#6B7183}
</style></head><body><div class="s"><h1>10 个 PDF 逐个解析 · 与尺寸表对照</h1><p>成品框 TrimBox、出血框 BleedBox 从 PDF 文件里读出，换算成毫米；标注读自文件信息；全部由录制脚本核对</p>
<table id="pdfs"><tr><th>文件名</th><th>尺寸表 · 成品 / 出血</th><th>PDF 成品框</th><th>PDF 出血框</th><th>裁切线</th><th>标注（材质）</th><th>结果</th></tr>
${rows.map((r) => `<tr><td><code>${r.file}</code></td><td>${r.w} × ${r.h} mm / ${r.b} mm</td><td>${r.tw} × ${r.th} mm</td><td>${r.bw} × ${r.bh} mm</td><td>${r.marks} 条</td><td><small>${r.mat}</small></td><td class="ok">✓ 一致</td></tr>`).join('')}
</table></div></body></html>`;

// 先在本机准备一张低清稿（用来演示分辨率拦截），从示例稿缩小得到
const LOW = path.join(WORK, 'low', 'D-01-P1.jpg');
const st = await openStudio({ base, workDir: WORK, tts, slides, unframe: ['https://github.com/**', base + '/'], label: '蜂鸟 · 第 29 题' });
st.page.on('dialog', (d) => d.accept());
const apiCalls = [];
st.page.on('request', (r) => { if (r.url().startsWith(base + '/api')) apiCalls.push({ what: r.method() + ' ' + r.url().slice(base.length), frame: r.frame()?.url() || '', size: (r.postDataBuffer() || Buffer.alloc(0)).length }); });
let ok = false;
try {
  await st.start();
  // ── 1 产品介绍 ──
  await st.chapter('1 · 产品介绍');
  await st.scene('a', '/__video/title.html');
  const appReady = (async () => {
    const app = await st.load('b', '/');
    await app.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '数据模拟' && b.offsetParent), null, { timeout: 30000 });
    const skip = app.getByRole('button', { name: /^跳过/ });
    if (await skip.isVisible().catch(() => false)) await skip.dispatchEvent('click');
    await app.getByRole('button', { name: '数据模拟', exact: true }).dispatchEvent('click');
    await app.locator('nav.workspace-tabs button', { hasText: '印刷出件' }).dispatchEvent('click');
    return app;
  })();
  appReady.catch(() => {}); // 出错时在下面 await 处抛出，走 finally 收尾
  await st.sayAll([N.p1, N.p2]);

  // ── 2 本地文件夹 ──
  await st.chapter('2 · 本地文件夹：前端、后端、共享计算、本机存储');
  const fold = await st.scene('a', '/__video/folder.html');
  await sleep(500);
  const focus = (g) => fold.evaluate((x) => window.focusGroup(x), g);
  await focus('fe'); await st.say(N.f1);
  await focus('be'); await st.say(N.f2);
  await focus('core'); await st.say(N.f3);
  await focus('db'); const sf4 = st.say(N.f4); await sleep(2600); await focus('start'); await sf4;
  await focus(null);
  st.load('c', REPO).then(() => st.fit('c', true));

  // ── 3 前后端代码 ──
  await st.chapter('3 · 前后端代码：PDF 怎么生成');
  const code = await st.scene('a', '/__video/code.html');
  await sleep(400);
  const step = (i) => code.evaluate((x) => window.step(x), i);
  await step(0); await sleep(500); await step(1); await st.say(N.c1);
  await step(2); await sleep(600); await step(3); const sc2 = st.say(N.c2); await sleep(3000); await step(4); await sc2;
  const sc3 = st.say(N.c3); await sleep(1200); await st.ring(code.locator('#note')); await sc3;
  await st.unring();

  // ── 4 Git 与 GitHub ──
  await st.chapter('4 · Git 与 GitHub：本地提交 = 公开仓库');
  const gitp = await st.scene('a', '/__video/git.html');
  await sleep(400);
  await st.ring(gitp.locator('#headHash'));
  await st.say(N.g1);
  await st.unring();
  const gh = await st.frameOf('c');
  await gh.waitForLoadState('domcontentloaded');
  await st.fit('c', true);
  await st.show('c');
  const hashOnGh = gh.getByText(git.short, { exact: true }).first();
  await hashOnGh.waitFor({ timeout: 30000 });
  must(await hashOnGh.isVisible(), `GitHub 公开仓库页面显示最新提交 ${git.short}`);
  const hb = await st.sceneBox(hashOnGh);
  await st.zoom({ x: hb.x - 560, y: hb.y - 220, w: 1100, h: 460 });
  await st.ring(hashOnGh);
  await st.say(N.g2);
  await st.unring();

  // ── 5 完整产品演示 ──
  await st.chapter('5 · 完整演示：印刷出件');
  const app = await appReady;
  const tool = async () => {
    for (let i = 0; i < 100; i++) {
      const el = (await app.evaluateHandle(() => [...document.querySelectorAll('iframe')].find((f) => !f.hidden && f.offsetParent !== null) || null)).asElement();
      if (el) { const f = await el.contentFrame(); if (f && await f.$('#result')) return f; }
      await sleep(150);
    }
    throw new Error('印刷工具没有打开');
  };
  const p = await tool();
  await p.waitForFunction(() => /可批量出件|请先修复/.test(document.getElementById('result')?.textContent || ''), null, { timeout: 120000 });
  // 先在后台把原始示例稿打包存下来（换低清稿后用它换回），再做一张低清稿
  const srcDl = st.page.waitForEvent('download', { timeout: 60000 });
  await p.getByRole('button', { name: '打包源稿' }).dispatchEvent('click');
  const srcZip = path.join(WORK, 'source.zip');
  await (await srcDl).saveAs(srcZip);
  const src = unzipSync(fs.readFileSync(srcZip));
  const ORIG = path.join(WORK, 'orig', 'D-01-P1.jpg');
  fs.mkdirSync(path.dirname(ORIG), { recursive: true }); fs.mkdirSync(path.dirname(LOW), { recursive: true });
  fs.writeFileSync(ORIG, src['D-01-P1.jpg']);
  execFileSync('sips', ['-Z', '320', ORIG, '--out', LOW], { stdio: 'ignore' });
  const table = strFromU8(src['尺寸表.csv']).replace(/^\ufeff/, '').trim().split(/\r?\n/).map((l) => l.split(',').map((c) => c.replace(/^"|"$/g, '')));
  const head = table.shift();
  must(table.length === 10 && Object.keys(src).filter((n) => /\.jpg$/.test(n)).length === 10, `输入：尺寸表 ${table.length} 行 + 10 张按编号命名的设计稿`);
  await st.fit('b', true);
  await st.show('b');
  const rows = p.locator('tr[data-index]');
  const passN = async () => Number(((await p.locator('body').innerText()).match(/通过预检\s*(\d+)\s*件/) || [])[1]);
  must(await rows.count() === 10 && (await passN()) === 10, '印刷清单 10 件，通过预检 10 件');
  await st.say(N.m1);

  // 评分点一：尺寸和出血
  await st.chapter('5 · 完整演示 · 尺寸和出血');
  st.score(...SCORE.size);
  await st.ring(p.locator('table').first());
  await st.say(N.r1a);
  await st.unring();
  const d01 = rows.filter({ hasText: 'D-01-P1' }).first();
  const sr1b = st.say(N.r1b);
  await st.click(d01);
  await sleep(900);
  must(/D-01-P1\.pdf/.test(await p.locator('#proof').innerText()), '预览 D-01-P1.pdf：成品框、出血线、裁切线');
  await st.ring(p.locator('#proof'));
  await sr1b;
  await st.unring();

  // 评分点二：分辨率
  await st.chapter('5 · 完整演示 · 分辨率够印');
  st.score(...SCORE.ppi);
  const gate = p.getByText(/按材质 40 \/ 72 \/ 300/).first();
  await st.ring(gate);
  await st.say(N.r2a);
  await st.unring();
  const sr2b = st.say(N.r2b);
  const ch1 = st.page.waitForEvent('filechooser', { timeout: 15000 });
  await st.click(p.getByRole('button', { name: '替换稿件' }));
  await (await ch1).setFiles(LOW);
  await p.waitForFunction(() => /分辨率不足/.test(document.body.innerText), null, { timeout: 15000 });
  const reason = (await p.locator('body').innerText()).match(/分辨率不足[^\n]*/)[0];
  must((await passN()) === 9, `低清稿被拦下（通过预检 9 件）：${reason}`);
  await st.ring(d01);
  await sr2b;
  await st.unring();
  const sr2c = st.say(N.r2c);
  const ch2 = st.page.waitForEvent('filechooser', { timeout: 15000 });
  await st.click(p.getByRole('button', { name: '替换稿件' }));
  await (await ch2).setFiles(ORIG);
  await p.waitForFunction(() => /通过预检\s*10\s*件/.test(document.body.innerText), null, { timeout: 15000 });
  must(true, '换回原稿：10 件全部通过预检');
  await st.ring(p.locator('#result'));
  await sr2c;
  await st.unring();

  // 评分点三：一键出件 + 逐个核对
  await st.chapter('5 · 完整演示 · 一键出 10 个 PDF');
  st.score(...SCORE.name);
  const sr3a = st.say(N.r3a);
  const dl = st.page.waitForEvent('download', { timeout: 180000 });
  await st.click(p.getByRole('button', { name: '生成 PDF 包' }));
  const zipFile = path.join(WORK, 'pdfs.zip');
  const d = await dl;
  await d.saveAs(zipFile);
  await p.waitForFunction(() => /已生成 10 个 PDF/.test(document.getElementById('result').textContent), null, { timeout: 60000 });
  must(/^蜂鸟印刷-10份PDF\.zip$/.test(d.suggestedFilename()), '下载：蜂鸟印刷-10份PDF.zip（已生成 10 个 PDF）');
  await st.ring(p.locator('#result'));
  await sr3a;
  await st.unring();
  const pdfs = unzipSync(fs.readFileSync(zipFile));
  const col = (k) => head.findIndex((h) => h.includes(k));
  const [cId, cW, cH, cB, cMat] = [col('编号'), col('宽'), col('高'), col('出血'), col('材质')];
  const out = [];
  for (const r of table) {
    const id = r[cId], w = Number(r[cW]), h = Number(r[cH]), b = Number(r[cB]), mat = r[cMat];
    const file = id + '.pdf';
    must(pdfs[file], `${file}：按物料编号命名`);
    const x = readPdf(pdfs[file]);
    const tw = (x.trim[2] - x.trim[0]) / PT, th = (x.trim[3] - x.trim[1]) / PT, bw = (x.bleed[2] - x.bleed[0]) / PT, bh = (x.bleed[3] - x.bleed[1]) / PT;
    const near = (a, z) => Math.abs(a - z) < 0.1;
    must(near(tw, w) && near(th, h) && near(bw, w + 2 * b) && near(bh, h + 2 * b) && x.marks >= 8 && x.subject.includes(id) && x.subject.includes(mat), `${file}：成品 ${w}×${h} mm、出血 ${b} mm、裁切线 ${x.marks} 条、标注含编号与「${mat}」`);
    out.push({ file, w, h, b, mat, marks: x.marks, tw: tw.toFixed(1), th: th.toFixed(1), bw: bw.toFixed(1), bh: bh.toFixed(1) });
  }
  must(Object.keys(pdfs).length === 10, '压缩包里正好 10 个 PDF');
  slides.pdfs = pdfSlide(out);
  await st.scene('a', '/__video/pdfs.html');
  await st.say(N.r3b);
  await st.ring((await st.frameOf('a')).locator('tr').nth(1));
  await st.say(N.r3c);
  await st.unring();
  const fromTool = apiCalls.filter((c) => /srcdoc|print29/.test(c.frame) || c.size > 50 * 1024);
  console.log('  工作台自身的 /api 请求（不含设计稿）：' + (apiCalls.map((c) => `${c.what} ${c.size}B`).join('，') || '无'));
  must(fromTool.length === 0, `印刷工具没有发出任何 /api 请求，也没有大体积上传：设计稿和 PDF 不出本机`);

  // 评分点四：说明
  await st.chapter('5 · 完整演示 · 印前规则与尺寸表');
  await st.show('b');
  st.score(...SCORE.doc);
  const sr4 = st.say(N.r4a);
  await st.click(p.getByRole('button', { name: '印前规则' }));
  await sleep(600);
  must(await p.locator('dialog[open]').count() === 1 && /出血/.test(await p.locator('dialog[open]').innerText()), '印前规则：出血、分辨率门槛、命名');
  await st.ring(p.locator('dialog[open]'));
  await sr4;
  await st.unring();
  await p.locator('dialog[open] [data-act="close"]').first().dispatchEvent('click').catch(() => {});
  await st.hideCursor();

  // ── 6 突出亮点 ──
  await st.chapter('6 · 突出亮点');
  await st.scene('a', '/__video/highlight.html');
  await st.say(N.h1);

  // ── 7 AI 使用与引用 ──
  await st.chapter('7 · AI 使用与引用');
  await st.scene('a', '/__video/ai.html');
  await st.sayAll([N.ai1, N.ai2]);
  await sleep(1000);
  await st.stop();
  if (st.errors.length) console.warn('⚠ 录制期间页面报错 ' + st.errors.length + ' 条：' + st.errors.slice(0, 3).join(' | '));
  else must(true, '录制全程页面无脚本报错');
  ok = true;
} finally {
  if (!ok) { await st.page.screenshot({ path: path.join(WORK, 'fail.png') }).catch(() => {}); console.error('录制中止，现场截图：' + path.join(WORK, 'fail.png')); }
  await st.stop().catch(() => {});
  await st.close();
  srv.close();
}
if (degraded.length) console.log('降级项：' + degraded.join('；'));
finish({ st, out: OUT, no: NO, title: Q.title, tts, docDir: path.join(ROOT, 'docs', '交付', '29-印刷出件') });
