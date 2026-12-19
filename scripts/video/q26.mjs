// #26 活动布置方案智能体 · 演示视频（评委评分表 7 段，4 分钟内）
//   node scripts/video/q26.mjs              豆包语音合成 3.0 配音，输出 提交视频/26-演示视频.mp4
//   node scripts/video/q26.mjs --preview    系统语音预览，输出 提交视频/预览/
// 真实服务端 + 真实 SAIG 模型（识图、写方案、出效果图）+ 真实 Chrome 点击；等模型的时间在成片里快进，口播不报具体秒数。
import fs from 'node:fs';
import path from 'node:path';
import { openStudio, sleep, ROOT } from './studio.mjs';
import { createTTS } from './tts.mjs';
import { codePage, listSlide } from './pages.mjs';
import { PREVIEW, must, soft, degraded, loadEnv, lineOf, gitSync, testCount, startServer, folderSlide, titleOf, gitSlide, aiSlide, finish, outPath, workDir, REPO } from './fengniao.mjs';

const NO = '26';
const WORK = workDir(NO);
const OUT = outPath(NO);
fs.mkdirSync(WORK, { recursive: true });
const PHOTO = path.join(ROOT, 'src/assets/hall.jpg'), FLOOR = path.join(ROOT, 'src/assets/hall-floor.png');
const BRIEF = '下周六在这个会场办新品发布会，来宾 120 人，预算 10 万以内。要主舞台、LED 大屏、签到台和合影墙，整体科技感，黑色为主。';

const Q = {
  no: '26', title: '活动布置方案智能体', level: 'S', score: 100,
  bg: '客户说“下周办场活动，帮我出方案、报个价”，方案团队要忙好几天。发来场地照片、平面图和需求，30 分钟内出齐四样东西。',
  reqs: ['输入场地照片、平面图、活动需求', '出布置方案和点位图、效果图、物料清单、报价单', '设计师稍改就能发客户'],
  criteria: [['四样东西 30 分钟内出齐', 30], ['点位和尺寸与平面图对得上', 25], ['报价按价格表算、无算错', 20], ['效果图能给客户看', 15], ['说明完整', 10]],
  red: ['效果图标注“示意”，避免当成实景']
};
const SCORE = { time: ['四样东西 30 分钟内出齐', 30], size: ['点位和尺寸与平面图对得上', 25], img: ['效果图能给客户看', 15], quote: ['报价按价格表算、无算错', 20], doc: ['说明完整', 10] };

