// 拼音 / 英语数据与音频完整性自测（纯 Node，无需浏览器）
// 覆盖：标调规则、拼读音节数据、内容池音频、26 字母例词音频、拼读音撞音、生成脚本与数据是否漂移
import { existsSync, readFileSync } from 'fs';

// 模块里有浏览器 API 引用（audio.js 初始化语音列表），导入前补最小桩
globalThis.window = {
  speechSynthesis: { getVoices: () => [], cancel() {}, speak() {}, onvoiceschanged: null },
  addEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};
globalThis.document = {
  addEventListener() {},
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, appendChild() {}, style: {}, dataset: {} }),
  body: { appendChild() {}, classList: { add() {}, remove() {} } },
  dispatchEvent() {},
};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.CustomEvent = class { constructor(type) { this.type = type; } };

const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`);

const { POOLS, SYLLABLES, toneFinal, finalLabel, sylLabel, audioFile } = await import('../js/pinyin.js');
const { LETTERS, WORDS, FAMILIES } = await import('../js/english-data.js');
// 新增模块也要能正常加载（语法 / 依赖检查）
for (const f of ['../js/english.js', '../js/split.js', '../js/puzzle.js', '../js/worksheet.js']) {
  try { await import(f); check(`模块可加载：${f.replace('../js/', '')}`, true); }
  catch (e) { check(`模块可加载：${f.replace('../js/', '')}`, false, e.message); }
}

const TONE = /[āáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ]/;
const PINYIN_DIR = 'assets/audio/pinyin';
const EN_DIR = 'assets/audio/english';

// ---------- 1. 标调规则（主元音） ----------
const TONE_CASES = [
  ['a', ['ā', 'á', 'ǎ', 'à']], ['o', ['ō', 'ó', 'ǒ', 'ò']], ['e', ['ē', 'é', 'ě', 'è']],
  ['i', ['ī', 'í', 'ǐ', 'ì']], ['u', ['ū', 'ú', 'ǔ', 'ù']], ['ü', ['ǖ', 'ǘ', 'ǚ', 'ǜ']],
  ['ai', ['āi', 'ái', 'ǎi', 'ài']], ['ei', ['ēi', 'éi', 'ěi', 'èi']], ['ui', ['uī', 'uí', 'uǐ', 'uì']],
  ['ao', ['āo', 'áo', 'ǎo', 'ào']], ['ou', ['ōu', 'óu', 'ǒu', 'òu']], ['iu', ['iū', 'iú', 'iǔ', 'iù']],
  ['ie', ['iē', 'ié', 'iě', 'iè']], ['üe', ['üē', 'üé', 'üě', 'üè']], ['ue', ['uē', 'ué', 'uě', 'uè']],
  ['er', ['ēr', 'ér', 'ěr', 'èr']], ['an', ['ān', 'án', 'ǎn', 'àn']], ['en', ['ēn', 'én', 'ěn', 'èn']],
  ['in', ['īn', 'ín', 'ǐn', 'ìn']], ['un', ['ūn', 'ún', 'ǔn', 'ùn']], ['ün', ['ǖn', 'ǘn', 'ǚn', 'ǜn']],
  ['ang', ['āng', 'áng', 'ǎng', 'àng']], ['eng', ['ēng', 'éng', 'ěng', 'èng']],
  ['ing', ['īng', 'íng', 'ǐng', 'ìng']], ['ong', ['ōng', 'óng', 'ǒng', 'òng']],
];
const toneBad = [];
for (const [fin, expected] of TONE_CASES) {
  for (let t = 1; t <= 4; t++) {
    const got = toneFinal(fin, t);
    if (got !== expected[t - 1]) toneBad.push(`${fin}+${t} → ${got}（应为 ${expected[t - 1]}）`);
  }
}
check('标调规则：有 a 找 a，没 a 找 o e，i u 并列标在后', toneBad.length === 0, toneBad.join('；'));

// ---------- 2. 拼读音节 ----------
const noTone = SYLLABLES.filter(s => !TONE.test(s.py)).map(s => `${s.ini}+${s.fin}${s.tone}=${s.py}`);
check('拼读音节全部带声调符号', noTone.length === 0, noTone.join(', '));
const dupChars = SYLLABLES.map(s => s.char).filter((c, i, arr) => arr.indexOf(c) !== i);
check('拼读例字不重复', dupChars.length === 0, dupChars.join(','));
check('整体认读不混进可拼读音节（y 不作声母）', SYLLABLES.every(s => s.ini !== 'y'));
const sylMissing = SYLLABLES.filter(s => !existsSync(`${PINYIN_DIR}/${s.file}.mp3`)).map(s => s.file);
check(`拼读音节音频齐全（${SYLLABLES.length} 个）`, sylMissing.length === 0, sylMissing.join(', '));
const labelBad = SYLLABLES.filter(s => !sylLabel(s).includes('+') || !TONE.test(finalLabel(s))).map(s => sylLabel(s));
check('拼读题干 = 声母 + 带调韵母', labelBad.length === 0, labelBad.join(', '));
// 雪 / 缺：j/q/x 后的 üe 写作 ue，但题干要还原成 üe
const xue = SYLLABLES.find(s => s.char === '雪');
const que = SYLLABLES.find(s => s.char === '缺');
check('雪 = x + üě（写作 xuě）', xue && sylLabel(xue) === 'x + üě' && xue.py === 'xuě', xue ? `${sylLabel(xue)} / ${xue.py}` : 'not found');
check('缺 = q + üē（第一声）', que && que.tone === 1 && que.py === 'quē', que ? `${sylLabel(que)} / ${que.py}` : 'not found');

// ---------- 3. 内容池 ----------
const poolMissing = [];
for (const [key, pool] of Object.entries(POOLS)) {
  if (pool.items.length < 4) poolMissing.push(`${key} 只有 ${pool.items.length} 个条目（不够出 3 个干扰项）`);
  for (const py of pool.items) {
    if (!existsSync(audioFile(py, 1).replace('./', ''))) poolMissing.push(`${key}:${py}`);
    for (let t = 1; t <= 4; t++) {
      if (/^[aoeiuü]$/.test(py) && !existsSync(audioFile(py, t).replace('./', ''))) poolMissing.push(`${key}:${py}${t}`);
    }
  }
}
check('内容池音频齐全且够出干扰项', poolMissing.length === 0, poolMissing.join(', '));

// ---------- 4. 英语字母 ----------
check('26 个字母', LETTERS.length === 26);
const letterBad = LETTERS.filter(L => !L.sound || !L.say || !L.example || !L.zh || !L.emoji).map(L => L.u);
check('字母字段完整（音标 / TTS 兜底 / 例词 / 中文 / 表情）', letterBad.length === 0, letterBad.join(','));
const enMissing = [];
for (const L of LETTERS) {
  for (const f of [`letter-${L.l}`, `sound-${L.l}`, `word-${L.example}`]) {
    if (!existsSync(`${EN_DIR}/${f}.mp3`)) enMissing.push(f);
  }
}
check('字母名 / 拼读音 / 例词音频齐全', enMissing.length === 0, enMissing.join(', '));
// 拼读音撞音：音频字节完全相同 = 题目会出现两个正确答案，只允许 c/k（同为 /k/）
const md5 = (f) => readFileSync(f);
const seen = new Map();
const collide = [];
for (const L of LETTERS) {
  const f = `${EN_DIR}/sound-${L.l}.mp3`;
  if (!existsSync(f)) continue;
  const key = md5(f).toString('base64');
  if (seen.has(key)) collide.push([seen.get(key), L.l]);
  else seen.set(key, L.l);
}
const illegal = collide.filter(([a, b]) => !([a, b].includes('c') && [a, b].includes('k')));
check('拼读音无撞音（c/k 同为 /k/ 除外）', illegal.length === 0, illegal.map(p => p.join('≈')).join(', '));

// ---------- 5. 英语单词 ----------
const cats = Object.entries(WORDS);
check('6 个分类 × 10 词', cats.length === 6 && cats.every(([, c]) => c.items.length === 10), cats.map(([k, c]) => `${k}:${c.items.length}`).join(' '));
const allWords = cats.flatMap(([, c]) => c.items);
const wordMissing = allWords.filter(w => !existsSync(`${EN_DIR}/word-${w.en}.mp3`)).map(w => w.en);
check('60 个单词音频齐全', wordMissing.length === 0, wordMissing.join(', '));
const dupEn = allWords.map(w => w.en).filter((e, i, arr) => arr.indexOf(e) !== i);
check('单词不重复', dupEn.length === 0, dupEn.join(','));
const zhDup = cats.flatMap(([k, c]) => {
  const zhs = c.items.map(w => w.zh);
  return zhs.filter((z, i) => zhs.indexOf(z) !== i).map(z => `${k}:${z}`);
});
check('同分类内中文不重复（干扰项无歧义）', zhDup.length === 0, zhDup.join(','));
const ipaBad = allWords.filter(w => !/^\/.+\/$/.test(w.ipa)).map(w => w.en);
check('音标格式统一为 /…/', ipaBad.length === 0, ipaBad.join(','));

// ---------- 6. 词族拼词 ----------
check('6 个词族 × 4 词', FAMILIES.length === 6 && FAMILIES.every(f => f.items.length === 4));
const famBad = [];
const famMissing = [];
const famDrift = [];
const genEnSrc = readFileSync('tools/gen-english-audio.mjs', 'utf8');
for (const fam of FAMILIES) {
  const onsets = fam.items.map(i => i.en.slice(0, i.en.length - fam.tail.length));
  if (!fam.items.every(i => i.en.endsWith(fam.tail))) famBad.push(`${fam.tail} 词尾不一致`);
  if (onsets.some(o => !o)) famBad.push(`${fam.tail} 有空首字母`);
  if (new Set(onsets).size !== onsets.length) famBad.push(`${fam.tail} 首字母重复`);
  if (new Set(fam.items.map(i => i.zh)).size !== fam.items.length) famBad.push(`${fam.tail} 中文重复`);
  for (const i of fam.items) {
    if (!existsSync(`${EN_DIR}/word-${i.en}.mp3`)) famMissing.push(i.en);
    if (!genEnSrc.includes(`'${i.en}'`)) famDrift.push(i.en);
  }
}
check('词族数据自洽（词尾 / 首字母 / 中文不重复）', famBad.length === 0, famBad.join('；'));
check('词族单词音频齐全', famMissing.length === 0, famMissing.join(','));
check('英语音频脚本覆盖词族单词', famDrift.length === 0, famDrift.join(','));

// ---------- 7. 生成脚本与数据不漂移 ----------
const genEn = readFileSync('tools/gen-english-audio.mjs', 'utf8');
const genPy = readFileSync('tools/gen-pinyin-audio.mjs', 'utf8');
const driftEn = [...allWords.map(w => w.en), ...LETTERS.map(L => L.example)].filter(w => !genEn.includes(`'${w}'`));
check('英语音频脚本覆盖全部单词与例词', driftEn.length === 0, driftEn.join(','));
const driftPy = SYLLABLES.filter(s => !genPy.includes(`'${s.file}'`)).map(s => s.file);
check('拼音音频脚本覆盖全部拼读音节', driftPy.length === 0, driftPy.join(','));

console.log(results.join('\n'));
const failed = results.filter(r => r.startsWith('FAIL')).length;
console.log(`${results.length - failed}/${results.length} PASS`);
process.exit(failed ? 1 : 0);
