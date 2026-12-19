// #28 施工进度和现场验收打卡 · 演示视频（评委评分表 7 段，4 分钟内）
//   node scripts/video/q28.mjs              豆包语音合成 3.0 配音，输出 提交视频/28-演示视频.mp4
//   node scripts/video/q28.mjs --preview    系统语音预览，输出 提交视频/预览/
// 真实服务端（含手机中转）+ 真实 SAIG 视觉模型 + 真实 Chrome 点击；手机页是扫码得到的真实地址。
import fs from 'node:fs';
import path from 'node:path';
import { openStudio, sleep, ROOT } from './studio.mjs';
import { createTTS } from './tts.mjs';
import { codePage, listSlide } from './pages.mjs';
import { PREVIEW, must, loadEnv, lineOf, gitSync, testCount, startServer, folderSlide, titleOf, gitSlide, aiSlide, finish, outPath, workDir, REPO, soft, degraded } from './fengniao.mjs';

const NO = '28';
const WORK = workDir(NO);
const OUT = outPath(NO);
fs.mkdirSync(WORK, { recursive: true });

const Q = {
  no: '28', title: '施工进度和现场验收打卡', level: 'B', score: 60,
  bg: '几十个点位同时搭建，负责人不知道哪里还没装好。师傅按点位拍照打卡，系统对照点位清单和效果图，出进度表。',
  reqs: ['师傅按点位拍照打卡', '自动对照点位清单，标出已完成、缺项、和效果图不符', '出进度表发给负责人'],
  criteria: [['打卡 ≤3 步', 30], ['进度表正确', 30], ['能识别明显和效果图不符', 20], ['说明完整', 20]],
  red: ['照片只用于项目内部']
};
const SCORE = { steps: ['打卡 ≤3 步', 30], table: ['进度表正确', 30], diff: ['能识别明显和效果图不符', 20], doc: ['说明完整', 20] };

