// 用无头 Chrome 走一遍：选年级、今日冒险、探路、家长报告、薄弱知识点卷、自由练习、离线知识包。
// 用法：先在仓库根目录 python3 -m http.server 8765，再 node tools/verify-browser.mjs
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
await page.evaluate(async () => {
  if (!navigator.serviceWorker) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map(r => r.unregister()));
  const keys = await caches.keys();
  await Promise.all(keys.map(k => caches.delete(k)));
});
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
const quizChrome = await page.evaluate(async () => {
  const quiz = await import('./js/quiz.js');
  const adapter = await import('./js/adapter.js');
  const q = quiz.getCurrentQuestion();
  const box = document.querySelector('#answer-box');
  return {
    expectBox: adapter.showsAnswerBox(q),
    boxVisible: !!(box && !box.classList.contains('hidden') && box.getClientRects().length),
    mark: document.querySelector('#answer-content')?.textContent,
    hint: document.querySelector('#question-bubble')?.textContent || '',
    prompt: q?.prompt || '',
    ghosts: document.querySelectorAll('.drag-ghost').length,
  };
});
check('topic quiz box matches question type', quizChrome.boxVisible === quizChrome.expectBox, JSON.stringify(quizChrome));
check('quiz hint asks to tap, not drag', /点/.test(quizChrome.hint) && !/拖/.test(quizChrome.hint), quizChrome.hint);

async function clickWrongOption() {
  await page.evaluate(async () => {
    const quiz = await import('./js/quiz.js');
    const q = quiz.getCurrentQuestion();
    document.querySelectorAll('#options .option').forEach(el => { if (el.id === 'wrong-pick') el.removeAttribute('id'); });
    const opt = [...document.querySelectorAll('#options .option')].find(el => String(el.dataset.value) !== String(q.answer));
    if (!opt) throw new Error('没有错误选项');
    opt.id = 'wrong-pick';
  });
  const picked = await page.$eval('#wrong-pick', el => el.dataset.label || el.textContent.trim());
  await page.click('#wrong-pick');
  await page.waitForSelector('#explain-panel:not(.hidden)', { timeout: 5000 });
  const filled = await page.evaluate(() => {
    const box = document.querySelector('#answer-box');
    const visible = !!(box && !box.classList.contains('hidden') && box.getClientRects().length);
    return {
      visible,
      text: document.querySelector('#answer-content')?.textContent,
      wrong: visible
        ? box.classList.contains('wrong')
        : !!document.querySelector('#wrong-pick')?.classList.contains('is-wrong-reveal'),
      locked: [...document.querySelectorAll('#options .option')].every(el => el.disabled),
    };
  });
  return { picked, filled };
}

const firstWrong = await clickWrongOption();
check('first deliberate wrong', firstWrong.filled.wrong && (!firstWrong.filled.visible || firstWrong.filled.text === firstWrong.picked), JSON.stringify(firstWrong));
check('wrong answer locks options', firstWrong.filled.locked);
await page.click('#wrong-pick').catch(() => {});
const scoreAfterWrong = await page.$eval('#score-num', el => el.textContent);
check('repeat click during feedback does not score', scoreAfterWrong === '0', scoreAfterWrong);
await page.click('#btn-skip');
await page.waitForFunction(() => document.querySelector('#explain-panel').classList.contains('hidden')
  && document.querySelector('#answer-content').textContent === '?', { timeout: 5000 });
const secondWrong = await clickWrongOption();
check('second deliberate wrong', secondWrong.filled.wrong && (!secondWrong.filled.visible || secondWrong.filled.text === secondWrong.picked), JSON.stringify(secondWrong));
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
  const picked = await page.$eval('#right-pick', el => el.dataset.label || el.textContent.trim());
  await page.click('#right-pick');
  await page.click('#right-pick').catch(() => {});
  const afterClick = await page.evaluate((label) => {
    const box = document.querySelector('#answer-box');
    const visible = !!(box && !box.classList.contains('hidden') && box.getClientRects().length);
    return {
      visible,
      filled: document.querySelector('#answer-content')?.textContent,
      revealed: !!document.querySelector('#options .option.is-correct-reveal'),
      label,
    };
  }, picked);
  if (afterClick.visible && afterClick.filled !== picked) throw new Error('点击后问号框未显示所选答案: ' + afterClick.filled + ' vs ' + picked);
  if (!afterClick.visible && !afterClick.revealed) throw new Error('语句题点击后没有正确反馈');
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

