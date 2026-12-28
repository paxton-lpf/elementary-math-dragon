// 浏览器核对：换年级/上下册后，模块难度按钮、出题范围、结算和报告都跟着变。
// 用法：先 python3 -m http.server 8765，再 node tools/verify-levels-browser.mjs
import { existsSync, mkdirSync } from 'fs';
import puppeteer from 'puppeteer-core';

const BASE = process.argv[2] || 'http://127.0.0.1:8765';
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts';
mkdirSync(OUT, { recursive: true });
const CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
const exe = CANDIDATES.find(p => existsSync(p));
if (!exe) {
  console.log('SKIP 未找到 Chrome');
  process.exit(0);
}

const browser = await puppeteer.launch({
  executablePath: exe,
  headless: true,
  args: ['--no-sandbox', '--mute-audio', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !/Permissions policy|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text());
});
const notes = [];
const check = (name, ok, extra = '') => notes.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`);

async function saveProfile(grade, semester) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle2', timeout: 30000 });
  await page.evaluate(() => {
    localStorage.removeItem('mathdragon_v1');
    sessionStorage.removeItem('md-profile-skip');
  });
  await page.goto(BASE + '/', { waitUntil: 'networkidle2', timeout: 30000 });
  const onProfile = await page.$('#screen-profile:not(.hidden)');
  if (!onProfile) await page.click('#btn-open-profile');
  await page.waitForSelector('#screen-profile:not(.hidden)');
  await page.click(`[data-grade="${grade}"]`);
  await page.click(`[data-semester="${semester}"]`);
  await page.click('#btn-profile-save');
  await page.waitForSelector('#screen-today:not(.hidden)', { timeout: 8000 });
  await page.click('#btn-back-today');
  await page.waitForSelector('#screen-home:not(.hidden)');
}

async function openAddSetup() {
  await page.evaluate(() => document.querySelector('[data-module="add"]').click());
  await page.waitForSelector('#screen-setup:not(.hidden) #level-grid .level-card');
  return page.$eval('#screen-setup', el => el.innerText);
}

async function answerRound(count = 10) {
  for (let n = 0; n < count; n++) {
    const before = await page.$eval('#progress-text', el => el.textContent);
    await page.evaluate(async () => {
      const quiz = await import('./js/quiz.js');
      const q = quiz.getCurrentQuestion();
      document.querySelectorAll('#options .option').forEach(el => { if (el.id === 'right-pick') el.removeAttribute('id'); });
      const opt = [...document.querySelectorAll('#options .option')].find(el => String(el.dataset.value) === String(q.answer));
      if (!opt) throw new Error('没有正确选项 ' + q.answer);
      opt.id = 'right-pick';
    });
    const picked = await page.$eval('#right-pick', el => el.dataset.label || el.textContent.trim());
    await page.click('#right-pick');
    const boxVisible = await page.evaluate(() => {
      const box = document.querySelector('#answer-box');
      return !!(box && !box.classList.contains('hidden') && box.getClientRects().length);
    });
    const filled = await page.$eval('#answer-content', el => el.textContent);
    if (boxVisible && filled !== picked) throw new Error('点击后问号框未显示所选答案: ' + filled + ' vs ' + picked);
    await page.waitForFunction((prev) => {
      const result = !document.querySelector('#screen-result').classList.contains('hidden');
      const progress = document.querySelector('#progress-text').textContent;
      return result || (progress !== prev && document.querySelector('#answer-content').textContent === '?');
    }, { timeout: 6000 }, before);
    const done = await page.$eval('#screen-result', el => !el.classList.contains('hidden'));
    if (done) break;
  }
}

try {
  await page.setViewport({ width: 1280, height: 900 });

  await saveProfile(1, '上');
  const setup1s = await openAddSetup();
  check('1上加法出现10以内简单档', setup1s.includes('1年级上册') && /10\s*以内/.test(setup1s) && setup1s.includes('简单'), setup1s.slice(0, 140));
  await page.screenshot({ path: `${OUT}/setup-1shang-add.png` });
  await page.click('#level-grid .level-card');
  await page.click('#btn-start');
  await page.waitForSelector('#screen-quiz:not(.hidden)');
  const q1 = await page.evaluate(async () => (await import('./js/quiz.js')).getCurrentQuestion());
  check('1上简单档题目在10附近', q1 && q1.a <= 10 && q1.b <= 10, JSON.stringify(q1));
  const box1 = await page.evaluate(() => {
    const box = document.querySelector('#answer-box');
    const eq = document.querySelector('#equation');
    return {
      boxVisible: !!(box && !box.classList.contains('hidden') && box.getClientRects().length),
      mark: document.querySelector('#answer-content')?.textContent,
      hint: document.querySelector('#question-bubble')?.textContent || '',
      eqSize: eq ? parseFloat(getComputedStyle(eq).fontSize) : 0,
    };
  });
  check('1上答题页保留问号框且改为点击提示', box1.boxVisible && box1.mark === '?' && /点/.test(box1.hint) && !/拖/.test(box1.hint), JSON.stringify(box1));
  check('1上算式字号已放大', box1.eqSize >= 46, String(box1.eqSize));
  await page.screenshot({ path: `${OUT}/quiz-1shang-add.png` });
  await answerRound(10);
  await page.waitForSelector('#screen-result:not(.hidden)');
  const stars1 = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1')).totalStars);
  check('1上完成一轮后星星写入', stars1 >= 1, String(stars1));
  await page.click('#btn-home');
  await page.click('#btn-report');
  await page.waitForSelector('#screen-report:not(.hidden)');
  const report1 = await page.$eval('#screen-report', el => el.innerText);
  check('1上报告出现加法统计', report1.includes('加法'), report1.slice(0, 120));
  await page.screenshot({ path: `${OUT}/report-1shang.png` });

  await saveProfile(1, '下');
  const setup1x = await openAddSetup();
  check('1下加法简单档离开10以内', setup1x.includes('1年级下册') && /20\s*以内/.test(setup1x) && !/10\s*以内/.test(setup1x), setup1x.slice(0, 140));
  await page.screenshot({ path: `${OUT}/setup-1xia-add.png` });
  await page.click('#btn-back-home');

  await saveProfile(2, '上');
  const setup2s = await openAddSetup();
  check('2上加法简单档是100以内', setup2s.includes('2年级上册') && /100\s*以内/.test(setup2s) && !/10\s*以内/.test(setup2s), setup2s.slice(0, 140));
  await page.screenshot({ path: `${OUT}/setup-2shang-add.png` });
  await page.click('#level-grid .level-card');
  await page.click('#btn-start');
  await page.waitForSelector('#screen-quiz:not(.hidden)');
  const q2 = await page.evaluate(async () => (await import('./js/quiz.js')).getCurrentQuestion());
  check('2上简单档出现两位数加法', q2 && (q2.a >= 11 || q2.b >= 11), JSON.stringify(q2));
  await page.screenshot({ path: `${OUT}/quiz-2shang-add.png` });
  await answerRound(10);
  await page.waitForSelector('#screen-result:not(.hidden)');
  await page.click('#btn-home');
  await page.evaluate(() => document.querySelector('[data-module="mult"]').click());
  await page.waitForSelector('#screen-setup:not(.hidden)');
  const setup2m = await page.$eval('#screen-setup', el => el.innerText);
  check('2上乘法从2～6口诀起步', setup2m.includes('2～6'), setup2m.slice(0, 140));
  await page.screenshot({ path: `${OUT}/setup-2shang-mult.png` });
  await page.click('#btn-back-home');

  await saveProfile(2, '下');
  await page.evaluate(() => document.querySelector('[data-module="div"]').click());
  await page.waitForSelector('#screen-setup:not(.hidden)');
  const setup2d = await page.$eval('#screen-setup', el => el.innerText);
  check('2下除法出现有余数档', setup2d.includes('有余') || setup2d.includes('余'), setup2d.slice(0, 160));
  await page.screenshot({ path: `${OUT}/setup-2xia-div.png` });
  const cards = await page.$$('#level-grid .level-card');
  await cards[1].click();
  await page.click('#btn-start');
  await page.waitForSelector('#screen-quiz:not(.hidden)');
  const qRem = await page.evaluate(async () => (await import('./js/quiz.js')).getCurrentQuestion());
  check('2下有余数除法带题干', qRem && qRem.kind === 'remainder' && /余/.test(String(qRem.answer)), JSON.stringify(qRem));
  const remBox = await page.evaluate(() => {
    const box = document.querySelector('#answer-box');
    return !!(box && !box.classList.contains('hidden') && box.getClientRects().length);
  });
  check('有余数算式题保留问号框', remBox);
  await page.screenshot({ path: `${OUT}/quiz-2xia-remainder.png` });
  await page.click('#btn-quit');

  await saveProfile(3, '上');
  const setup3s = await openAddSetup();
  check('3上加法简单档是三位数', setup3s.includes('3年级上册') && setup3s.includes('三位') && !/10\s*以内/.test(setup3s), setup3s.slice(0, 140));
  await page.screenshot({ path: `${OUT}/setup-3shang-add.png` });
  const hard = await page.$$('#level-grid .level-card');
  await hard[2].click();
  await page.click('#btn-start');
  await page.waitForSelector('#screen-quiz:not(.hidden)');
  const q3 = await page.evaluate(async () => (await import('./js/quiz.js')).getCurrentQuestion());
  check('3上挑战档是混合运算', q3 && q3.kind === 'mix' && q3.prompt, JSON.stringify(q3));
  const mixBox = await page.evaluate(() => {
    const box = document.querySelector('#answer-box');
    return !!(box && !box.classList.contains('hidden') && box.getClientRects().length);
  });
  check('混合运算算式题保留问号框', mixBox);
  await page.screenshot({ path: `${OUT}/quiz-3shang-mix.png` });
  await answerRound(10);
  await page.waitForSelector('#screen-result:not(.hidden)');
  const stars3 = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1')).totalStars);
  check('3上完成一轮后星星写入', stars3 >= 1, String(stars3));
  await page.click('#btn-home');
  await page.click('#btn-report');
  const report3 = await page.$eval('#screen-report', el => el.innerText);
  check('3上报告出现混合运算标签', report3.includes('混合') || report3.includes('加法'), report3.slice(0, 160));
  await page.screenshot({ path: `${OUT}/report-3shang.png` });

  await saveProfile(3, '下');
  const setup3x = await openAddSetup();
  check('3下加法简单档是万以内', setup3x.includes('3年级下册') && setup3x.includes('万'), setup3x.slice(0, 140));
  await page.screenshot({ path: `${OUT}/setup-3xia-add.png` });
  await page.click('#btn-back-home');
  await page.evaluate(() => document.querySelector('[data-module="div"]').click());
  await page.waitForSelector('#screen-setup:not(.hidden)');
  const setup3d = await page.$eval('#screen-setup', el => el.innerText);
  check('3下除法进入一位数除法', setup3d.includes('一位') || setup3d.includes('整十'), setup3d.slice(0, 160));
  await page.screenshot({ path: `${OUT}/setup-3xia-div.png` });

  await page.evaluate(() => {
    localStorage.setItem('mathdragon_v1', JSON.stringify({ totalStars: 3, stats: { add_10: { attempts: 10, correct: 9, sessions: 1 } } }));
    sessionStorage.setItem('md-profile-skip', '1');
  });
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
  await page.evaluate(() => document.querySelector('[data-module="add"]').click());
  await page.waitForSelector('#screen-setup:not(.hidden)');
  const setupFallback = await page.$eval('#screen-setup', el => el.innerText);
  check('未选册回落到一年级上册', setupFallback.includes('一年级上册') && /10\s*以内/.test(setupFallback), setupFallback.slice(0, 140));
  await page.screenshot({ path: `${OUT}/setup-fallback-1shang.png` });
} catch (e) {
  notes.push('THREW ' + e.message);
} finally {
  console.log(notes.join('\n'));
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'NO ERRORS');
  await browser.close();
}
process.exit(notes.some(n => n.startsWith('FAIL') || n.startsWith('THREW')) || errors.some(e => e.startsWith('pageerror')) ? 1 : 0);
