// #27 物料清单和报价自动核算 · 演示视频（评委评分表 7 段，4 分钟内）
//   node scripts/video/q27.mjs              豆包语音合成 3.0 配音，输出 提交视频/27-演示视频.mp4
//   node scripts/video/q27.mjs --preview    系统语音预览，输出 提交视频/预览/
// 真实服务端 + 真实 Chrome 点击；讲到的每个金额、错漏条数、提交号都在录制时核对，不一致就中止，不出片。
import fs from 'node:fs';
import path from 'node:path';
import { openStudio, sleep, ROOT } from './studio.mjs';
import { createTTS } from './tts.mjs';
import { codePage, listSlide } from './pages.mjs';
import { unzipSync, strFromU8 } from 'three/addons/libs/fflate.module.js';
import { PREVIEW, must, checks, loadEnv, lineOf, gitSync, testCount, startServer, folderSlide, titleOf, gitSlide, aiSlide, finish, outPath, workDir, REPO, soft, degraded } from './fengniao.mjs';

const NO = '27';
const WORK = workDir(NO);
const OUT = outPath(NO);
const MENTOR = path.join(ROOT, 'docs/样例/PRISM-报价单-导师改5处.xlsx');

const Q = {
  no: '27', title: '物料清单和报价自动核算', level: 'A', score: 80,
  bg: '报价单靠手工算，常出现小写和大写金额对不上、漏项。我们按方案的点位清单逐行核算，自动查错。',
  reqs: ['从清单算面积、数量、单价、税点、合计', '自动核对大写金额', '对照点位清单提示漏项'],
  criteria: [['合计和税点算对', 35], ['导师现场改出 5 处错漏，能找出 ≥4 处', 25], ['大小写金额一致', 20], ['说明完整', 20]],
  red: ['历史报价单不外传']
};
const SCORE = { sum: ['合计和税点算对', 35], words: ['大小写金额一致', 20], mentor: ['导师改出 5 处错漏，能找出 ≥4 处', 25], doc: ['说明完整', 20] };

