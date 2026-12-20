// 册次难度：1上到3下，每个口算模块都有简单/进阶/挑战，并能稳定出题、解析。
// 用法：node tools/test-levels.mjs
import { generateQuestions } from '../js/questions.js';
import { buildExplanation } from '../js/explain.js';
import {
  VOLUMES, allTierRows, findTier, levelLabel, resolveVolume, specForLevel, tiersFor,
} from '../js/levels.js';

const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`);
const MODULES = ['add', 'sub', 'mult', 'div', 'eq'];
const BAD = /NaN|undefined|Infinity/;
const NEG = /=\s*[-−]\d/;

check('未选册回落到一年级上册', resolveVolume(null).key === '1上' && resolveVolume(null).fallback);
check('二年级下册键名', resolveVolume({ grade: 2, semester: '下' }).key === '2下');

for (const module of MODULES) {
  for (const volume of VOLUMES) {
    const grade = Number(volume[0]);
    const semester = volume[1];
    const tiers = tiersFor(module, grade, semester);
    check(`${volume} ${module} 有三档`, tiers.length === 3, String(tiers.length));
    check(`${volume} ${module} 档名是简单进阶挑战`, tiers.map(t => t.name).join('/') === '简单/进阶/挑战');
    const ids = tiers.map(t => t.id);
    check(`${volume} ${module} 三档 id 不同`, new Set(ids).size === 3, ids.join(','));
  }
}

// 防刷星：二年级、三年级各册的简单档，不能再回到一年级上册的 10 以内加减。
for (const volume of ['2上', '2下', '3上', '3下']) {
  const grade = Number(volume[0]);
  const semester = volume[1];
  for (const module of ['add', 'sub']) {
    const easy = tiersFor(module, grade, semester)[0];
    check(`${volume} ${module} 简单档不是 10 以内`, easy.id !== 10 && !/10以内/.test(easy.scope), easy.scope);
  }
}
check('一年级下册加法简单档已离开 10 以内', tiersFor('add', 1, '下')[0].id !== 10);
check('二年级上册乘法从 2～6 口诀起步', tiersFor('mult', 2, '上')[0].scope.includes('2～6'));
check('二年级下册除法挑战是有余数应用', tiersFor('div', 2, '下')[2].scope.includes('余数'));
check('三年级上册加法挑战是混合运算', tiersFor('add', 3, '上')[2].scope.includes('混合'));
check('三年级下册除法进入一位数除法', tiersFor('div', 3, '下')[1].scope.includes('一位'));

check('旧难度 10 仍按 10 以内出题', specForLevel('add', 10).kind === 'legacy' && specForLevel('add', 10).level === 10);
check('旧报告标签仍是 10 以内', levelLabel('add', 10) === '10 以内');
check('新难度有中文范围标签', levelLabel('add', 21).includes('进位'));
check('旧存档 add_100 仍能找到标签', !!findTier('add', 100) && levelLabel('mult', 100).length > 0);

function optionCount(q) {
  return Array.isArray(q.options) ? new Set(q.options.map(String)).size : 0;
}

function answerOk(q) {
  if (q.kind === 'remainder') {
    return q.answer === `${q.quot} 余 ${q.rem}` && q.rem > 0 && q.rem < q.b && q.a === q.b * q.quot + q.rem;
  }
  if (q.kind === 'chain') {
    return q.op === '+' ? q.answer === q.a + q.b + q.c : q.answer === q.a - q.b - q.c && q.answer >= 0;
  }
  if (q.kind === 'mix') {
    return Number.isInteger(q.answer) && q.answer >= 0 && String(q.prompt || '').length > 0;
  }
  if (q.op === 'eq') {
    const { form, a, b, answer } = q;
    return form === 'x+a' ? a + answer === b
      : form === 'x-a' ? answer - a === b
      : form === 'a×x' ? a * answer === b
      : answer / a === b;
  }
  const expect = { '+': q.a + q.b, '−': q.a - q.b, '×': q.a * q.b, '÷': q.a / q.b }[q.op];
  return q.answer === expect && (q.op !== '−' || q.a > q.b) && (q.op !== '÷' || q.a % q.b === 0);
}

for (const row of allTierRows()) {
  const qs = [];
  for (let i = 0; i < 25; i++) qs.push(...generateQuestions(row.module, row.id, 8));
  let ok = true;
  let bad = '';
  for (const q of qs) {
    if (optionCount(q) !== 4) { ok = false; bad = `选项不是 4 个：${q.prompt || `${q.a}${q.op}${q.b}`}`; break; }
    if (!answerOk(q)) { ok = false; bad = `答案不对：${JSON.stringify({ a: q.a, b: q.b, op: q.op, answer: q.answer, prompt: q.prompt })}`; break; }
    const ex = buildExplanation(q);
    const steps = ex?.steps || [];
    const final = steps[steps.length - 1];
    const text = steps.map(s => `${s.text} ${s.math}`).join(' | ');
    if (steps.length < 2 || !final?.final || BAD.test(text) || NEG.test(text)) {
      ok = false; bad = `解析异常：${q.prompt || `${q.a}${q.op}${q.b}`} → ${text}`;
      break;
    }
    if (typeof q.answer === 'number' && !String(final.math).includes(String(q.answer))) {
      ok = false; bad = `解析未落到答案：${q.prompt || `${q.a}${q.op}${q.b}`} → ${final.math}`;
      break;
    }
  }
  check(`${row.volume} ${row.module} ${row.name} · ${row.scope}`, ok, bad);
}

// 抽查各册简单档的取值，确认没有退回过低范围。
const add2 = [];
for (let i = 0; i < 40; i++) add2.push(...generateQuestions('add', tiersFor('add', 2, '上')[0].id, 10));
check('二年级上册加法简单档出现两位数', add2.some(q => q.a >= 11 || q.b >= 11));

const mul2 = [];
for (let i = 0; i < 30; i++) mul2.push(...generateQuestions('mult', tiersFor('mult', 2, '上')[0].id, 8));
check('二年级上册乘法简单档落在 2～6', mul2.every(q => (q.a >= 2 && q.a <= 6) || (q.b >= 2 && q.b <= 6)));

const rem = generateQuestions('div', tiersFor('div', 2, '下')[1].id, 12);
check('有余数除法给出文字答案和题干', rem.every(q => q.kind === 'remainder' && /余/.test(String(q.answer)) && q.prompt));

const mix = generateQuestions('add', tiersFor('add', 3, '上')[2].id, 12);
check('三年级上册混合运算带题干', mix.every(q => q.kind === 'mix' && q.prompt && q.answer >= 0));

console.log(results.join('\n'));
const failed = results.filter(r => r.startsWith('FAIL'));
console.log(failed.length ? `\n${failed.length} 项失败` : `\n全部通过（${results.length} 项）`);
process.exit(failed.length ? 1 : 0);
