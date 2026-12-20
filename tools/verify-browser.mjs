// 用无头 Chrome 走一遍：选年级、今日冒险、探路、家长报告、薄弱知识点卷、自由练习、离线知识包。
// 用法：先在仓库根目录 python3 -m http.server 8765，再 node tools/verify-browser.mjs
import { existsSync } from 'fs';
import puppeteer from 'puppeteer-core';

const BASE = process.argv[2] || 'http://127.0.0.1:8765';
const OUT = process.env.SHOT_DIR || '/opt/cursor/artifacts';
const CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
];
const exe = CANDIDATES.find(p => existsSync(p));
if (!exe) {
  console.log('SKIP 未找到 Chrome/Edge');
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

try {
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'networkidle2', timeout: 30000 });
await page.waitForSelector('#screen-profile:not(.hidden)');
await page.screenshot({ path: `${OUT}/grade-selection.png` });

await page.click('[data-grade="2"]');
await page.click('[data-semester="上"]');
await page.click('#btn-profile-save');
await page.waitForFunction(() => document.querySelector('#today-chapters')?.textContent.includes('乘法的初步认识'), { timeout: 10000 });
const todayText = await page.$eval('#screen-today', el => el.innerText);
check('today shows 二年级上册', todayText.includes('二年级上册'));
check('today includes 乘法的初步认识', todayText.includes('乘法的初步认识'));
check('today hides other grades', !/一年级|三年级/.test(todayText));
await page.screenshot({ path: `${OUT}/today-adventure.png` });

await page.evaluate(() => {
  const btn = [...document.querySelectorAll('[data-topic]')].find(b => b.textContent.includes('2～6的乘法口诀'));
  btn.click();
});
await page.waitForSelector('#screen-quiz:not(.hidden) .option');

async function clickWrongOption() {
  await page.evaluate(async () => {
    const quiz = await import('./js/quiz.js');
    const q = quiz.getCurrentQuestion();
    document.querySelectorAll('#options .option').forEach(el => { if (el.id === 'wrong-pick') el.removeAttribute('id'); });
    const opt = [...document.querySelectorAll('#options .option')].find(el => String(el.dataset.value) !== String(q.answer));
    if (!opt) throw new Error('没有错误选项');
    opt.id = 'wrong-pick';
  });
  await page.click('#wrong-pick');
  await page.waitForSelector('#explain-panel:not(.hidden)', { timeout: 5000 });
}

await clickWrongOption();
check('first deliberate wrong', true);
await page.click('#btn-skip');
await page.waitForFunction(() => document.querySelector('#explain-panel').classList.contains('hidden')
  && document.querySelector('#answer-content').textContent === '?', { timeout: 5000 });
await clickWrongOption();
check('second deliberate wrong', true);
await page.waitForSelector('#btn-probe-now:not(.hidden)', { timeout: 5000 });
await page.click('#btn-probe-now');
await page.waitForSelector('#screen-result:not(.hidden)', { timeout: 8000 });
const probeText = await page.$eval('#btn-probe', el => el.textContent);
check('probe offers 乘法的初步认识', probeText.includes('乘法的初步认识'), probeText);
const resultMsg = await page.$eval('#result-msg', el => el.textContent);
check('result still records stars and streak', resultMsg.includes('获得') && resultMsg.includes('打卡'), resultMsg);

await page.click('#btn-home');
await page.click('#btn-report');
await page.waitForFunction(() => document.querySelector('#report-weak')?.innerText.includes('2～6的乘法口诀'), { timeout: 8000 });
const reportText = await page.$eval('#screen-report', el => el.innerText);
check('report names the topic', reportText.includes('2～6的乘法口诀'));
check('report suggests the prereq', reportText.includes('乘法的初步认识'));
await page.screenshot({ path: `${OUT}/parent-report.png` });

const save = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1')));
check('mastery has topicId', (save.mastery?.cnm_p039?.wrong || 0) >= 2, JSON.stringify(save.mastery?.cnm_p039));
check('topic wrongs stored', (save.topicWrongs || []).some(w => w.topicId === 'cnm_p039'));
check('same stats key from recordQuizResult', !!save.stats?.topic_2, JSON.stringify(save.stats));

await page.evaluate(() => {
  const data = JSON.parse(localStorage.getItem('mathdragon_v1'));
  data.topicWrongs.unshift({
    topicId: 'cnm_p038', prompt: '探路题干', answer: 4, answerDisplay: '4', wrongLabel: '3', date: '2026-12-16',
  });
  localStorage.setItem('mathdragon_v1', JSON.stringify(data));
});
await page.click('#btn-back-report');
await page.click('#btn-report');
await page.waitForFunction(() => document.querySelector('#report-topic-wrongs')?.innerText.includes('探路题干'));
await page.select('#topic-wrong-filter', 'cnm_p039');
const onlyP039 = await page.$eval('#report-topic-wrongs', el => el.innerText);
check('filter hides other topics', onlyP039.includes('2～6的乘法口诀') && !onlyP039.includes('探路题干'), onlyP039.slice(0, 80));
await page.click('#btn-redo-topic');
await page.waitForSelector('#screen-quiz:not(.hidden) .option');
const redoTopic = await page.evaluate(async () => (await import('./js/quiz.js')).getCurrentQuestion()?.topicId);
check('redo opens the filtered topic', redoTopic === 'cnm_p039', redoTopic || '');
await page.click('#btn-quit');

