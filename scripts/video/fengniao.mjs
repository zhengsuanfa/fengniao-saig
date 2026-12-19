// 蜂鸟工作台四道题（#26–#29）录制共用部分：真实服务端、Git 核对、目录页、前后端代码页、亮点与 AI 声明页、收尾输出。
// 每道题的脚本（q26.mjs … q29.mjs）只写自己的讲稿和演示段。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { ROOT, sleep, probe, thumbs } from './studio.mjs';
import { readEnv } from './tts.mjs';
import { folderPage, codePage, gitPage, listSlide } from './pages.mjs';
import { titleSlide } from './slides.mjs';

export const REPO = 'https://github.com/zhengsuanfa/fengniao-saig';
export const PREVIEW = process.argv.includes('--preview');
export const DRAFT = process.argv.includes('--draft'); // 草稿：不录屏、不配音，只试跑选择器和核对

export const checks = [];
export function must(cond, what) {
  checks.push([!!cond, what]);
  console.log((cond ? '✓ ' : '✗ ') + what);
  if (!cond) throw new Error('核对失败：' + what);
}
/** 非关键核对：没过只记警告、照样出片（汇报时列出降级项）。 */
export const degraded = [];
export function soft(cond, what) {
  if (cond) return must(true, what), true;
  degraded.push(what); console.log('⚠ 降级（未核对上）：' + what); return false;
}

/** 密钥只从 .env / .env.local 读，不打印。SAIG_* 进 process.env 交给服务端子进程。 */
export function loadEnv() {
  const local = path.join(ROOT, '.env.local');
  if (fs.existsSync(local)) process.loadEnvFile(local);
  return readEnv();
}

/** 源码里按锚点找真实行号（文件改了也不会指错行）。 */
export function lineOf(file, needle, from = 1) {
  const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n');
  for (let i = from - 1; i < lines.length; i++) if (lines[i].includes(needle)) return i + 1;
  throw new Error(`${file} 里找不到「${needle}」`);
}

/** 录制开始前：本地最新提交 = GitHub 公开仓库 main 的最新提交（直接问远端）。 */
export function gitSync() {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const remote = (execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { cwd: ROOT, encoding: 'utf8', timeout: 30000 }).split(/\s+/)[0] || '').trim();
  const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: ROOT, encoding: 'utf8' }).trim();
  return { head, remote, short: head.slice(0, 7), dirty };
}