async function clickPrintTab(sel, text) {
  await page.evaluate((sel, text) => {
    const btn = [...document.querySelectorAll(sel + ' .py-pool-tab')].find(b => b.textContent.includes(text));
    if (!btn) throw new Error('没有打印选项 ' + text);
    btn.click();
  }, sel, text);
}

async function inspectPrintLayout() {
  return page.evaluate(() => {
    const grid = document.querySelector('.ws-grid');
    const items = [...document.querySelectorAll('.ws-q')];
    const compact = items.filter(el => !el.classList.contains('span'));
    const cols = (getComputedStyle(grid).gridTemplateColumns || '').split(' ').filter(Boolean);
    const tops = compact.slice(0, Math.min(compact.length, cols.length)).map(el => Math.round(el.getBoundingClientRect().top));
    const blanks = [...document.querySelectorAll('.ws-blank')].map(el => {
      const style = getComputedStyle(el);
      return {
        width: el.getBoundingClientRect().width,
        em: el.getBoundingClientRect().width / parseFloat(style.fontSize || getComputedStyle(el.parentElement).fontSize),
        grow: style.flexGrow,
      };
    });
    const widths = blanks.map(b => b.width);
    const sheet = document.querySelector('#print-sheet')?.getBoundingClientRect();
    const paper = document.querySelector('.ws-paper')?.getBoundingClientRect();
    const first = items[0]?.getBoundingClientRect();
    const secondRow = items[cols.length]?.getBoundingClientRect();
    const overflow = items.some(el => {
      const r = el.getBoundingClientRect();
      return sheet && (r.right > sheet.right + 2 || r.left < sheet.left - 2);
    });
    return {
      count: items.length,
      colCount: cols.length,
      cols: cols.join(' '),
      firstRowAligned: tops.length >= 2 && tops.every(t => Math.abs(t - tops[0]) <= 4),
      blankCount: blanks.length,
      blankMin: widths.length ? Math.min(...widths) : 0,
      blankMax: widths.length ? Math.max(...widths) : 0,
      blankGrow: blanks.every(b => b.grow === '0'),
      overflow,
      wrap: grid?.classList.contains('wrap') || false,
      leftInset: first && paper ? Math.round(first.left - paper.left) : 0,
      rightInset: items.length && paper ? Math.round(paper.right - items[Math.min(items.length, cols.length) - 1].right) : 0,
      rowGap: first && secondRow ? Math.round(secondRow.top - first.bottom) : 0,
      paperPadX: paper ? Math.round(parseFloat(getComputedStyle(document.querySelector('.ws-paper')).paddingLeft)) : 0,
    };
  });
}

await clickPrintTab('#ws-modes', '自由口算');
await page.waitForFunction(() => (document.querySelector('#print-sheet')?.innerText || '').includes('加法'), { timeout: 5000 });
await page.waitForFunction(() => {
  const canvas = document.getElementById('fx-canvas');
  return !canvas || canvas.style.display === 'none';
}, { timeout: 8000 });
async function shotPaper(name) {
  await page.$eval('#print-sheet', el => el.scrollIntoView({ block: 'start' }));
  const paper = await page.$('.ws-paper');
  if (paper) await paper.screenshot({ path: `${OUT}/${name}` });
  else await page.screenshot({ path: `${OUT}/${name}` });
}
for (const n of [10, 20, 30, 50]) {
  await clickPrintTab('#ws-counts', String(n));
  await page.waitForFunction((need) => document.querySelectorAll('.ws-q').length === need, { timeout: 5000 }, n);
  const layout = await inspectPrintLayout();
  const expectCols = n >= 30 ? 3 : 2;
  check(`oral ${n} uses ${expectCols} columns`, layout.colCount === expectCols && layout.firstRowAligned && !layout.wrap, JSON.stringify(layout));
  check(`oral ${n} blanks stay short`, layout.blankCount > 0 && layout.blankGrow && layout.blankMax - layout.blankMin <= 2 && layout.blankMax <= 64, JSON.stringify(layout));
  if (n === 30 || n === 50) await shotPaper(`print-${n}-preview.png`);
}