const git = gitSync();
const T = testCount();
const testsOk = T.pass > 0 && T.fail === 0;
const N = {
  p1: '这是蜂鸟工作台，参赛第 26 题：活动布置方案智能体。',
  p2: '客户发来场地照片、平面图和一句需求，30 分钟内出齐点位图、效果图、物料清单和报价单，设计师稍改就能发客户。',
  f1: '这是本地项目目录。前端是 src 目录的 React 工作台，首页在 {src/home|src 下的 home 目录}。',
  f2: '后端在 server 和 api 目录：{api/saig.js|api 下的 saig 点 js} 代替浏览器调用 SAIG 大模型，密钥只放在服务端。',
  f3: '{engine.js|engine 点 js} 这些计算模块，浏览器和服务端加载同一份：模型只出参数，尺寸和金额由代码算。',
  f4: '项目不用数据库：方案和效果图存在浏览器本机，生成历史存在服务端的本地目录；启动只要一条 {npm start|npm start}。',
  c1: '再看代码。前端把照片、平面图和需求发给后端；后端关键函数先让模型识别场地尺寸和需求，只返回结构化参数。',
  c2: '参数交给共享计算模块 engine 的 bill：按价格表逐项算出物料清单和报价，模型不碰金额。',
  c3: '效果图由模型出图，再把“示意”两个字写进图片像素，导出到哪里都带着，这是本题的红线。',
  g1: '代码用 Git 管理，这是本地的 git log，最新提交 {' + git.short + '|在这里}。',
  g2: '{GitHub 公开仓库 main 分支的最新提交也是 ' + git.short + '，和本地一致。|GitHub 公开仓库 main 分支的最新提交，和本地是同一个编号。}',
  m1: '下面是完整演示：真实服务端加真实 SAIG 模型。上传会场照片和平面图，粘贴客户原话，回车。',
  m2: '模型识别照片和平面图、写方案、出效果图；图上没标的尺寸它不会瞎猜，会提示补全。等待的时间在视频里快进了。',
  mF: '模型这次没有按时返回，下面打开预置的示例项目，演示同样的四样成品。',
  r1a: '评分点一，四样东西 30 分钟内出齐。闭环总览记下了从新建到出齐的实际用时，在 30 分钟以内。',
  r2a: '评分点二，点位和尺寸与平面图对得上。原始点位图标出每个点位的编号和坐标，',
  r2b: '功能分区图里是舞台、LED 主屏、签到台和合影墙，座位按排数和通道排好。舞台面积和座位数，和物料清单里的数量一一对应。',
  r3a: '评分点三，效果图能给客户看。左上角“示意”标注写进了图片像素，数量和尺寸以平面图和清单为准，不会被当成实景。',
  r4a: '评分点四，报价按价格表算。物料清单每件都有编号、尺寸、材质和数量；印刷件单独列出。',
  r4b: '报价单按同一份清单和价格表核算：复核结果“未发现差异”，含税合计和效果图页的预估报价一致。',
  r5a: '说明完整：一键导出完整提案，场地、分区、效果图、物料和报价都在里面，可以存成 PDF 发给客户。',
  h1: '亮点：模型只读图和出参数，尺寸金额由代码算；效果图写死“示意”；同一套物料编号连着报价、验收和印刷。',
  ai1: 'AI 使用声明：SAIG 的千问 4 max 在服务端识别场地照片和平面图、整理需求，图像模型出效果图；尺寸、数量和金额全部由确定性代码计算。配音用豆包语音合成 3.0。',
  ai2: testsOk ? `本项目在 Claude Code 辅助下开发，经过 ${T.pass} 项自动化测试。谢谢评委。` : '本项目在 Claude Code 辅助下开发，由团队审阅。谢谢评委。'
};

if (PREVIEW && git.remote !== git.head) console.warn(`⚠ 预览：本地 ${git.short} ≠ GitHub main ${git.remote.slice(0, 7)}（正式录制会中止）`);
else must(git.remote && git.remote === git.head, `本地最新提交 ${git.short} = GitHub 公开仓库 main 的最新提交（git ls-remote）`);
soft(testsOk, `自动化测试 ${T.pass} 项全部通过`);

const env = loadEnv();
must(!!process.env.SAIG_API_KEY, '服务端已配置 SAIG 密钥（只在服务端使用，不打印）');
const tts = createTTS({ preview: PREVIEW, cacheDir: path.join(WORK, 'tts'), env });
console.log(`配音：${tts.provider}${tts.api ? ' ' + tts.api : ''}（${tts.voice}）`);
await tts.prepare(Object.values(N));