const git = gitSync();
const T = testCount();
const testsOk = T.pass > 0 && T.fail === 0;
const N = {
  p1: '这是蜂鸟工作台，参赛第 27 题：物料清单和报价自动核算。',
  p2: '报价单手工算，大小写对不上、漏项是常事。我们拿方案里的点位清单当基准，逐行核算、自动查错。',
  f1: '这是本地项目目录。前端是 {index.html|index 点 html} 和 src 目录的 React 工作台，报价复核工具就是 {src/quote27.html|src 下的 quote27 点 html}。',
  f2: '后端在 server 和 api 目录，是 Node.js 服务，只负责调用大模型和手机打卡中转。',
  f3: '{engine.js|engine 点 js} 这些计算模块，浏览器和服务端加载的是同一份。',
  f4: '项目不用数据库：报价、照片和设计稿都存在浏览器本机；启动只要一条 {npm start|npm start}。',
  c1: '再看代码。前端关键函数是 quote27 里的 audit：把报价单每一行和核对基准逐行比对，金额全部换成整数“分”来算，没有小数误差。',
  c2: '核对基准来自共享计算模块 engine 的 bill：方案里每个点位的尺寸、数量和价格表单价。',
  c3: '这一题不经过后端，也没有上传接口：历史报价单只在本机核对，这是本题的红线。',
  g1: '代码用 Git 管理，这是本地的 git log，最新提交 {' + git.short + '|在这里}。',
  g2: '{GitHub 公开仓库 main 分支的最新提交也是 ' + git.short + '，和本地一致。|GitHub 公开仓库 main 分支的最新提交，和本地是同一个编号。}',
  m1: '下面是完整演示。真实服务端，打开模拟项目：PRISM 新品发布会，进入「报价与复核」。',
  r1a: '评分点一，合计和税点算对。左边 12 行报价，平方米按宽乘高乘数量计价，其余按数量。',
  r1b: '底部：含税合计 99,200 元，税率 6%，拆出未税小计 93,584.91、税额 5,615.09。',
  r1c: '把税率改成 3%，税额马上变成 2,889.32，含税合计不变，再改回 6%。',
  r2a: '评分点二，大小写金额一致：人民币大写玖万玖仟贰佰元整，按金额自动生成、自动核对。',
  r3a: '评分点三，查错漏。这是一份做错的报价单：总价还是 101,600，但明细里四处错误刚好互相抵消，只看总数查不出来。',
  r3b: '右边逐条列出：舞台宽度、LED 单价、观众椅数量、漏报签到台，还有大写金额写错，每条都写明差多少钱。',
  r3c: '点一下定位到出错的格子，再逐条一键修正，右边回到“未发现差异”。',
  r4a: '导师现场改：把我们导出的 Excel 拿去随便改 5 处，保存后导回来。',
  r4b: '5 处全部找出：舞台规格、灯组单价、观众椅数量、删掉的签到台和大写金额。',
  r4c: 'Excel 在浏览器里解析，不执行公式和宏，也没有发出任何上传请求。导入的只是副本，回到项目报价。',
  r5a: '评分点四，说明完整：导出的 Excel 报价单每行带物料编号，税率在 E3 格，带公式，设计师稍改就能发客户。',
  h1: '亮点：金额全程整数计算；互相抵消的错误也能逐行查出；同一套物料编号连着方案、验收和印刷。',
  ai1: 'AI 使用声明：这一题的核算和查错全部是确定性代码，不调用大模型；SAIG 的千问 4 max 只用在 26 题识图出方案和 28 题照片核对。配音用豆包语音合成 3.0。',
  ai2: testsOk ? `本项目在 Claude Code 辅助下开发，经过 ${T.pass} 项自动化测试。谢谢评委。` : '本项目在 Claude Code 辅助下开发，由团队审阅。谢谢评委。'
};

if (PREVIEW && git.remote !== git.head) console.warn(`⚠ 预览：本地 ${git.short} ≠ GitHub main ${git.remote.slice(0, 7)}（正式录制会中止）`);
else must(git.remote && git.remote === git.head, `本地最新提交 ${git.short} = GitHub 公开仓库 main 的最新提交（git ls-remote）`);
soft(testsOk, `自动化测试 ${T.pass} 项全部通过`);
must(fs.existsSync(MENTOR), '导师改 5 处的样例 Excel 存在');

const env = loadEnv();
const tts = createTTS({ preview: PREVIEW, cacheDir: path.join(WORK, 'tts'), env });
console.log(`配音：${tts.provider}${tts.api ? ' ' + tts.api : ''}（${tts.voice}）`);
await tts.prepare(Object.values(N));

const srv = await startServer({ port: 4327, offline: true });
const base = srv.base;

