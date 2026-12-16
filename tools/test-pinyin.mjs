// 拼音王国冒烟测试：puppeteer-core 驱动本机 Edge，验证四种玩法 / 标调 / 连点保护 / 中途返回 / 音频完整性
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
];
const exe = CANDIDATES.find(p => existsSync(p));
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--mute-audio'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 860 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Permissions policy')) errors.push('console: ' + m.text()); });

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`);
const TONE_CHARS = /[āáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ]/;

const waitProgress = async (part, timeout = 9000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const t = await page.$eval('#py-progress', el => el.textContent);
    if (t.includes(part)) return true;
    await sleep(150);
  }
  return false;
};
const optionTexts = () => page.$$eval('#py-options .py-option', els => els.map(e => e.textContent));

// 1. 进入拼音王国 + 数据自检（声调标注 / 音频完整性）
await page.click('[data-module="py"]');
await sleep(600);
check('进入拼音王国', await page.$eval('#screen-pinyin', el => !el.classList.contains('hidden')));
check('5 个内容池标签', (await page.$$('#py-pools .py-pool-tab')).length === 5);

const audit = await page.evaluate(async () => {
  const m = await import('/js/pinyin.js');
  const missing = [];
  const noTone = [];
  for (const s of m.SYLLABLES) {
    const r = await fetch(`/assets/audio/pinyin/${s.file}.mp3`);
    if (!r.ok) missing.push(s.file);
    if (!/[āáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ]/.test(s.py)) noTone.push(`${s.ini}+${s.fin}${s.tone}=${s.py}`);
  }
  const poolMissing = [];
  for (const [key, pool] of Object.entries(m.POOLS)) {
    for (const py of pool.items) {
      if (!(await fetch(m.audioFile(py, 1)).then(r => r.ok))) poolMissing.push(`${key}:${py}`);
    }
  }
  return { n: m.SYLLABLES.length, missing, noTone, poolMissing, hasWholeInSyllables: m.SYLLABLES.filter(s => s.ini === 'y').length };
});
check('拼读音节全部带声调符号', audit.noTone.length === 0, audit.noTone.join(', '));
check('拼读音节音频齐全', audit.missing.length === 0, audit.missing.join(', '));
check('内容池音频齐全', audit.poolMissing.length === 0, audit.poolMissing.join(', '));
check('整体认读不再混进可拼读音节', audit.hasWholeInSyllables === 0, `y 作声母 ${audit.hasWholeInSyllables} 个`);

// 2. 看形选音：题干必须是拼音（曾经显示 undefined）
await page.click('#py-btn-read');
await sleep(500);
const readTarget = await page.$eval('#py-target', el => el.textContent.trim());
check('看形选音题干非 undefined', readTarget !== 'undefined' && readTarget.length > 0, readTarget);
check('看形选音 4 个发音选项', (await optionTexts()).length === 4);
check('标调口诀常驻', await page.$eval('.py-tip', el => el.offsetParent !== null && /标调口诀/.test(el.textContent)));

// 连点保护：连点两个选项只判一次
await page.evaluate(() => {
  const opts = [...document.querySelectorAll('#py-options .py-option')];
  opts[0].click();
  opts[1].click();
  opts[2].click();
});
await sleep(300);
const progAfterMulti = await page.$eval('#py-progress', el => el.textContent);
check('连点只判一次（仍停在第 1 题）', progAfterMulti.includes('1 / 10'), progAfterMulti);
check('进入第 2 题', await waitProgress('2 / 10'));

// 3. 中途返回：不弹结算面板、不记星星
const starsBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1') || '{}').totalStars || 0);
await page.click('#btn-back-py');
await sleep(300);
check('返回后回到玩法选择', await page.$eval('#py-home', el => !el.classList.contains('hidden')));
await sleep(3000);
check('中途返回不弹结算面板', await page.$eval('#py-finish', el => el.classList.contains('hidden')));
const starsAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1') || '{}').totalStars || 0);
check('中途返回不误记星星', starsAfter === starsBefore, `${starsBefore} → ${starsAfter}`);

// 4. 听音认形：4 个互不相同的选项
await page.click('#py-btn-listen');
await sleep(500);
const listenOpts = await optionTexts();
check('听音认形 4 个选项', listenOpts.length === 4);
check('听音认形选项互不相同', new Set(listenOpts).size === 4, listenOpts.join('|'));

// 5. 拼读拼字：题干带声调 + 4 个不同汉字
await page.click('#btn-back-py');
await sleep(300);
await page.click('#py-btn-word');
await sleep(500);
const wordTarget = await page.$eval('#py-target', el => el.textContent.trim());
check('拼读题干含「+」', wordTarget.includes('+'), wordTarget);
check('拼读题干韵母带声调', TONE_CHARS.test(wordTarget), wordTarget);
const wordOpts = await optionTexts();
check('拼读 4 个汉字选项且不重复', wordOpts.length === 4 && new Set(wordOpts).size === 4, wordOpts.join('|'));

// 6. 声调挑战：4 个带调符号
await page.click('#btn-back-py');
await sleep(300);
await page.click('#py-btn-tone');
await sleep(500);
const toneOpts = await optionTexts();
check('声调挑战 4 个带调选项', toneOpts.length === 4 && toneOpts.every(t => TONE_CHARS.test(t)), toneOpts.join('|'));

// 7. 答错 → 解析文案不重复 + 错题进错题本
await page.click('#btn-back-py');
await sleep(300);
await page.click('#py-btn-listen');
await sleep(500);
for (let i = 1; i <= 10; i++) {
  // 故意全选第一个（多数会错），等进下一题
  await page.click('#py-options .py-option');
  if (i === 1) {
    await sleep(700);
    const note = await page.$eval('#py-note', el => el.textContent);
    const parts = note.split(' · ');
    check('错题解析不重复', !(parts.length === 2 && parts[0].replace('正确答案是 ', '') === parts[1]), note);
  }
  if (i < 10) await waitProgress(`${i + 1} / 10`);
}
await sleep(1500);
const wrongs = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1') || '{}').wrongs || []);
check('拼音错题进入错题本', wrongs.some(w => w.text && /听音认形/.test(w.text)), `wrongs=${wrongs.length}`);
check('结算面板出现', await page.$eval('#py-finish', el => !el.classList.contains('hidden')));

console.log(results.join('\n'));
console.log(errors.length ? 'JS ERRORS:\n' + errors.join('\n') : 'NO JS ERRORS');
await browser.close();
server.close();
process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