// 代码页的真实行号（先找，找不到就在起服务前中止）
const FE = 'src/home/Home.jsx', BE = 'api/saig.js', CORE = 'src/engine.js';
const feA = lineOf(FE, 'aria-label="生成方案"');
const beIntake = lineOf(BE, 'intake'), beRender = lineOf(BE, 'render', beIntake);
const coA = lineOf(CORE, 'export function bill(p)'), coPrice = lineOf(CORE, 'price = supplied ? 0', coA);
const slides = {
  title: titleOf(Q),
  folder: folderSlide(),
  code: codePage({
    root: ROOT, title: '#26 一次生成怎么走：照片 + 平面图 + 需求 → 模型出参数 → 代码算清单和报价',
    chain: [
      { t: '首页上传', sub: '照片 · 平面图 · 需求', pane: 0, lines: [feA] },
      { t: 'api/saig.js', sub: '模型识别 → 结构化参数', pane: 1, lines: [beIntake] },
      { t: 'engine.js · bill()', sub: '按价格表算清单与报价', pane: 2, lines: [coPrice] },
      { t: '效果图', sub: '模型出图 + “示意”', pane: 1, lines: [beRender] },
      { t: '四样成品', sub: '点位图 · 效果图 · 清单 · 报价' }
    ],
    panes: [
      { file: FE, from: Math.max(1, feA - 12), to: feA + 8, label: '前端：首页输入框', sub: '照片、平面图和需求一起提交，Enter 即生成', marks: [feA] },
      { file: BE, from: Math.max(1, beIntake - 4), to: beIntake + 22, label: '后端关键函数：SAIG 调用', sub: '密钥只在服务端；模型只返回参数，不算钱', marks: [beIntake] },
      { file: CORE, from: coA, to: coA + 26, label: '共享计算 bill()', sub: '每个点位的尺寸 × 数量 × 价格表单价', marks: [coPrice] }
    ],
    note: '效果图把“示意”写进像素：导出、转发都带着（红线：效果图标注“示意”）'
  }),
  git: gitSlide(),
  highlight: listSlide({
    kicker: '6 · 突出亮点', title: '方案智能体的亮点', mascot: 'tt-cheer',
    items: [
      ['模型出参数，代码算账', '模型只识别尺寸和需求，清单、数量、金额全部由共享计算模块算', '可复核'],
      ['示意写进像素', '效果图左上角“示意”，导出到提案、发给客户都在', '红线'],
      ['点位即物料编号', 'A-01 舞台、B-01 LED、D-01 合影墙…报价、验收、印刷同一套编号', '一码贯通'],
      ['设计师稍改就能发', '拖动舞台和座席即时重算清单与报价，一键导出完整提案 PDF', '可编辑']
    ],
    foot: '两个场地各跑一遍的成品见 docs/交付'
  }),
  ai: aiSlide([['AI 辅助开发声明', `代码、文档与本视频脚本在 Claude Code（Anthropic）辅助下完成，由团队审阅${testsOk ? `，经 ${T.pass} 项自动化测试` : ''}`, '声明']])
};