// 前后端代码：按锚点找真实行号
const FE = 'src/quote27.html', CORE = 'src/engine.js';
const feA = lineOf(FE, '  function audit(d) {'), feBase = lineOf(FE, 'const base = baseline(d, true)', feA), feNet = lineOf(FE, 'else net += l.cents', feA), feAmt = lineOf(FE, 'add("金额不一致"', feA);
const coA = lineOf(CORE, 'export function bill(p)'), coPrice = lineOf(CORE, 'price = supplied ? 0', coA), coCost = lineOf(CORE, 'cost: cents == null', coA);
const slides = {
  title: titleOf(Q),
  folder: folderSlide(),
  code: codePage({
    root: ROOT, title: '#27 报价复核怎么算：方案清单 → 逐行核对 → 复核面板',
    chain: [
      { t: '方案点位清单', sub: '尺寸 · 数量 · 单价' },
      { t: 'engine.js · bill()', sub: '生成核对基准', pane: 1, lines: [coPrice] },
      { t: 'quote27 · audit()', sub: '逐行比对，整数分计算', pane: 0, lines: [feBase] },
      { t: '合计 · 税额 · 大写', sub: 'BigInt 精确到分', pane: 0, lines: [feNet] },
      { t: '复核面板', sub: '逐条列出差多少钱', pane: 0, lines: [feAmt] }
    ],
    panes: [
      { file: FE, from: feA, to: feA + 30, label: '前端关键函数 audit()', sub: '报价单每一行对照核对基准；金额先换成整数分再加总', marks: [feBase, feNet, feAmt] },
      { file: CORE, from: coA, to: coCost + 1, label: '共享计算 bill()：核对基准', sub: '方案里每个点位的规格、数量 × 价格表单价', marks: [coPrice, coCost] }
    ],
    note: '#27 不经过后端：报价单只在本机核算，没有上传接口（红线：历史报价单不外传）'
  }),
  git: gitSlide(),
  highlight: listSlide({
    kicker: '6 · 突出亮点', title: '报价复核的亮点', mascot: 'tt-cheer',
    items: [
      ['整数“分”计算', '数量、面积、单价、税额全部用 BigInt 以分为单位运算，最后才格式化成元和大写', 'BigInt'],
      ['抵消的错也查得出', '宽度、单价、数量、漏项互相抵消、总价不变，也逐行定位到格子', '逐行'],
      ['导师随便改、导回就查', '读 .xlsx / CSV 的原单合计、税额、税率和大写，每处差异一键修正', 'Excel'],
      ['一码贯通', '每行带物料编号 A-01、D-01…，与方案、现场验收、印刷件同一套编号', '编号']
    ],
    foot: '报价单只在浏览器本机处理 · 不上传 · 不附价格库和内部差异清单'
  }),
  ai: aiSlide([['AI 辅助开发声明', `代码、文档与本视频脚本在 Claude Code（Anthropic）辅助下完成，由团队审阅${testsOk ? `，经 ${T.pass} 项自动化测试` : ''}`, '声明']])
};