await clickPrintTab('#ws-levels', '挑战');
await clickPrintTab('#ws-counts', '30');
await page.waitForFunction(() => document.querySelectorAll('.ws-q').length === 30, { timeout: 5000 });
const hard30 = await inspectPrintLayout();
check('prompt arithmetic 30 stays multi-column', hard30.colCount === 3 && hard30.firstRowAligned && !hard30.wrap, JSON.stringify(hard30));
await shotPaper('print-30-hard-preview.png');

await page.emulateMediaType('print');
await page.setViewport({ width: 794, height: 1123 });
const print30 = await inspectPrintLayout();
check('print media 30 stays multi-column', print30.colCount >= 3 && print30.firstRowAligned && !print30.overflow, JSON.stringify(print30));
check('print media 30 blanks stay short', print30.blankGrow && print30.blankMax - print30.blankMin <= 2 && print30.blankMax <= 56, JSON.stringify(print30));
check('print media 30 has page inset and roomier rows', print30.paperPadX >= 40 && print30.leftInset >= 36 && print30.rowGap >= 14, JSON.stringify(print30));
await page.screenshot({ path: `${OUT}/print-30-printmedia.png`, fullPage: true });
await clickPrintTab('#ws-counts', '50');
await page.waitForFunction(() => document.querySelectorAll('.ws-q').length === 50, { timeout: 5000 });
const print50 = await inspectPrintLayout();
check('print media 50 stays multi-column', print50.colCount >= 3 && print50.firstRowAligned && !print50.overflow, JSON.stringify(print50));
check('print media 50 has page inset and roomier rows', print50.paperPadX >= 40 && print50.leftInset >= 36 && print50.rowGap >= 14, JSON.stringify(print50));
await page.screenshot({ path: `${OUT}/print-50-printmedia.png`, fullPage: true });
await page.emulateMediaType('screen');
await page.setViewport({ width: 1280, height: 900 });

