// 英语乐园冒烟测试：puppeteer-core 驱动本机 Edge，验证字母墙/单词卡/三种练习全流程
import puppeteer from 'puppeteer-core';
import { createServer } from 'http';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { extname, join, normalize } from 'path';

const ROOT = process.cwd();
const PORT = 8129;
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

// 1. 进入英语乐园
await page.click('[data-module="en"]');
await sleep(600);
check('进入英语乐园', await page.$eval('#screen-english', el => !el.classList.contains('hidden')));
check('字母墙 26 张', (await page.$$('#en-wall .en-letter')).length === 26);
check('单词卡 10 张', (await page.$$('#en-word-grid .en-word-card')).length === 10);

// 2. 字母点读 + 换单词分类
await page.click('#en-wall .en-letter');
await sleep(300);
check('字母点读触发', await page.$eval('#en-wall .en-letter', el => el.classList.contains('speaking')));
await page.click('#en-learn .en-tab[data-tab="words"]');
await sleep(200);
const catTabs = await page.$$('#en-cats .py-pool-tab');
check('6 个单词分类', catTabs.length === 6, `got ${catTabs.length}`);
await catTabs[3].click(); // 数字
await sleep(200);
const firstWord = await page.$eval('#en-word-grid .en-word-en', el => el.textContent);
check('切换到数字分类', firstWord === 'one', firstWord);
await page.click('#en-word-grid .en-word-card');

// 3. 练习：听发音猜单词（连答 2 题；判题 1.1s + 进题 1.3~2.7s，用轮询等待）
const waitProgress = async (part, timeout = 9000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const t = await page.$eval('#en-progress', el => el.textContent);
    if (t.includes(part)) return true;
    await sleep(200);
  }
  return false;
};
await page.click('#en-btn-word');
await sleep(700);
check('猜单词开局', await page.$eval('#en-game', el => !el.classList.contains('hidden')));
check('4 个单词选项', (await page.$$('#en-options .en-option')).length === 4);
await page.click('#en-options .en-option'); // 点第一个（点读后判题）
check('进入第 2 题', await waitProgress('2 / 10'));
await page.click('#en-options .en-option');
check('进度推进到第 3 题', await waitProgress('3 / 10'));

// 4. 听发音猜中文
await page.click('#btn-back-en'); // 游戏中返回 → 回玩法选择
await sleep(300);
check('游戏中返回回选择区', await page.$eval('#en-right-home', el => !el.classList.contains('hidden')));
await page.click('#en-btn-mean');
await sleep(700);
const zhOpt = await page.$eval('#en-options .en-opt-word.zh', el => el.textContent);
check('猜中文开局（中文选项）', /[\u4e00-\u9fa5]/.test(zhOpt), zhOpt);
await page.click('#en-options .en-option');
await sleep(1500);

// 5. 听发音选字母
await page.click('#btn-back-en');
await sleep(300);
await page.click('#en-btn-letter');
await sleep(700);
const letterOpt = await page.$eval('#en-options .en-opt-letter', el => el.textContent);
check('选字母开局（字母选项）', /^[A-Z][a-z]$/.test(letterOpt), letterOpt);
check('题面提示存在', (await page.$eval('#en-prompt', el => el.textContent)).length > 0);
check('字母卡显示拼读音标', /^\/.+\/$/.test(await page.$eval('#en-wall .en-letter .en-sound', el => el.textContent)));

// 5b. 连点保护 + 中途返回不误记星星
const starsBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1') || '{}').totalStars || 0);
await page.evaluate(() => {
  const opts = [...document.querySelectorAll('#en-options .en-option')];
  opts[0].click();
  opts[1].click();
  opts[2].click();
});
await sleep(300);
const progAfterMulti = await page.$eval('#en-progress', el => el.textContent);
check('连点只判一次（仍停在第 1 题）', progAfterMulti.includes('1 / 10'), progAfterMulti);
check('进入第 2 题', await waitProgress('2 / 10'));
await page.click('#btn-back-en');
await sleep(300);
check('返回后回练习选择区', await page.$eval('#en-right-home', el => !el.classList.contains('hidden')));
await sleep(3200);
check('中途返回不弹结算面板', await page.$eval('#en-finish', el => el.classList.contains('hidden')));
const starsAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1') || '{}').totalStars || 0);
check('中途返回不误记星星', starsAfter === starsBefore, `${starsBefore} → ${starsAfter}`);

// 6. 返回首页
await page.click('#btn-back-en');
await sleep(300);
await page.click('#btn-back-en');
await sleep(300);
check('返回首页', await page.$eval('#screen-home', el => !el.classList.contains('hidden')));

console.log(results.join('\n'));
console.log(errors.length ? 'JS ERRORS:\n' + errors.join('\n') : 'NO JS ERRORS');
await browser.close();
server.close();
process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