const st = await openStudio({ base, workDir: WORK, tts, slides, unframe: ['https://github.com/**', base + '/'], label: '蜂鸟 · 第 27 题' });
st.page.on('dialog', (d) => d.accept()); // 修正大写、回到项目报价时网页会确认一次
const apiCalls = [];
st.page.on('request', (r) => { if (r.url().startsWith(base + '/api')) apiCalls.push(r.method() + ' ' + r.url()); });
let ok = false;
try {
  await st.start();
  // ── 1 产品介绍 ──
  await st.chapter('1 · 产品介绍');
  await st.scene('a', '/__video/title.html');
  st.load('b', '/'); // 工作台在后台先打开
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
  await st.chapter('3 · 前后端代码：报价怎么核');
  const code = await st.scene('a', '/__video/code.html');
  await sleep(400);
  const step = (i) => code.evaluate((x) => window.step(x), i);
  await step(0); await sleep(500); await step(1); await st.say(N.c2);
  await step(2); const sc1 = st.say(N.c1); await sleep(2600); await step(3); await sc1;
  await step(4); const sc3 = st.say(N.c3); await sleep(1500); await st.ring(code.locator('#note')); await sc3;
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
  await st.chapter('5 · 完整演示：报价与复核');
  const app = await st.frameOf('b');
  await app.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '数据模拟' && b.offsetParent), null, { timeout: 30000 });
  const skip = app.getByRole('button', { name: /^跳过/ });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await st.fit('b', true);
  await st.show('b');
  const sm1 = st.say(N.m1);
  await st.click(app.getByRole('button', { name: '数据模拟', exact: true }));
  await st.click(app.locator('nav.workspace-tabs button', { hasText: '报价与复核' }));
  const tool = async () => {
    for (let i = 0; i < 100; i++) {
      const el = (await app.evaluateHandle(() => [...document.querySelectorAll('iframe')].find((f) => !f.hidden && f.offsetParent !== null) || null)).asElement();
      if (el) { const f = await el.contentFrame(); if (f && await f.$('#report')) return f; }
      await sleep(150);
    }
    throw new Error('报价工具没有打开');
  };
  const q = await tool();
  await q.waitForFunction(() => /未发现差异/.test(document.getElementById('report').innerText), null, { timeout: 20000 });
  await sm1;
  const totals = async () => (await q.locator('#totals').innerText()).replace(/\s+/g, ' ');
  // 独立复算：含税合计 ÷ (1 + 税率)，四舍五入到分
  const split = (totalCents, rate) => { const net = (totalCents * 100n * 2n + (100n + rate)) / ((100n + rate) * 2n); return { net, tax: totalCents - net }; };
  const yuan = (c) => '¥' + (Number(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });

  // 评分点一：合计和税点
  await st.chapter('5 · 完整演示 · 合计和税点');
  st.score(...SCORE.sum);
  must((await q.locator('#summary').innerText()).includes('共 12 行'), '报价单共 12 行');
  await st.ring(q.locator('table').first());
  await st.say(N.r1a);
  await st.unring();
  const s6 = split(9920000n, 6n);
  const t6 = await totals();
  must(t6.includes('含税合计 ¥99,200.00') && t6.includes('税额 ' + yuan(s6.tax)) && t6.includes('未税小计 ' + yuan(s6.net)) && (await q.locator('#rate').inputValue()) === '6', `合计 ¥99,200.00 · 6% · 未税 ${yuan(s6.net)} · 税额 ${yuan(s6.tax)}（与独立复算一致）`);
  await st.zoom({ x: 0, y: 830, w: 1920, h: 250 });
  await st.ring(q.locator('#totals'));
  await st.say(N.r1b);
  const s3 = split(9920000n, 3n);
  const sr1c = st.say(N.r1c);
  await st.unring();
  await st.click(q.locator('#rate'));
  await q.locator('#rate').fill('');
  await q.locator('#rate').pressSequentially('3', { delay: 120 });
  await sleep(900);
  const t3 = await totals();
  must(t3.includes('税额 ' + yuan(s3.tax)) && t3.includes('含税合计 ¥99,200.00'), `税率 3%：税额 ${yuan(s3.tax)}，含税合计不变（与独立复算一致）`);
  await st.ring(q.locator('#totals'));
  await sleep(2600);
  await q.locator('#rate').fill('');
  await q.locator('#rate').pressSequentially('6', { delay: 120 });
  await sleep(700);
  must((await totals()).includes('税额 ' + yuan(s6.tax)), '税率改回 6%');
  await sr1c;
  await st.unring();

  // 评分点二：大小写
  await st.chapter('5 · 完整演示 · 大小写金额一致');
  st.score(...SCORE.words);
  must((await totals()).includes('人民币大写 玖万玖仟贰佰元整'), '大写：玖万玖仟贰佰元整');
  await st.ring(q.locator('#totals'));
  await st.say(N.r2a);
  await st.unring();
  await st.unzoom(700);

  // 评分点三：待复核报价 5 处
  await st.chapter('5 · 完整演示 · 查错漏（抵消的错也查得出）');
  st.score(...SCORE.mentor);
  const sr3a = st.say(N.r3a);
  await st.ring(q.locator('#quoteExamples'));
  await q.locator('#quoteExamples').selectOption('exercise');
  await sleep(1200);
  await st.unring();
  const issues = async () => (await q.locator('#report .issue').allInnerTexts()).map((s) => s.replace(/\s+/g, ' '));
  const ex = await issues();
  must(ex.length === 5 && /宽度差异/.test(ex[0]) && ex.some((s) => /单价差异 B · LED 主屏/.test(s)) && ex.some((s) => /数量差异/.test(s) && /200 → 216/.test(s)) && ex.some((s) => /漏报 C · 签到台/.test(s)) && ex.some((s) => /大写不一致/.test(s)), '待复核报价：宽度、LED 单价、观众椅数量、漏报签到台、大写，共 5 处');
  await sr3a;
  await st.zoom({ x: 1180, y: 230, w: 740, h: 560 });
  await st.ring(q.locator('#report'));
  await st.say(N.r3b);
  await st.unring();
  await st.unzoom(600);
  const sr3c = st.say(N.r3c);
  await st.click(q.locator('#report .issue').first());
  await sleep(900);
  for (let i = 0; i < 6; i++) {
    const fix = q.locator('#report .issue [data-act="fix"]').first();
    if (!(await fix.count())) break;
    await st.click(fix, { pause: 120, after: 500 });
  }
  await q.waitForFunction(() => /未发现差异/.test(document.getElementById('report').innerText), null, { timeout: 10000 });
  must(true, '逐条修正后回到“未发现差异”');
  await st.ring(q.locator('#report'));
  await sr3c;
  await st.unring();

  // 导师改 5 处
  await st.chapter('5 · 完整演示 · 导师改 Excel，导回复核');
  await q.locator('#quoteExamples').selectOption('original');
  await sleep(900);
  const sr4a = st.say(N.r4a);
  const before = apiCalls.length;
  const chooser = st.page.waitForEvent('filechooser', { timeout: 15000 });
  await st.click(q.getByRole('button', { name: '导入报价单' }));
  await (await chooser).setFiles(MENTOR);
  await q.waitForFunction(() => /已导入/.test(document.body.innerText) && document.querySelectorAll('#report .issue').length > 0, null, { timeout: 20000 });
  await sleep(800);
  const mt = await issues();
  must(mt.length === 5 && mt.some((s) => /规格差异 A · 舞台台体/.test(s)) && mt.some((s) => /单价差异 A · 舞台灯组/.test(s) && /880/.test(s)) && mt.some((s) => /数量差异/.test(s) && /110 → 120/.test(s)) && mt.some((s) => /漏报 C · 签到台/.test(s)) && mt.some((s) => /大写不一致/.test(s)), '导师改的 5 处全部找出：规格、单价、数量、漏报、大写');
  await sr4a;
  await st.zoom({ x: 1180, y: 230, w: 740, h: 560 });
  await st.ring(q.locator('#report'));
  await st.say(N.r4b);
  await st.unring();
  must(apiCalls.length === before, '导入 Excel 期间没有任何 /api 请求（不上传）');
  await st.unzoom(600);
  const sr4c = st.say(N.r4c);
  await sleep(1200);
  await st.ring(q.locator('#quoteExamples'));
  await q.locator('#quoteExamples').selectOption('original');
  await q.waitForFunction(() => /未发现差异/.test(document.getElementById('report').innerText), null, { timeout: 10000 });
  must(true, '回到项目报价：未发现差异');
  await sr4c;
  await st.unring();

  // 评分点四：导出 Excel
  await st.chapter('5 · 完整演示 · 导出 Excel 报价单');
  st.score(...SCORE.doc);
  const dl = st.page.waitForEvent('download', { timeout: 20000 });
  const sr5 = st.say(N.r5a);
  await st.click(q.getByRole('button', { name: '导出报价单' }));
  const file = path.join(WORK, 'export.xlsx');
  await (await dl).saveAs(file);
  const zip = unzipSync(fs.readFileSync(file));
  const sheet = strFromU8(zip['xl/worksheets/sheet1.xml'] || new Uint8Array());
  must(/<c r="E3"[^>]*>/.test(sheet) && (sheet.match(/<f>/g) || []).length >= 12 && /A-01/.test(strFromU8(zip['xl/sharedStrings.xml'] || new Uint8Array()) + sheet), `导出的 Excel：税率在 E3，${(sheet.match(/<f>/g) || []).length} 个公式，每行带物料编号`);
  await sr5;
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
finish({ st, out: OUT, no: NO, title: Q.title, tts, docDir: path.join(ROOT, 'docs', '交付', '27-报价复核') });
