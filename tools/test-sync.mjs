// 进度同步冒烟测试：模拟「设备A生成同步码/二维码 → 设备B打开链接合并」全流程
import puppeteer from 'puppeteer-core';
import { createServer } from 'http';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { extname, join, normalize } from 'path';

const ROOT = process.cwd();
const PORT = 8131;
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/') path = '/index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) throw new Error('forbidden');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(PORT, r));

const CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
  '/usr/bin/microsoft-edge-stable',
];
const exe = CANDIDATES.find(p => existsSync(p));
if (!exe) {
  console.log('SKIP 未找到 Edge/Chrome，同步浏览器测试未跑');
  server.close();
  process.exit(0);
}
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--mute-audio'] });

const today = new Date().toLocaleDateString('sv-SE');
const yest = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE');
const collectErrors = (page) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Permissions policy')) errors.push('console: ' + m.text()); });
  return errors;
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`);
const waitFor = async (page, fn, timeout = 6000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(200);
  }
  return false;
};
const getData = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1') || '{}'));

// ---------- 设备 A：星星 12、连续 3 天、有错题本 ----------
const pageA = await browser.newPage();
await pageA.setViewport({ width: 1280, height: 860 });
const errorsA = collectErrors(pageA);
await pageA.evaluateOnNewDocument((data) => localStorage.setItem('mathdragon_v1', JSON.stringify(data)), {
  totalStars: 12, streakDays: 3, lastDone: today,
  stats: { add_10: { attempts: 120, correct: 108, sessions: 6 }, py_10: { attempts: 50, correct: 44, sessions: 3 } },
  wrongs: [
    { a: 15, b: 8, op: '−', answer: 7, wrong: 8, date: today },
    { a: 14, b: 6, op: '−', answer: 8, wrong: 7, date: yest },
  ],
});
await pageA.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2' });

// 1. 首页「同步进度」按钮 → 报告页同步区
await pageA.click('#btn-sync-home');
await sleep(600);
check('首页同步按钮进入报告页', await pageA.$eval('#screen-report', el => !el.classList.contains('hidden')));
check('同步区可见', await pageA.$eval('#sync-block', el => !!(el.offsetWidth || el.offsetHeight)));

// 2. 生成同步码 / 链接 / 二维码
await pageA.click('#btn-sync-gen');
await sleep(400);
const code = await pageA.$eval('#sync-code', el => el.value);
check('生成 MD1 压缩同步码', code.startsWith('MD1.'), code.slice(0, 14) + '…(' + code.length + '字符)');
const link = await pageA.$eval('#sync-link', el => el.value);
check('生成同步链接', link.includes(`http://localhost:${PORT}/`) && link.includes('#s=MD1.'));
check('二维码已渲染', await waitFor(pageA, () => pageA.$eval('#sync-qr svg', el => el.getBoundingClientRect().width > 50).catch(() => false)));

// 3. 编解码往返 + 同步范围（不含错题本）
const roundtrip = await pageA.evaluate(async (c) => {
  const m = await import('./js/sync.js');
  const dec = await m.decodeSave(c);
  return { stars: dec.totalStars, streak: dec.streakDays, statsKeys: Object.keys(dec.stats || {}).length, hasWrongs: 'wrongs' in dec };
}, code);
check('解码往返星星一致', roundtrip.stars === 12, `stars=${roundtrip.stars}`);
check('同步内容含统计', roundtrip.statsKeys === 2, `keys=${roundtrip.statsKeys}`);
check('错题本不进同步码', roundtrip.hasWrongs === false);

// 4. 设备 A 粘贴导入自己的码（导入路径冒烟）
await pageA.click('#btn-sync-import');
await sleep(200);
await pageA.type('#sync-input', code);
await pageA.click('#btn-sync-do-import');
const msgOk = await waitFor(pageA, () => pageA.$eval('#sync-msg', el => el.textContent.startsWith('✅')).catch(() => false));
check('粘贴导入路径成功', msgOk, msgOk ? '' : (await pageA.$eval('#sync-msg', el => el.textContent)));

// ---------- 设备 B（独立浏览器实例）：星星 20、连续 1 天、另 1 个统计、1 条错题 ----------
const pageB = await (await browser.createBrowserContext()).newPage();
const errorsB = collectErrors(pageB);
await pageB.evaluateOnNewDocument((data) => localStorage.setItem('mathdragon_v1', JSON.stringify(data)), {
  totalStars: 20, streakDays: 1, lastDone: yest,
  stats: { add_10: { attempts: 50, correct: 45, sessions: 2 }, sub_10: { attempts: 30, correct: 20, sessions: 1 } },
  wrongs: [{ a: 9, b: 3, op: '÷', answer: 3, wrong: 4, date: today }],
});

// 5. 设备 B 直接打开同步链接 → 弹出导入确认
await pageB.goto(link, { waitUntil: 'networkidle2' });
check('链接打开弹出导入确认', await waitFor(pageB, () => pageB.$eval('.sync-modal', el => el.textContent.includes('发现同步进度')).catch(() => false)));
check('预览显示来源进度', await waitFor(pageB, () => pageB.$eval('.sync-modal', el => el.textContent.includes('⭐ 12')).catch(() => false)));

// 6. 确认合并 → 两边取优
if (await pageB.$('#sync-apply')) {
  await pageB.click('#sync-apply');
  await sleep(300);
  await pageB.click('#sync-ok');
  await sleep(300);
}
const b = await getData(pageB);
check('合并星星取大（20）', b.totalStars === 20, `stars=${b.totalStars}`);
check('合并连续取大（3 天）', b.streakDays === 3, `streak=${b.streakDays}`);
check('合并统计并集（3 项，取多者）', Object.keys(b.stats || {}).length === 3
  && b.stats.add_10.attempts === 120 && b.stats.sub_10.attempts === 30,
  JSON.stringify(Object.fromEntries(Object.entries(b.stats || {}).map(([k, v]) => [k, v.attempts]))));
check('本机错题本不受影响（1 条）', (b.wrongs || []).length === 1, `wrongs=${(b.wrongs || []).length}`);

const errors = [...errorsA, ...errorsB];
console.log(results.join('\n'));
console.log(errors.length ? 'JS ERRORS:\n' + errors.join('\n') : 'NO JS ERRORS');
await browser.close();
server.close();
process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