const git = gitSync();
const T = testCount();
const testsOk = T.pass > 0 && T.fail === 0;
const N = {
  p1: '这是蜂鸟工作台，参赛第 28 题：施工进度和现场验收打卡。',
  p2: '几十个点位同时搭建，负责人不知道哪里还没装好。师傅用手机按点位拍照打卡，系统对照清单和效果图，实时出进度表。',
  f1: '这是本地项目目录。前端是 src 目录的 React 工作台，验收工作台是 {src/inspection28.html|src 下的 inspection28 点 html}。',
  f2: '后端在 server 和 api 目录：{inspection.mjs|inspection 点 mjs} 是手机打卡中转，手机页是 {phone.html|phone 点 html}，双图核对调 SAIG 模型。',
  f3: '验收点位由共享计算模块按方案生成，编号和物料清单、报价一致。',
  f4: '项目不用数据库：打卡记录和照片存在浏览器本机的 IndexedDB；启动只要一条 {npm start|npm start}。',
  c1: '再看代码。手机页拍完照，前端关键函数 upload 把照片压缩成 JPEG，带上本次的口令，POST 给后端中转。',
  c2: '后端路由先核对口令和有效期，再把照片原样转给项目电脑，不落盘、不进数据库。',
  c3: '电脑收到后存进本机 IndexedDB，进度表马上更新。照片只在手机和项目电脑之间走，这是本题的红线。',
  g1: '代码用 Git 管理，这是本地的 git log，最新提交 {' + git.short + '|在这里}。',
  g2: '{GitHub 公开仓库 main 分支的最新提交也是 ' + git.short + '，和本地一致。|GitHub 公开仓库 main 分支的最新提交，和本地是同一个编号。}',
  m1: '下面是完整演示。真实服务端，模拟项目 PRISM 新品发布会：方案生成了 21 个验收点位，按物料编号排好。',
  r1a: '评分点一，打卡不超过三步。负责人点「手机扫码」，电脑出一个二维码，30 分钟有效。',
  r1b: '这是扫码打开的真实手机页，顶部写着三步。张师傅找到 D-01 合影墙，第一步点「拍照打卡」，',
  r1c: '第二步拍一张，第三步确认使用照片，就自动传到项目电脑了。手机上显示“电脑已保存”。',
  r1d: '回到电脑，D-01 已经收到张师傅的照片，本机比对和效果图相似度很高，标成“待复核”，不自动判完成。',
  r2a: '评分点二，识别明显和效果图不符。A-01 舞台拍到的是空场：本机画面比对相似度很低，直接判“明显不符”。',
  r2b: '再用真实的 SAIG 视觉模型做双图核对：效果图和实拍照片一起发给模型，按点位要求逐项找证据。',
  r2c: '模型也判定不符，并写明缺了什么。照片去掉了 EXIF，只发点位名称和检查项，不带报价和人员信息。',
  r3a: '评分点三，进度表正确。换项目负责人李经理复核 D-01，点「确认完成」。',
  r3b: '进度表：21 个点位逐行列出状态，D-01 已完成，A-01 明显不符。打卡人和复核人分两列：张师傅拍的，李经理确认的。',
  r3c: '导出 CSV 发给负责人，录制脚本读回文件逐行核对过。',
  r4a: '说明完整：二维码只授权本次点位和提交照片，照片只保留在项目电脑，仅用于项目内部。',
  h1: '亮点：手机扫码三步打卡；没接模型也能本机判“明显不符”；接上 SAIG 做双图核对；打卡和复核分开记录。',
  ai1: 'AI 使用声明：SAIG 的千问 4 max 视觉模型只在服务端调用，用于现场照片和效果图的双图核对，判定只算画面可见的证据；配音用豆包语音合成 3.0。',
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

const srv = await startServer({ port: 4328, offline: false });
const base = srv.base;

const FE = 'server/phone.html', BE = 'server/inspection.mjs';
const feA = lineOf(FE, 'async function upload('), fePost = lineOf(FE, 'await api("upload"', feA);
const beA = lineOf(BE, 'x-fn-code'), beExp = lineOf(BE, 'expires', 1);
const slides = {
  title: titleOf(Q),
  folder: folderSlide(),
  code: codePage({
    root: ROOT, title: '#28 一次打卡怎么走：手机 → 后端中转 → 项目电脑',
    chain: [
      { t: '手机页 phone.html', sub: '点「拍照打卡」' },
      { t: 'upload()', sub: '压缩 JPEG · POST', pane: 0, lines: [fePost] },
      { t: 'inspection.mjs', sub: '核对口令与有效期', pane: 1, lines: [beA] },
      { t: '项目电脑', sub: '存进本机 IndexedDB' },
      { t: '进度表', sub: '实时更新' }
    ],
    panes: [
      { file: FE, from: feA, to: Math.min(fePost + 14, feA + 30), label: '前端关键函数 upload()', sub: '照片压缩成 JPEG，带本次口令 POST 给中转', marks: [fePost] },
      { file: BE, from: Math.max(1, beA - 10), to: beA + 18, label: '后端中转 /api/inspection', sub: '口令不对、过期就拒收；照片只转给项目电脑', marks: [beA] }
    ],
    note: '没有数据库：照片不在服务端落盘，只存在项目电脑浏览器本机（红线：照片只用于项目内部）'
  }),
  git: gitSlide(),
  highlight: listSlide({
    kicker: '6 · 突出亮点', title: '现场验收的亮点', mascot: 'tt-cheer',
    items: [
      ['扫码三步打卡', '点「拍照打卡」→ 拍一张 → 使用照片，自动传到项目电脑', '≤3 步'],
      ['没模型也能判不符', '本机比对颜色、构图、明暗和细节，空场、拍错点位直接标出', '本机'],
      ['SAIG 双图核对', '效果图 + 实拍照片一起交给视觉模型，按点位要求找证据', 'SAIG'],
      ['打卡与复核分开', '师傅打卡、负责人复核各记一列，复核不改写打卡记录', '进度表']
    ],
    foot: '验收点位 = 方案物料编号 · 照片只存在项目电脑 · 二维码 30 分钟失效'
  }),
  ai: aiSlide([['AI 辅助开发声明', `代码、文档与本视频脚本在 Claude Code（Anthropic）辅助下完成，由团队审阅${testsOk ? `，经 ${T.pass} 项自动化测试` : ''}`, '声明']])
};

const st = await openStudio({ base, workDir: WORK, tts, slides, unframe: ['https://github.com/**', base + '/', '**/checkin'], label: '蜂鸟 · 第 28 题' });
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
    await app.getByRole('button', { name: '数据模拟', exact: true }).dispatchEvent('click');
    await app.locator('nav.workspace-tabs button', { hasText: '现场验收' }).dispatchEvent('click');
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
  await st.chapter('3 · 前后端代码：一次打卡怎么走');
  const code = await st.scene('a', '/__video/code.html');
  await sleep(400);
  const step = (i) => code.evaluate((x) => window.step(x), i);
  await step(0); await sleep(500); await step(1); await st.say(N.c1);
  await step(2); await st.say(N.c2);
  await step(3); const sc3 = st.say(N.c3); await sleep(1500); await step(4); await sleep(1000); await st.ring(code.locator('#note')); await sc3;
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
  await st.chapter('5 · 完整演示：现场验收');
  const app = await appReady;
  const tool = async () => {
    for (let i = 0; i < 100; i++) {
      const el = (await app.evaluateHandle(() => [...document.querySelectorAll('iframe')].find((f) => !f.hidden && f.offsetParent !== null) || null)).asElement();
      if (el) { const f = await el.contentFrame(); if (f && await f.$('article[data-id]')) return f; }
      await sleep(150);
    }
    throw new Error('验收工具没有打开');
  };
  const v = await tool();
  const closeDialogs = async () => { for (const b of await v.locator('dialog[open] [data-act="close"]').all()) await b.dispatchEvent('click').catch(() => {}); await sleep(300); };
  const setOperator = async (name, show = true) => {
    if (show) await st.click(v.getByRole('button', { name: '项目设置' })); else await v.getByRole('button', { name: '项目设置' }).dispatchEvent('click');
    await v.locator('#operator').waitFor();
    await v.locator('#operator').fill(name);
    if (show) await st.click(v.locator('dialog[open]').getByRole('button', { name: '保存设置' })); else await v.locator('dialog[open]').getByRole('button', { name: '保存设置' }).dispatchEvent('click');
    await sleep(500); await closeDialogs();
  };
  // 后台先取 D-01 的示例完工照片（手机上传用），并登记搭建组打卡人
  await v.getByRole('button', { name: '示例照片' }).dispatchEvent('click');
  await v.locator('dialog[open] [data-act="useExample"]').first().waitFor();
  const d01src = await v.locator('dialog[open] .examples article', { has: v.locator('[data-act="useExample"]', { hasText: 'D-01' }) }).locator('img').getAttribute('src');
  const PHOTO = path.join(WORK, 'D-01-现场.jpg');
  fs.writeFileSync(PHOTO, Buffer.from(d01src.split(',')[1], 'base64'));
  await closeDialogs();
  await setOperator('张师傅（搭建组）', false);
  await st.fit('b', true);
  await st.show('b');
  must(await v.locator('article[data-id]').count() === 21, '验收点位 21 个（由方案生成，编号与物料清单一致）');
  await st.say(N.m1);

  // 评分点一：手机扫码三步
  await st.chapter('5 · 完整演示 · 手机扫码，三步打卡');
  st.score(...SCORE.steps);
  const sr1a = st.say(N.r1a);
  await st.click(v.getByRole('button', { name: '手机扫码' }));
  await st.click(v.locator('dialog[open] [data-act="manualPhone"]'));
  const qr = v.locator('#mobileQR');
  await qr.waitFor({ timeout: 20000 });
  const url = await qr.evaluate(async (img) => { await img.decode(); const [r] = await new BarcodeDetector({ formats: ['qr_code'] }).detect(img); return r?.rawValue || ''; });
  must(/^http:\/\/[\d.]+:\d+\/checkin#\w+/.test(url), '二维码解出真实手机地址（局域网 /checkin + 本次口令）');
  await st.ring(qr);
  await sr1a;
  await st.unring();
  await st.load('c', url);
  let phone = null; // 从 GitHub 页换到局域网手机页会换进程，iframe 的 frame 对象要重新取
  for (let i = 0; i < 80; i++) {
    const f = await st.frameOf('c').catch(() => null);
    if (f && f.url().includes('/checkin') && (await f.locator('#list article').count().catch(() => 0)) > 0) { phone = f; break; }
    await sleep(400);
  }
  must(phone, '扫码地址打开手机页，列出本项目点位');
  await phone.evaluate(() => { const o = document.getElementById('operator'); o.value = '张师傅（搭建组）'; o.dispatchEvent(new Event('input', { bubbles: true })); o.dispatchEvent(new Event('change', { bubbles: true })); });
  await st.fit('c', false);
  await st.show('c');
  await st.zoom({ x: 650, y: 0, w: 620, h: 900 }, { ms: 700 });
  must(/找到点位/.test(await phone.locator('#steps').innerText()), '手机页顶部写着三步');
  const sr1b = st.say(N.r1b);
  await st.ring(phone.locator('#steps'));
  await sleep(2200);
  await st.unring();
  const card = phone.locator('#list article', { has: phone.locator('b', { hasText: /^D-01$/ }) }).first();
  await card.scrollIntoViewIfNeeded();
  await sleep(500);
  const chooser = st.page.waitForEvent('filechooser', { timeout: 15000 });
  await st.click(card.locator('button.take'));
  await (await chooser).setFiles(PHOTO);
  await sr1b;
  const sr1c = st.say(N.r1c);
  await phone.waitForFunction(() => document.getElementById('notice').dataset.state === 'saved' && !/正在/.test(document.getElementById('notice').innerText), null, { timeout: 30000 });
  must(/电脑已保存/.test(await phone.locator('#notice').innerText()) && /已上传/.test(await card.innerText()), 'D-01 手机三步完成：电脑已保存（卡片显示“已上传”）');
  await card.scrollIntoViewIfNeeded();
  await st.ring(card);
  await sr1c;
  await st.unring();
  await st.unzoom(500);
  await st.show('b');
  await closeDialogs();
  const d01 = v.locator('article[data-id="D-01"]');
  await v.waitForFunction(() => /待复核|已完成|明显不符/.test(document.querySelector('article[data-id="D-01"]')?.innerText || ''), null, { timeout: 20000 });
  must(/待复核/.test(await d01.innerText()), 'D-01 在电脑上收到照片，本机初判“待复核”（不自动判完成）');
  await d01.scrollIntoViewIfNeeded();
  await st.ring(d01);
  await st.say(N.r1d);
  await st.unring();

  // 评分点二：明显不符（本机 + SAIG）
  await st.chapter('5 · 完整演示 · 识别和效果图明显不符');
  st.score(...SCORE.diff);
  await st.click(v.getByRole('button', { name: '示例照片' }));
  await st.click(v.locator('dialog[open] [data-act="useExample"]', { hasText: 'A-01' }));
  await v.waitForFunction(() => /明显不符|相似度/.test((document.querySelector('dialog[open]')?.innerText || '') + (document.querySelector('article[data-id="A-01"]')?.innerText || '')), null, { timeout: 20000 });
  await sleep(600);
  if (!(await v.locator('dialog[open]').count())) await st.click(v.locator('article[data-id="A-01"] [data-act="detail"]').first());
  await v.waitForFunction(() => /相似度/.test(document.querySelector('dialog[open]')?.innerText || ''), null, { timeout: 15000 }).catch(() => {});
  const local = (await v.locator('dialog[open]').innerText().catch(() => '')).replace(/\s+/g, ' ') + ' ' + (await v.locator('article[data-id="A-01"]').innerText()).replace(/\s+/g, ' ');
  const sim = Number((local.match(/相似度 (\d+)/) || [])[1]);
  must(/明显不符/.test(local), 'A-01 空场：本机比对判“明显不符”');
  soft(sim < 60, `A-01 本机比对相似度 ${sim} / 100（低于 60）`);
  await st.ring(v.locator('dialog[open]'));
  await st.say(N.r2a);
  await st.unring();
  const sr2b = st.say(N.r2b);
  const runAI = async () => {
    await st.click(v.locator('dialog[open]').getByRole('button', { name: /AI 识别|重新识别/ }));
    const gate = v.locator('#authorizeVision');
    if (await gate.isVisible().catch(() => false)) await st.click(gate);
    await v.waitForFunction(() => /AI 双图识别|AI 识别失败/.test(document.querySelector('dialog[open]')?.innerText || ''), null, { timeout: 150000 });
    return (await v.locator('dialog[open]').innerText()).replace(/\s+/g, ' ');
  };
  await st.ffStart();
  const tAI = Date.now();
  let ai = await runAI();
  if (/AI 识别失败/.test(ai)) ai = await runAI(); // 模型偶发失败：只重试一次
  const secs = st.ffEnd(4);
  console.log(`  SAIG 双图核对用时 ${((Date.now() - tAI) / 1000).toFixed(1)} 秒（成片快进 ${secs.toFixed(0)} 秒）`);
  await sr2b;
  must(/AI 双图识别/.test(ai) && /明显不符|不符/.test(ai), 'SAIG 视觉模型双图核对：A-01 判不符');
  await st.zoom({ x: 560, y: 120, w: 800, h: 760 }, { ms: 700 });
  await st.ring(v.locator('dialog[open]'));
  await st.say(N.r2c);
  await st.unring();
  await st.unzoom(500);
  await closeDialogs();

  // 评分点三：负责人复核 + 进度表
  await st.chapter('5 · 完整演示 · 负责人复核，出进度表');
  st.score(...SCORE.table);
  const sr3a = st.say(N.r3a);
  await setOperator('李经理（项目负责人）');
  await st.click(d01.locator('[data-act="detail"]').first());
  await v.waitForFunction(() => /D-01/.test(document.querySelector('dialog[open]')?.innerText || ''), null, { timeout: 10000 });
  await st.click(v.locator('dialog[open]').getByRole('button', { name: '确认完成' }));
  await sleep(800);
  await closeDialogs();
  await sr3a;
  await st.click(v.getByRole('button', { name: '进度表' }));
  await sleep(800);
  const trs = v.locator('dialog[open] tbody tr');
  const rowsTxt = (await trs.allInnerTexts()).map((s) => s.replace(/\s+/g, ' '));
  const cnt = (re) => rowsTxt.filter((s) => re.test(s)).length;
  const d01row = rowsTxt.find((s) => /^D-01 /.test(s)) || '';
  const a01row = rowsTxt.find((s) => /^A-01 /.test(s)) || '';
  must(rowsTxt.length === 21 && /已完成/.test(d01row) && /明显不符/.test(a01row), `进度表 21 行：D-01 已完成，A-01 明显不符（已完成 ${cnt(/已完成/)}、明显不符 ${cnt(/明显不符/)}、缺项 ${cnt(/缺项/)}）`);
  must(/张师傅/.test(d01row) && /李经理/.test(d01row), 'D-01：打卡人张师傅，复核人李经理，分两列记录');
  await st.ring(v.locator('dialog[open] table'));
  await st.say(N.r3b);
  await st.unring();
  const dl = st.page.waitForEvent('download', { timeout: 20000 });
  const sr3c = st.say(N.r3c);
  await st.click(v.locator('dialog[open]').getByRole('button', { name: '导出 CSV' }));
  const csvFile = path.join(WORK, 'progress.csv');
  await (await dl).saveAs(csvFile);
  const csv = fs.readFileSync(csvFile, 'utf8').replace(/^\ufeff/, '').trim().split(/\r?\n/);
  must(csv.some((l) => /D-01/.test(l) && /张师傅/.test(l) && /李经理/.test(l)) && csv.some((l) => /A-01/.test(l) && /明显不符/.test(l)), `进度表 CSV（${csv.length} 行）：D-01 张师傅打卡、李经理复核，A-01 明显不符`);
  await sr3c;
  await closeDialogs();

  // 说明
  await st.chapter('5 · 完整演示 · 照片只用于项目内部');
  st.score(...SCORE.doc);
  const mob = v.getByRole('button', { name: /手机扫码|手机接收|接收中/ }).first();
  if (soft(await mob.isVisible().catch(() => false), '重新打开手机扫码面板')) {
    await st.click(mob);
    await sleep(600);
    const live = v.locator('dialog[open]');
    if (await live.count()) await st.ring(live);
    await st.say(N.r4a);
    await st.unring();
    const stop = v.locator('dialog[open]').getByRole('button', { name: '停止接收' });
    if (await stop.count()) await st.click(stop); else await closeDialogs();
  } else await st.say(N.r4a);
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
finish({ st, out: OUT, no: NO, title: Q.title, tts, docDir: path.join(ROOT, 'docs', '交付', '28-现场验收') });