await page.click('#btn-today');
await page.waitForSelector('#btn-today-start:not([disabled])');
await page.click('#btn-today-start');
await page.waitForSelector('#screen-quiz:not(.hidden) .option');
for (let n = 0; n < 10; n++) {
  const before = await page.$eval('#progress-text', el => el.textContent);
  await page.evaluate(async () => {
    const quiz = await import('./js/quiz.js');
    const q = quiz.getCurrentQuestion();
    document.querySelectorAll('#options .option').forEach(el => { if (el.id === 'right-pick') el.removeAttribute('id'); });
    const opt = [...document.querySelectorAll('#options .option')].find(el => String(el.dataset.value) === String(q.answer));
    if (!opt) throw new Error('没有正确选项 ' + q.answer);
    opt.id = 'right-pick';
  });
  await page.click('#right-pick');
  await page.waitForFunction((prev) => {
    const result = !document.querySelector('#screen-result').classList.contains('hidden');
    const progress = document.querySelector('#progress-text').textContent;
    return result || (progress !== prev && document.querySelector('#answer-content').textContent === '?');
  }, { timeout: 6000 }, before);
  const done = await page.$eval('#screen-result', el => !el.classList.contains('hidden'));
  if (done) break;
}
const stars = await page.evaluate(() => JSON.parse(localStorage.getItem('mathdragon_v1')).totalStars);
check('ten correct answers earn a star', stars >= 1, String(stars));
await page.click('#btn-home');

await page.evaluate(() => document.querySelector('[data-module="print"]').click());
await page.waitForSelector('#ws-modes .py-pool-tab');
await page.evaluate(() => {
  [...document.querySelectorAll('#ws-modes .py-pool-tab')].find(b => b.textContent.includes('薄弱')).click();
});
await page.waitForFunction(() => {
  const text = document.querySelector('#print-sheet')?.innerText || '';
  return text.includes('章节') && text.includes('二年级上册');
}, { timeout: 8000 });
const sheet = await page.$eval('#print-sheet', el => el.innerText);
check('weak sheet names the chapter', sheet.includes('章节：') && sheet.includes('二年级上册'));
check('weak sheet has a stem and the disclaimer', /\d/.test(sheet) && sheet.includes('AI 生成'));

await page.click('#btn-back-print');
await page.evaluate(() => document.querySelector('[data-module="add"]').click());
await page.click('#level-grid .level-card');
await page.click('#btn-start');
await page.waitForSelector('#screen-quiz:not(.hidden) #num-a');
const oral = await page.evaluate(() => ({
  a: document.querySelector('#num-a').textContent,
  op: document.querySelector('#num-op').textContent,
  stemHidden: document.querySelector('#quiz-stem').classList.contains('hidden'),
}));
check('free practice still shows a + b', oral.stemHidden && oral.op === '+' && Number(oral.a) >= 1, JSON.stringify(oral));
await page.click('#btn-quit');
await page.evaluate(() => document.querySelector('[data-module="add"]').click());
const setup2 = await page.$eval('#screen-setup', el => el.innerText);
check('grade 2 setup uses 100以内 baseline', setup2.includes('100') && !/10\s*以内/.test(setup2) && setup2.includes('简单'), setup2.slice(0, 160));
await page.click('#btn-back-home');

for (const mod of ['py', 'en', 'eq', 'puzzle']) {
  await page.evaluate((m) => document.querySelector(`[data-module="${m}"]`).click(), mod);
  await page.waitForFunction((m) => {
    const map = { py: 'pinyin', en: 'english', eq: 'setup', puzzle: 'puzzle' };
    const el = document.querySelector('#screen-' + map[m]);
    return el && !el.classList.contains('hidden');
  }, {}, mod);
  const back = { py: '#btn-back-py', en: '#btn-back-en', eq: '#btn-back-home', puzzle: '#btn-back-puzzle' }[mod];
  await page.click(back);
}
check('pinyin english equation puzzle still open', true);
const footer = await page.$eval('.site-footer', el => el.innerText);
check('footer credits MIT and CC BY-NC', footer.includes('MIT') && footer.includes('CC BY-NC') && footer.includes('非商业'));

const swReady = await page.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return 'none';
  const reg = await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
      setTimeout(resolve, 2000);
    });
  }
  return reg.active && navigator.serviceWorker.controller ? 'active' : 'no-controller';
});
check('service worker active', swReady === 'active', swReady);
await page.setOfflineMode(true);
const offline = await page.evaluate(async () => {
  const res = await fetch('./data/knowledge/meta.json');
  const json = await res.json();
  return json.counts;
});
check('offline knowledge pack', offline.topics === 154 && offline.questions === 616, JSON.stringify(offline));
let reloaded = true;
try {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 10000 });
} catch (e) {
  reloaded = false;
  notes.push('reload offline threw: ' + e.message);
}
check('offline second open', reloaded && (await page.title()).includes('小火龙'), await page.title().catch(() => ''));

await page.setOfflineMode(false);
await page.setViewport({ width: 390, height: 844 });
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.click('#btn-today');
await page.waitForSelector('#screen-today:not(.hidden)');
await page.screenshot({ path: `${OUT}/today-mobile.png` });

} catch (e) {
  notes.push('THREW ' + e.message);
} finally {
  console.log(notes.join('\n'));
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'NO ERRORS');
  await browser.close();
}
process.exit(notes.some(n => n.startsWith('FAIL') || n.startsWith('THREW')) || errors.some(e => e.startsWith('pageerror')) ? 1 : 0);
