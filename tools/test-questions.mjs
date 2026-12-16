// 题目规则校验：加/减/乘/除/方程 × 10/20/100 以内，校验取值范围、答案正确性、解析引擎无负数/无 undefined
// 规则：「N 以内」= 两个数都在 1~N 之间（加减法的和/差可以超过 N）
// 用法：node tools/test-questions.mjs
import { readFileSync } from 'fs';

// 浏览器端 ES Module 无依赖，用 data: URL 直接加载，无需浏览器
const load = async (p) => import('data:text/javascript;base64,' + readFileSync(p).toString('base64'));
const { generateQuestions } = await load('js/questions.js');
const { buildExplanation } = await load('js/explain.js');

const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`);
const BATCHES = 400, PER = 20;
const sample = (module, level) => {
  const all = [];
  for (let i = 0; i < BATCHES; i++) all.push(...generateQuestions(module, level, PER));
  return all;
};
const NEG = /=\s*[-−]\d/; // 解析步骤里出现负数结果
const BAD = /NaN|undefined|Infinity/;

for (const module of ['add', 'sub', 'mult', 'div', 'eq']) {
  for (const level of [10, 20, 100]) {
    const qs = sample(module, level);
    let rangeOk = true, answerOk = true, explainOk = true, bad = '';

    for (const q of qs) {
      // 1. 取值范围：两个数都在 level 以内
      if (!(Number.isInteger(q.a) && Number.isInteger(q.b) && q.a >= 1 && q.b >= 1 && q.a <= level && q.b <= level)) {
        rangeOk = false; bad = `${q.a} ${q.op} ${q.b}`;
        break;
      }
      // 2. 答案正确（减法要求被减数大于减数；方程按四种形式代入验证）
      const expect = { '+': q.a + q.b, '−': q.a - q.b, '×': q.a * q.b, '÷': q.a / q.b }[q.op];
      if (q.op === 'eq') {
        const { form, a, b, answer } = q;
        const ok = form === 'x+a' ? a + answer === b
          : form === 'x-a' ? answer - a === b
          : form === 'a×x' ? a * answer === b
          : answer / a === b;
        if (!ok) { answerOk = false; bad = `eq ${form} a=${a} b=${b} x=${answer}`; break; }
      } else if (q.answer !== expect || (q.op === '−' && !(q.a > q.b))) {
        answerOk = false; bad = `${q.a} ${q.op} ${q.b} = ${q.answer}（应为 ${expect}）`;
        break;
      }

      // 3. 解析引擎：步骤完整、无负数中间结果、最终答案正确
      const ex = buildExplanation(q);
      const steps = ex?.steps || [];
      const final = steps[steps.length - 1];
      if (steps.length < 2 || !final?.final || !String(final.math).includes(String(q.answer))) {
        explainOk = false; bad = `解析不完整：${q.a} ${q.op} ${q.b}`;
        break;
      }
      const text = steps.map(s => `${s.text} ${s.math}`).join(' | ');
      if (NEG.test(text) || BAD.test(text)) {
        explainOk = false; bad = `解析出现负数/异常：${q.a} ${q.op} ${q.b} → ${text}`;
        break;
      }
    }
    check(`${module} ${level} 以内 · 取值范围`, rangeOk, bad);
    check(`${module} ${level} 以内 · 答案正确`, answerOk, bad);
    check(`${module} ${level} 以内 · 解析无负数`, explainOk, bad);
  }
}

// ---------- 新规则覆盖度：「N 以内」= 两个数都在 N 以内 ----------
const stats = (qs) => ({
  maxA: Math.max(...qs.map(q => q.a)), maxB: Math.max(...qs.map(q => q.b)),
  minA: Math.min(...qs.map(q => q.a)), minB: Math.min(...qs.map(q => q.b)),
  maxAns: Math.max(...qs.map(q => q.answer)),
});

const add10 = sample('add', 10), add20 = sample('add', 20);
const sub10 = sample('sub', 10), sub20 = sample('sub', 20);
const s10 = stats(add10), s20 = stats(add20), t10 = stats(sub10), t20 = stats(sub20);

check('加法10以内：加数可达 10', s10.maxA === 10 && s10.maxB === 10, `maxA=${s10.maxA} maxB=${s10.maxB}`);
check('加法10以内：和可以超过 10', s10.maxAns > 10, `maxSum=${s10.maxAns}`);
check('加法20以内：加数可达 20', s20.maxA === 20 && s20.maxB === 20, `maxA=${s20.maxA} maxB=${s20.maxB}`);
check('加法20以内：出现两位数加数', add20.some(q => q.a >= 11) && add20.some(q => q.b >= 11));
check('减法10以内：两数都在 10 以内', t10.maxA === 10 && t10.maxB <= 9, `maxA=${t10.maxA} maxB=${t10.maxB}`);
check('减法20以内：被减数可达 20', t20.maxA === 20, `maxA=${t20.maxA}`);
check('减法20以内：减数可为两位数', t20.maxB >= 10 && sub20.some(q => q.b >= 10), `maxB=${t20.maxB}`);

// ---------- 除法取值 + 九九口诀查表 ----------
const div10 = sample('div', 10);
check('除法10以内：被除数不超过 10', Math.max(...div10.map(q => q.a)) <= 10, `maxA=${Math.max(...div10.map(q => q.a))}`);

const tipOf = (q) => buildExplanation(q).steps.map(s => s.text).join(' | ');
check('乘法口诀正确（2×4 → 二四得八）', tipOf({ a: 2, b: 4, op: '×', answer: 8 }).includes('二四得八'));
check('除法口诀正确（8÷2 → 二四得八）', tipOf({ a: 8, b: 2, op: '÷', answer: 4 }).includes('二四得八'));

let tipBad = '';
for (let a = 1; a <= 9 && !tipBad; a++) {
  for (let b = 1; b <= 9 && !tipBad; b++) {
    const text = tipOf({ a, b, op: '×', answer: a * b });
    if (a * b <= 20 && !/口诀：\S+/.test(text)) tipBad = `${a}×${b} 口诀为空`;
    if (text.includes('undefined')) tipBad = `${a}×${b} 口诀 undefined`;
  }
}
check('九九口诀全表非空且无 undefined', !tipBad, tipBad);

console.log(results.join('\n'));
const failed = results.filter(r => r.startsWith('FAIL'));
console.log(failed.length ? `\n${failed.length} 项失败` : `\n全部通过（${results.length} 项）`);
process.exit(failed.length ? 1 : 0);