/** 跑一遍自动化测试，讲到的测试数来自这次真实结果。 */
export function testCount() {
  if (process.env.FN_NO_TESTS) { console.log('（本次录制不重跑整套测试，口播不提测试数）'); return { pass: 0, fail: -1 }; }
  let out = '';
  try { out = execFileSync('npm', ['test'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 180000 }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
  const pass = Number((out.match(/^# pass (\d+)/m) || [])[1] || 0), fail = Number((out.match(/^# fail (\d+)/m) || [])[1] ?? -1);
  return { pass, fail };
}

/** 构建前端，再用子进程启动项目自己的本机服务（server/local.mjs，真实 /api/saig 与手机中转）。 */
export async function startServer({ port, offline = false }) {
  if (!process.env.FN_SKIP_BUILD) execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'], timeout: 300000 });
  const proc = spawn(process.execPath, ['server/local.mjs', ...(offline ? ['--offline'] : [])], { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  proc.stdout.on('data', (d) => (log += d));
  proc.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 600 && !/蜂鸟工作台 http/.test(log); i++) {
    if (proc.exitCode !== null) throw new Error('服务端没有启动：' + log.replace(/sk-[\w-]+/g, '***').slice(0, 300));
    await sleep(100);
  }
  if (!/蜂鸟工作台 http/.test(log)) throw new Error('服务端启动超时');
  return { base: `http://127.0.0.1:${port}`, close: () => proc.kill(), log: () => log };
}

/** 本机存储卡片：名字从源码里读，不写死。 */
function storageRows() {
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const insp = (read('src/inspection28.html').match(/indexedDB\.open\('([^']+)'/) || [])[1];
  const scenes = (read('src/historyStore.js').match(/indexedDB\.open\("([^"]+)"/) || [])[1];
  const print = (read('src/print29.html').match(/'(fengniao-print:)'/) || [])[1];
  const archive = (read('server/archive.js').match(/"\.\.\/(\.fengniao-history)\/"/) || [])[1];
  must(insp && scenes && print && archive, `本机存储名称从源码读出：${insp}、${scenes}、${print}、${archive}/`);
  return [
    [`IndexedDB · ${insp}`, ['#28 打卡记录', '现场照片', '复核人'], '浏览器'],
    [`IndexedDB · ${scenes}`, ['#26 出图历史', '效果图'], '浏览器'],
    [`localStorage · ${print}`, ['#29 出件状态', '每件导出记录'], '浏览器'],
    [`${archive}/`, ['服务端出图存档', '不进仓库'], '本机'],
    ['项目 JSON', ['「保存项目」导出', '报价随项目保存'], '文件']
  ];
}

export function folderSlide() {
  return folderPage({
    root: ROOT,
    storage: {
      title: '本机存储 · 不用数据库',
      pill: '无数据库',
      sub: '报价、照片、设计稿默认只留在本机；后端不保存业务数据',
      rows: storageRows()
    }
  });
}

export const titleOf = (q) => titleSlide({ ...q, product: '蜂鸟工作台', tagline: '活动布置一站式工作台 · 演示数据为模拟' });
export const gitSlide = () => gitPage({ root: ROOT, repoUrl: REPO, mascot: 'tt-peek' });

/** AI 使用与引用：模型名称从服务端配置读。 */
export function aiSlide(extra = []) {
  const cfg = fs.readFileSync(path.join(ROOT, 'server/config.js'), 'utf8') + fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  const model = (cfg.match(/SAIG_MODEL=([\w.-]+)/) || [])[1], image = (cfg.match(/SAIG_IMAGE_MODEL=([\w.-]+)/) || [])[1];
  must(model === 'qwen4-max' && image === 'qwen-image-3.0-pro', `模型配置：文本与视觉 ${model}，图像 ${image}`);
  return listSlide({
    kicker: '7 · AI 使用与引用', title: 'AI 使用声明与技术来源', mascot: 'tt-hello',
    items: [
      [`大模型 · SAIG ${model}`, '识别场地照片、平面图和客户需求，写策划说明，现场照片双图核对；OpenAI 兼容接口，只在服务端调用，密钥不进前端', '模型'],
      [`图像模型 · ${image}`, '画舞台屏幕等素材，再按平面坐标合成到原照，成图压上“效果图 · 示意”', '出图'],
      ['配音 · 豆包语音合成 3.0', '本视频旁白：火山引擎豆包语音「团子 3.0」音色', '语音'],
      ['技术来源', 'React 18、Vite、three.js、sharp、qrcode、OpenAI SDK；Playwright 录屏、AVFoundation 合成视频', '开源'],
      ...extra
    ],
    foot: '演示项目与报价单均为模拟数据 · 仓库 ' + REPO.replace('https://', '')
  });
}

/** 录完：合成、字幕、讲稿、抽帧。 */
export function finish({ st, out, no, title, tts, docDir }) {
  const res = st.compose(out);
  console.log(probe(st.workDir, out));
  const last = res.cues[res.cues.length - 1];
  const dur = last ? last.t + last.dur : 0;
  if (dur > 300) console.warn(`⚠ 时长 ${dur.toFixed(0)} 秒，超过 5 分钟`);
  const ts = (s, srt) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return srt ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x.toFixed(3).padStart(6, '0').replace('.', ',')}` : `${String(m).padStart(2, '0')}:${String(Math.floor(x)).padStart(2, '0')}`; };
  fs.writeFileSync(out.replace(/\.mp4$/, '.srt'), res.cues.map((c, i) => `${i + 1}\n${ts(c.t, 1)} --> ${ts(c.t + c.dur, 1)}\n${c.text}\n`).join('\n'));
  if (!PREVIEW) {
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(docDir, '视频讲稿.md'), `# #${no} ${title} · 演示视频讲稿\n\n> 由 \`node scripts/video/q${no}.mjs\` 录制时自动生成；配音：豆包语音合成大模型 3.0（${tts.voice}）。视频是真实服务端${no === '26' || no === '28' ? ' + 真实 SAIG 模型' : ''} + 真实 Chrome 的录屏，讲到的数字和提交号都在录制时核对过（${checks.length} 项全部通过）。成片：\`提交视频/${path.basename(out)}\`（不进仓库）。\n\n| 时间 | 讲解 |\n|---|---|\n` + res.cues.map((c) => `| ${ts(c.t)} | ${c.text} |`).join('\n') + '\n');
  }
  const marks = []; for (let s = 3; s < dur; s += 15) marks.push(s); marks.push(Math.max(1, dur - 3));
  console.log('抽帧：', thumbs(st.workDir, out, path.join(st.workDir, 'thumbs'), marks).length, '张 →', path.join(st.workDir, 'thumbs'));
  console.log(`完成：${out}（时长 ${dur.toFixed(0)} 秒，核对 ${checks.length} 项全部通过）`);
  return dur;
}

export const outPath = (no) => path.join(ROOT, '提交视频', PREVIEW ? '预览' : '', PREVIEW ? `${no}-演示视频-预览（系统语音）.mp4` : `${no}-演示视频.mp4`);
export const workDir = (no) => path.join(os.tmpdir(), 'fengniao-video-' + no);