const srv = await startServer({ port: 4326, offline: false });
const base = srv.base;
const st = await openStudio({ base, workDir: WORK, tts, slides, unframe: ['https://github.com/**', base + '/'], label: '蜂鸟 · 第 26 题' });
st.page.on('dialog', (d) => d.accept());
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
  await st.chapter('3 · 前后端代码：一次生成怎么走');
  const code = await st.scene('a', '/__video/code.html');
  await sleep(400);
  const step = (i) => code.evaluate((x) => window.step(x), i);
  await step(0); await sleep(500); await step(1); await st.say(N.c1);
  await step(2); await st.say(N.c2);
  await step(3); const sc3 = st.say(N.c3); await sleep(1500); await step(4); await sleep(800); await st.ring(code.locator('#note')); await sc3;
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

  const ringSafe = async (loc) => { try { await loc.first().waitFor({ state: 'visible', timeout: 5000 }); await st.ring(loc.first()); } catch { console.log('  （跳过一处高亮）'); } };
  // ── 5 完整产品演示 ──
  await st.chapter('5 · 完整演示：真实模型生成方案');
  const app = await appReady;
  await st.fit('b', true);
  await st.show('b');
  const sm1 = st.say(N.m1);
  await app.locator('input[aria-label="上传场地照片"]').setInputFiles(PHOTO);
  await sleep(700);
  await app.locator('input[aria-label="上传平面图"]').setInputFiles(FLOOR);
  await sleep(700);
  await st.type(app.locator('textarea[aria-label="活动需求"]'), BRIEF, { delay: 35 });
  await sm1;
  const tabs = app.locator('nav.workspace-tabs');
  let asked = '';
  const enter = app.getByRole('button', { name: '进入工作台调整' }).last();
  const settle = () => app.waitForFunction(() => document.querySelector('nav.workspace-tabs') || [...document.querySelectorAll('button')].some((b) => b.textContent.includes('进入工作台调整') && b.offsetParent) || /失败|出错|超时|还缺/.test(document.body.innerText.slice(-3000)), null, { timeout: 420000 });
  const generate = async () => {
    await st.click(app.getByRole('button', { name: '生成方案' }));
    await sleep(1500);
    await settle();
    const hint = (await app.locator('body').innerText()).match(/还缺[^。\n]*/);
    if (hint && !(await enter.isVisible().catch(() => false)) && !(await tabs.isVisible().catch(() => false))) {
      // 平面图上没标尺寸：模型没有瞎猜，提示补全；按平面图填 20 × 16 米后继续（已读的两张图保留）
      asked = hint[0];
      const w = app.getByPlaceholder('自动识别').nth(0), d = app.getByPlaceholder('自动识别').nth(1);
      if (await w.count()) await w.fill('20');
      if (await d.count()) await d.fill('16');
      await st.click(app.getByRole('button', { name: '生成方案' }));
      await sleep(1500);
      await app.waitForFunction(() => document.querySelector('nav.workspace-tabs') || [...document.querySelectorAll('button')].some((b) => b.textContent.includes('进入工作台调整') && b.offsetParent) || /失败|出错|超时/.test(document.body.innerText.slice(-3000)), null, { timeout: 420000 });
    }
    return (await enter.isVisible().catch(() => false)) || (await tabs.isVisible().catch(() => false));
  };
  const sm2 = st.say(N.m2);
  await sm2;
  await st.ffStart();
  const tGen = Date.now();
  let real = await generate().catch(() => false);
  if (!real) real = await generate().catch(() => false); // 模型偶发失败：只重试一次
  const secs = st.ffEnd(4);
  console.log(`  SAIG 生成用时 ${((Date.now() - tGen) / 1000).toFixed(0)} 秒（成片快进 ${secs.toFixed(0)} 秒）`);
  if (asked) console.log('  模型提示：' + asked + '（已按平面图补 20 × 16 米）');
  if (real && !(await tabs.isVisible().catch(() => false))) { await sleep(1200); await st.click(enter); await tabs.waitFor({ timeout: 30000 }); }
  const tab = async (t) => { await st.click(app.locator('nav.workspace-tabs button', { hasText: t })); await sleep(900); };
  const mainText = async () => (await app.locator('main').innerText()).replace(/\s+/g, ' ');
  if (!soft(real, '真实 SAIG 模型生成四项初稿')) {
    await st.say(N.mF);
    await app.goto(base + '/').catch(() => {});
    await app.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '数据模拟' && b.offsetParent), null, { timeout: 30000 });
    await st.click(app.getByRole('button', { name: '数据模拟', exact: true }));
    await tabs.waitFor({ timeout: 20000 });
  }

  // 评分点一：30 分钟出齐
  await st.chapter('5 · 完整演示 · 四样东西 30 分钟内出齐');
  st.score(...SCORE.time);
  await tab('闭环总览');
  const ov = await mainText();
  if (real) must(/点位图、效果图、物料清单、报价单已出齐/.test(ov) && /四项初稿用时 [^（]+（≤ 30 分钟）/.test(ov), '闭环总览：四样已出齐，' + (ov.match(/四项初稿用时 [^（]+（≤ 30 分钟）/) || [''])[0]);
  await ringSafe(app.getByText(/四项初稿用时|示例项目，预置成品/).first());
  if (real) await st.say(N.r1a);
  else await sleep(2500);
  await st.unring();

  // 评分点二：点位和尺寸
  await st.chapter('5 · 完整演示 · 点位和尺寸与平面图对得上');
  st.score(...SCORE.size);
  await tab('物料清单');
  const bom = await mainText();
  await tab('平面布局');
  const sr2a = st.say(N.r2a);
  await st.click(app.getByRole('button', { name: '原始点位图' }));
  await sleep(1200);
  await sr2a;
  const sr2b = st.say(N.r2b);
  await st.click(app.getByRole('button', { name: '功能分区图' }));
  await sleep(900);
  const lay = await mainText();
  const area = Number((lay.match(/舞台面积 ([\d.]+) ㎡/) || [])[1]), seats = Number((lay.match(/观众席 \d+ 排 · (\d+) 席/) || [])[1]);
  const bomStage = Number((bom.match(/A-01 A · 舞台台体 .*? ([\d.]+) ㎡/) || [])[1]), bomSeats = Number((bom.match(/观众椅 .*? (\d+) 把/) || [])[1]);
  must(area > 0 && area === bomStage && seats > 0 && seats === bomSeats, `平面布局舞台 ${area} ㎡ / ${seats} 席 = 物料清单 A-01 ${bomStage} ㎡ / 观众椅 ${bomSeats} 把`);
  await ringSafe(app.getByText('观众席').first());
  await sr2b;
  await st.unring();

  // 评分点三：效果图 + 示意
  await st.chapter('5 · 完整演示 · 效果图（标注“示意”）');
  st.score(...SCORE.img);
  await tab('现场效果');
  const fx = await mainText();
  must(/示意/.test(fx), '现场效果图标注“示意”');
  const img = app.locator('main img[alt*="示意"]').first();
  if (await img.count()) await ringSafe(img); else await ringSafe(app.getByText('示意').first());
  await st.say(N.r3a);
  await st.unring();
  const est = (fx.match(/预估报价 · 含税 (¥[\d,]+(?:\.\d+)?)/) || [])[1];

  // 评分点四：清单 + 报价
  await st.chapter('5 · 完整演示 · 物料清单和报价');
  st.score(...SCORE.quote);
  await tab('物料清单');
  must(/A-01/.test(bom) && /印刷制作件/.test(bom), '物料清单：每件带编号、尺寸、材质、数量，印刷件单列');
  await ringSafe(app.locator('main table').first());
  await st.say(N.r4a);
  await st.unring();
  await tab('报价与复核');
  let q = null;
  for (let i = 0; i < 80 && !q; i++) {
    const el = (await app.evaluateHandle(() => [...document.querySelectorAll('iframe')].find((f) => !f.hidden && f.offsetParent !== null) || null)).asElement();
    if (el) { const f = await el.contentFrame(); if (f && await f.$('#report')) q = f; }
    if (!q) await sleep(150);
  }
  must(q, '报价工具已打开');
  await q.waitForFunction(() => /未发现差异/.test(document.getElementById('report').innerText), null, { timeout: 20000 });
  const tot = (await q.locator('#totals').innerText()).replace(/\s+/g, ' ');
  const sum = (tot.match(/含税合计 (¥[\d,]+\.\d\d)/) || [])[1];
  must(est && sum && sum.replace(/\.00$/, '') === est.replace(/\.00$/, ''), `报价单含税合计 ${sum} = 效果图页预估报价 ${est}，复核未发现差异`);
  await ringSafe(q.locator('#totals'));
  await st.say(N.r4b);
  await st.unring();

  // 说明：导出提案
  await st.chapter('5 · 完整演示 · 导出完整提案');
  st.score(...SCORE.doc);
  const exp = app.getByRole('button', { name: /导出提案|导出/ }).first();
  if (soft(await exp.isVisible().catch(() => false), '顶部有「导出提案」按钮')) {
    const sr5 = st.say(N.r5a);
    await st.click(exp);
    await sleep(900);
    const menuItem = app.getByText(/完整提案/).first();
    if (soft(await menuItem.isVisible().catch(() => false), '导出提案菜单含“完整提案”')) await ringSafe(menuItem);
    await sr5;
    await st.unring();
  }
  await st.page.keyboard.press('Escape').catch(() => {});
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
finish({ st, out: OUT, no: NO, title: Q.title, tts, docDir: path.join(ROOT, 'docs', '交付', '26-方案') });