await page.click('#btn-back-print');
await page.evaluate(() => document.querySelector('[data-module="add"]').click());
await page.click('#level-grid .level-card');
await page.click('#btn-start');
await page.waitForSelector('#screen-quiz:not(.hidden) #num-a');
await page.waitForSelector('#screen-quiz:not(.hidden) #question-bubble');
await page.waitForFunction(() => {
  const canvas = document.getElementById('fx-canvas');
  return !canvas || canvas.style.display === 'none';
}, { timeout: 8000 });
const oral = await page.evaluate(() => ({
  a: document.querySelector('#num-a').textContent,
  op: document.querySelector('#num-op').textContent,
  stemHidden: document.querySelector('#quiz-stem').classList.contains('hidden'),
}));
check('free practice still shows a + b', oral.stemHidden && oral.op === '+' && Number(oral.a) >= 1, JSON.stringify(oral));
const oralBox = await page.evaluate(() => {
  const box = document.querySelector('#answer-box');
  return {
    boxVisible: !!(box && !box.classList.contains('hidden') && box.getClientRects().length),
    mark: document.querySelector('#answer-content')?.textContent,
    hint: document.querySelector('#question-bubble')?.textContent || '',
  };
});
check('free practice keeps the answer box', oralBox.boxVisible && oralBox.mark === '?', JSON.stringify(oralBox));
const oralGap = await page.evaluate(() => {
  const opts = [...document.querySelectorAll('#options .option')];
  const a = opts[0]?.getBoundingClientRect();
  const b = opts[1]?.getBoundingClientRect();
  const last = opts[opts.length - 1]?.getBoundingClientRect();
  const dragon = document.querySelector('#dragon')?.getBoundingClientRect();
  return {
    gapX: a && b ? Math.round(b.left - a.right) : 0,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    lastBottom: last ? Math.round(last.bottom) : 0,
    dragonTop: dragon ? Math.round(dragon.top) : 0,
    viewH: window.innerHeight,
  };
});
check('free practice option gap is roomy', oralGap.gapX >= 26 && !oralGap.overflow, JSON.stringify(oralGap));
check('free practice options stay above the dragon', oralGap.lastBottom < oralGap.dragonTop && oralGap.lastBottom < oralGap.viewH, JSON.stringify(oralGap));
const oralBorder = await page.evaluate(() => {
  const colors = [...document.querySelectorAll('#options .option')].map(el => getComputedStyle(el).borderTopColor);
  return { colors, allGray: colors.every(c => c === 'rgb(209, 213, 219)') };
});
check('free practice option borders are light gray', oralBorder.allGray, JSON.stringify(oralBorder));
await page.screenshot({ path: `${OUT}/quiz-free-practice.png` });
await page.evaluate(async () => {
  const quiz = await import('./js/quiz.js');
  const q = quiz.getCurrentQuestion();
  document.querySelectorAll('#options .option').forEach(el => { if (el.id === 'right-pick') el.removeAttribute('id'); });
  const opt = [...document.querySelectorAll('#options .option')].find(el => String(el.dataset.value) === String(q.answer));
  if (!opt) throw new Error('没有正确选项 ' + q.answer);
  opt.id = 'right-pick';
});
const oralPick = await page.$eval('#right-pick', el => el.dataset.label || el.textContent.trim());
await page.click('#right-pick');
const oralFilled = await page.evaluate(() => ({
  text: document.querySelector('#answer-content')?.textContent,
  correct: document.querySelector('#answer-box')?.classList.contains('correct'),
  border: getComputedStyle(document.querySelector('#right-pick')).borderTopColor,
}));
check('free practice click fills the answer box', oralFilled.correct && oralFilled.text === oralPick, JSON.stringify(oralFilled));
check('free practice correct option turns green', oralFilled.border === 'rgb(67, 160, 71)', oralFilled.border);
await page.screenshot({ path: `${OUT}/quiz-free-practice-filled.png` });
await page.click('#btn-quit');
await page.evaluate(() => document.querySelector('[data-module="add"]').click());
const setup2 = await page.$eval('#screen-setup', el => el.innerText);
check('grade 2 setup uses 100以内 baseline', setup2.includes('100') && !/10\s*以内/.test(setup2) && setup2.includes('简单'), setup2.slice(0, 160));
await page.click('#btn-back-home');
await page.click('#btn-challenge');
await page.waitForSelector('#screen-setup:not(.hidden) #level-grid .level-card');
await page.click('#level-grid .level-card');
await page.click('#btn-start');
await page.waitForSelector('#screen-quiz:not(.hidden) .option');
await page.waitForFunction(() => {
  const canvas = document.getElementById('fx-canvas');
  return !canvas || canvas.style.display === 'none';
}, { timeout: 8000 });
const challengeChrome = await page.evaluate(() => {
  const box = document.querySelector('#answer-box');
  return {
    boxVisible: !!(box && !box.classList.contains('hidden') && box.getClientRects().length),
    mark: document.querySelector('#answer-content')?.textContent,
    hint: document.querySelector('#question-bubble')?.textContent || '',
    ghosts: document.querySelectorAll('.drag-ghost').length,
  };
});
check('challenge keeps the answer box', challengeChrome.boxVisible && challengeChrome.mark === '?', JSON.stringify(challengeChrome));
check('challenge has no drag ghost', challengeChrome.ghosts === 0);
const challengeGap = await page.evaluate(() => {
  const opts = [...document.querySelectorAll('#options .option')];
  const a = opts[0]?.getBoundingClientRect();
  const b = opts[1]?.getBoundingClientRect();
  return {
    gapX: a && b ? Math.round(b.left - a.right) : 0,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
});
check('challenge option gap is roomy', challengeGap.gapX >= 26 && !challengeGap.overflow, JSON.stringify(challengeGap));
await page.screenshot({ path: `${OUT}/quiz-challenge.png` });
await page.evaluate(async () => {
  const quiz = await import('./js/quiz.js');
  const q = quiz.getCurrentQuestion();
  document.querySelectorAll('#options .option').forEach(el => { if (el.id === 'right-pick') el.removeAttribute('id'); });
  const opt = [...document.querySelectorAll('#options .option')].find(el => String(el.dataset.value) === String(q.answer));
  if (!opt) throw new Error('没有正确选项 ' + q.answer);
  opt.id = 'right-pick';
});
const challengePick = await page.$eval('#right-pick', el => el.dataset.label || el.textContent.trim());
await page.click('#right-pick');
const challengeFilled = await page.evaluate(() => ({
  text: document.querySelector('#answer-content')?.textContent,
  correct: document.querySelector('#answer-box')?.classList.contains('correct'),
  score: document.querySelector('#score-num')?.textContent,
}));
check('challenge click fills the answer box', challengeFilled.correct && challengeFilled.text === challengePick && challengeFilled.score === '1', JSON.stringify(challengeFilled));
await page.screenshot({ path: `${OUT}/quiz-challenge-filled.png` });
await page.click('#btn-quit');

async function optionChrome(sel) {
  return page.evaluate((selector) => {
    const opts = [...document.querySelectorAll(selector)];
    const a = opts[0]?.getBoundingClientRect();
    const b = opts[1]?.getBoundingClientRect();
    const colors = opts.map(el => getComputedStyle(el).borderTopColor);
    return {
      count: opts.length,
      gapX: a && b && Math.abs(a.top - b.top) < 8 ? Math.round(b.left - a.right) : 0,
      gapY: (() => {
        if (!a) return 0;
        const below = opts.map(el => el.getBoundingClientRect()).find(r => r.top >= a.bottom - 1);
        return below ? Math.round(below.top - a.bottom) : 0;
      })(),
      allGray: colors.length > 0 && colors.every(c => c === 'rgb(209, 213, 219)'),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  }, sel);
}

await page.evaluate(() => document.querySelector('[data-module="py"]').click());
await page.waitForSelector('#screen-pinyin:not(.hidden) #py-btn-listen');
await page.click('#py-btn-listen');
await page.waitForSelector('#py-game:not(.hidden) .py-option');
const pyChrome = await optionChrome('#py-options .py-option');
check('pinyin option gap and gray borders', pyChrome.count >= 2 && (pyChrome.gapX >= 24 || pyChrome.gapY >= 24) && pyChrome.allGray && !pyChrome.overflow, JSON.stringify(pyChrome));
await page.screenshot({ path: `${OUT}/quiz-pinyin-options.png` });
await page.click('#btn-back-py');
await page.waitForSelector('#py-home:not(.hidden)');
await page.click('#btn-back-py');
await page.waitForSelector('#screen-home:not(.hidden)');

await page.evaluate(() => document.querySelector('[data-module="en"]').click());
await page.waitForSelector('#screen-english:not(.hidden) #en-btn-letter');
await page.click('#en-btn-letter');
await page.waitForSelector('#en-game:not(.hidden) .en-option');
const enChrome = await optionChrome('#en-options .en-option');
check('english option gap and gray borders', enChrome.count >= 2 && (enChrome.gapX >= 24 || enChrome.gapY >= 24) && enChrome.allGray && !enChrome.overflow, JSON.stringify(enChrome));
await page.screenshot({ path: `${OUT}/quiz-english-options.png` });
await page.click('#btn-back-en');
await page.waitForSelector('#en-right-home:not(.hidden)');
await page.click('#btn-back-en');
await page.waitForSelector('#screen-home:not(.hidden)');

await page.evaluate(() => document.querySelector('[data-module="split"]').click());
await page.waitForSelector('#screen-split:not(.hidden) #sp-btn-make');
await page.click('#sp-btn-make');
await page.waitForSelector('#sp-game:not(.hidden) .py-option');
const spChrome = await optionChrome('#sp-options .py-option');
check('split option gap and gray borders', spChrome.count >= 2 && (spChrome.gapX >= 24 || spChrome.gapY >= 24) && spChrome.allGray && !spChrome.overflow, JSON.stringify(spChrome));
await page.screenshot({ path: `${OUT}/quiz-split-options.png` });
await page.click('#btn-back-split');
await page.waitForSelector('#sp-home:not(.hidden)');
await page.click('#btn-back-split');
await page.waitForSelector('#screen-home:not(.hidden)');

for (const mod of ['eq', 'puzzle']) {
  await page.evaluate((m) => document.querySelector(`[data-module="${m}"]`).click(), mod);
  await page.waitForFunction((m) => {
    const map = { eq: 'setup', puzzle: 'puzzle' };
    const el = document.querySelector('#screen-' + map[m]);
    return el && !el.classList.contains('hidden');
  }, {}, mod);
  const back = { eq: '#btn-back-home', puzzle: '#btn-back-puzzle' }[mod];
  await page.click(back);
}
check('equation and puzzle still open', true);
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
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'networkidle2', timeout: 30000 });
await page.click('#btn-today');
await page.waitForSelector('#screen-today:not(.hidden)');
await page.waitForFunction(() => document.querySelector('#today-chapters')?.textContent.includes('分类与整理'), { timeout: 10000 });
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('[data-topic]')].find(b => b.textContent.includes('分类与整理'));
  if (!btn) throw new Error('没有分类与整理');
  btn.click();
});
await page.waitForSelector('#screen-quiz:not(.hidden) .option');
const sortDesktop = await page.evaluate(() => {
  const box = document.querySelector('#answer-box');
  const prompt = document.querySelector('#quiz-prompt');
  return {
    boxVisible: !!(box && !box.classList.contains('hidden') && box.getClientRects().length),
    prompt: prompt?.textContent || '',
    promptSize: prompt ? parseFloat(getComputedStyle(prompt).fontSize) : 0,
    hint: document.querySelector('#question-bubble')?.textContent || '',
  };
});
check('分类与整理 desktop hides the answer box', !sortDesktop.boxVisible && sortDesktop.prompt.length > 0, JSON.stringify(sortDesktop));
check('分类与整理 hint is tap-to-answer', /点/.test(sortDesktop.hint) && !/拖/.test(sortDesktop.hint) && !/问号框/.test(sortDesktop.hint), sortDesktop.hint);
check('分类与整理 prompt font is enlarged', sortDesktop.promptSize >= 26, String(sortDesktop.promptSize));
const sortDesktopGap = await page.evaluate(() => {
  const opts = [...document.querySelectorAll('#options .option')];
  const a = opts[0]?.getBoundingClientRect();
  const b = opts[1]?.getBoundingClientRect();
  const c = opts[2]?.getBoundingClientRect();
  return {
    gapX: a && b ? Math.round(b.left - a.right) : 0,
    gapY: a && c ? Math.round(c.top - a.bottom) : 0,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
});
check('分类与整理 desktop option gap is roomy', sortDesktopGap.gapX >= 24 && sortDesktopGap.gapY >= 24 && !sortDesktopGap.overflow, JSON.stringify(sortDesktopGap));
const sortBorder = await page.evaluate(() => {
  const colors = [...document.querySelectorAll('#options .option')].map(el => getComputedStyle(el).borderTopColor);
  return { colors, allGray: colors.every(c => c === 'rgb(209, 213, 219)') };
});
check('分类与整理 option borders are light gray', sortBorder.allGray, JSON.stringify(sortBorder));
await page.screenshot({ path: `${OUT}/quiz-sort-desktop.png` });
await page.evaluate(async () => {
  const quiz = await import('./js/quiz.js');
  const q = quiz.getCurrentQuestion();
  document.querySelectorAll('#options .option').forEach(el => { if (el.id === 'right-pick') el.removeAttribute('id'); });
  const opt = [...document.querySelectorAll('#options .option')].find(el => String(el.dataset.value) === String(q.answer));
  if (!opt) throw new Error('没有正确选项 ' + q.answer);
  opt.id = 'right-pick';
});
const sortPick = await page.$eval('#right-pick', el => el.dataset.label || el.textContent.trim());
await page.click('#right-pick');
const sortFilled = await page.evaluate(() => ({
  boxVisible: !document.querySelector('#answer-box')?.classList.contains('hidden') && !!document.querySelector('#answer-box')?.getClientRects().length,
  revealed: document.querySelector('#right-pick')?.classList.contains('is-correct-reveal'),
  score: document.querySelector('#score-num')?.textContent,
}));
check('分类与整理 click marks the chosen option', !sortFilled.boxVisible && sortFilled.revealed && sortFilled.score === '1', JSON.stringify(sortFilled));
await page.screenshot({ path: `${OUT}/quiz-sort-desktop-filled.png` });

await page.setViewport({ width: 390, height: 844 });
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.click('#btn-today');
await page.waitForSelector('#screen-today:not(.hidden)');
await page.waitForFunction(() => document.querySelector('#today-chapters')?.textContent.includes('分类与整理'), { timeout: 10000 });
await page.screenshot({ path: `${OUT}/today-mobile.png` });
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('[data-topic]')].find(b => b.textContent.includes('分类与整理'));
  if (!btn) throw new Error('没有分类与整理');
  btn.click();
});
await page.waitForSelector('#screen-quiz:not(.hidden) .option');
const sortMobile = await page.evaluate(() => {
  const box = document.querySelector('#answer-box');
  const prompt = document.querySelector('#quiz-prompt');
  const opts = [...document.querySelectorAll('#options .option')];
  const a = opts[0]?.getBoundingClientRect();
  const b = opts[1]?.getBoundingClientRect();
  const last = opts[opts.length - 1]?.getBoundingClientRect();
  const dragon = document.querySelector('#dragon')?.getBoundingClientRect();
  return {
    boxVisible: !!(box && !box.classList.contains('hidden') && box.getClientRects().length),
    prompt: prompt?.textContent || '',
    promptSize: prompt ? parseFloat(getComputedStyle(prompt).fontSize) : 0,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    gapX: a && b && Math.abs(a.top - b.top) < 8 ? Math.round(b.left - a.right) : 0,
    gapY: (() => {
      if (!a) return 0;
      const below = opts.map(el => el.getBoundingClientRect()).find(r => r.top >= a.bottom - 1);
      return below ? Math.round(below.top - a.bottom) : 0;
    })(),
    lastBottom: last ? Math.round(last.bottom) : 0,
    dragonTop: dragon ? Math.round(dragon.top) : 0,
    viewH: window.innerHeight,
  };
});
check('分类与整理 mobile hides the answer box', !sortMobile.boxVisible && sortMobile.prompt.length > 0, JSON.stringify(sortMobile));
check('分类与整理 mobile prompt stays readable', sortMobile.promptSize >= 24 && !sortMobile.overflow, JSON.stringify(sortMobile));
check('分类与整理 mobile option gap is roomy', (sortMobile.gapX === 0 || sortMobile.gapX >= 24) && (sortMobile.gapY === 0 || sortMobile.gapY >= 24) && (sortMobile.gapX >= 24 || sortMobile.gapY >= 24) && sortMobile.lastBottom < sortMobile.viewH, JSON.stringify(sortMobile));
await page.screenshot({ path: `${OUT}/quiz-sort-mobile.png` });
await page.click('#btn-quit');
await page.evaluate(() => document.querySelector('[data-module="add"]').click());
await page.waitForSelector('#screen-setup:not(.hidden) #level-grid .level-card');
await page.click('#level-grid .level-card');
await page.click('#btn-start');
await page.waitForSelector('#screen-quiz:not(.hidden) #num-a');
const oralMobile = await page.evaluate(() => {
  const opts = [...document.querySelectorAll('#options .option')];
  const a = opts[0]?.getBoundingClientRect();
  const b = opts[1]?.getBoundingClientRect();
  const c = opts[2]?.getBoundingClientRect();
  const last = opts[opts.length - 1]?.getBoundingClientRect();
  const dragon = document.querySelector('#dragon')?.getBoundingClientRect();
  return {
    gapX: a && b ? Math.round(b.left - a.right) : 0,
    gapY: a && c ? Math.round(c.top - a.bottom) : 0,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    lastBottom: last ? Math.round(last.bottom) : 0,
    dragonTop: dragon ? Math.round(dragon.top) : 0,
    viewH: window.innerHeight,
  };
});
check('free practice mobile option gap is roomy', oralMobile.gapX >= 26 && oralMobile.gapY >= 26 && !oralMobile.overflow, JSON.stringify(oralMobile));
check('free practice mobile options stay visible', oralMobile.lastBottom < oralMobile.viewH && oralMobile.lastBottom < oralMobile.dragonTop + 40, JSON.stringify(oralMobile));
await page.screenshot({ path: `${OUT}/quiz-free-practice-mobile.png` });

} catch (e) {
  notes.push('THREW ' + e.message);
} finally {
  console.log(notes.join('\n'));
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'NO ERRORS');
  await browser.close();
}
process.exit(notes.some(n => n.startsWith('FAIL') || n.startsWith('THREW')) || errors.some(e => e.startsWith('pageerror')) ? 1 : 0);
