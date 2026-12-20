// 题目生成模块：旧入口仍支持 10/20/100；新难度按 levels.js 的册次规格出题。

import { specForLevel } from './levels.js';

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const shuffle = (arr) => arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const pick = (arr) => arr[rand(0, arr.length - 1)];

/**
 * 生成一组题目
 * @param {'add'|'sub'|'mult'|'div'|'eq'} module 加/减/乘/除/方程
 * @param {number|object} level 旧难度 10/20/100，或册次难度 id
 * @param {number} count 题数
 */
export function generateQuestions(module, level, count) {
  const spec = specForLevel(module, level);
  const seen = new Set();
  const questions = [];
  let guard = 0;
  while (questions.length < count && guard < count * 200) {
    guard++;
    const q = generateOne(module, spec);
    const key = questionKey(module, q);
    if (seen.has(key)) continue;
    seen.add(key);
    questions.push(q);
  }
  while (questions.length < count) {
    questions.push(generateOne(module, spec));
  }
  return questions.map(attachOptions);
}

function generateOne(module, spec) {
  if (!spec || spec.kind === 'legacy') {
    const level = spec?.level || 10;
    return { add: genAdd, sub: genSub, mult: genMult, div: genDiv, eq: genEquation }[module](level);
  }
  if (spec.kind === 'add') return genAddSpec(spec);
  if (spec.kind === 'sub') return genSubSpec(spec);
  if (spec.kind === 'mult') return genMultSpec(spec);
  if (spec.kind === 'div') return genDivSpec(spec);
  if (spec.kind === 'eq') return genEqSpec(spec);
  if (spec.kind === 'chain') return genChain(spec);
  if (spec.kind === 'mix') return genMix(spec);
  if (spec.kind === 'muladd') return genMulAdd();
  return { add: genAdd, sub: genSub, mult: genMult, div: genDiv, eq: genEquation }[module](10);
}

function questionKey(module, q) {
  if (q.prompt) return q.prompt;
  return `${q.a}${module}${q.b}${q.form || ''}${q.c || ''}`;
}

function attachOptions(q) {
  if (q.options && q.options.length === 4) return q;
  if (typeof q.answer === 'number') return { ...q, options: makeOptions(q.answer) };
  return { ...q, options: makeTextOptions(String(q.answer), q.optionPool || []) };
}

/** 由错题本记录重建题目（重做错题用） */
export function questionsFromWrongs(wrongs) {
  return wrongs.map(w => {
    if (w.prompt) {
      return {
        ...w,
        layout: 'prompt',
        options: w.options && w.options.length === 4
          ? w.options
          : (typeof w.answer === 'number' ? makeOptions(w.answer) : makeTextOptions(String(w.answer), [])),
      };
    }
    return { a: w.a, b: w.b, op: w.op, form: w.form, answer: w.answer, options: makeOptions(w.answer) };
  });
}

// ---------- 简单方程（一步方程，答案为 x） ----------
// 形式：x + a = b / x − a = b / a × x = b / x ÷ a = b
function genEquation(level) {
  const max = level;
  const form = ['x+a', 'x-a', 'a×x', 'x÷a'][rand(0, 3)];
  if (form === 'x+a') {
    const a = rand(1, max - 1);
    const x = rand(1, max - a);
    return { a, b: x + a, op: 'eq', form, answer: x };
  }
  if (form === 'x-a') {
    const a = rand(1, max - 1);
    const x = rand(a + 1, max);
    return { a, b: x - a, op: 'eq', form, answer: x };
  }
  if (form === 'a×x') {
    const a = max === 100 ? rand(2, 9) : rand(2, Math.min(5, max));
    const x = rand(1, Math.floor(max / a));
    return { a, b: a * x, op: 'eq', form, answer: x };
  }
  const a = max === 100 ? rand(2, 9) : rand(2, Math.min(5, max));
  const b = rand(1, Math.floor(max / a));
  return { a, b, op: 'eq', form: 'x÷a', answer: b * a };
}

// ---------- 加法 ----------
// 规则：「N 以内」= 两个加数都在 1~N 之间（和可以超过 N）
function genAdd(level) {
  if (level === 10 || level === 20) {
    const a = rand(1, level);
    const b = rand(1, level);
    return { a, b, op: '+', answer: a + b };
  }
  const crossing = Math.random() < 0.6;
  if (crossing) {
    const a = rand(11, 89);
    const onesA = a % 10;
    const b = onesA + rand(10 - onesA, Math.min(9, 100 - a - (10 - onesA)));
    if (b < 1 || a + b > 100) return genAdd(100);
    return { a, b, op: '+', answer: a + b, cross10: true };
  }
  const a = rand(11, 88);
  const b = rand(1, Math.min(99 - a, a > 50 ? 11 : 30));
  if (a + b > 100) return genAdd(100);
  return { a, b, op: '+', answer: a + b };
}

// ---------- 减法 ----------
function genSub(level) {
  if (level === 10 || level === 20) {
    const a = rand(2, level);
    const b = rand(1, a - 1);
    return { a, b, op: '−', answer: a - b };
  }
  const crossing = Math.random() < 0.6;
  if (crossing) {
    const a = rand(21, 98);
    const onesA = a % 10;
    if (onesA === 0) return genSub(100);
    const b = rand(onesA + 1, Math.min(9, a - 10));
    return { a, b, op: '−', answer: a - b, cross10: true };
  }
  const a = rand(21, 99);
  const b = rand(1, a % 10);
  return { a, b, op: '−', answer: a - b };
}

// ---------- 乘法 ----------
function genMult(level) {
  if (level === 10) {
    const a = rand(1, 5);
    const b = rand(1, Math.floor(10 / a));
    return { a, b, op: '×', answer: a * b };
  }
  if (level === 20) {
    const a = rand(1, 9);
    const b = rand(1, Math.min(9, Math.floor(20 / a)));
    return { a, b, op: '×', answer: a * b };
  }
  const a = rand(11, 30);
  const b = rand(2, Math.min(9, Math.floor(100 / a)));
  return { a, b, op: '×', answer: a * b };
}

// ---------- 除法（都能整除） ----------
function genDiv(level) {
  if (level === 10) {
    const b = rand(1, 5);
    const q = rand(1, Math.floor(10 / b));
    return { a: b * q, b, op: '÷', answer: q };
  }
  if (level === 20) {
    const b = rand(2, 9);
    const q = rand(2, Math.min(9, Math.floor(20 / b)));
    return { a: b * q, b, op: '÷', answer: q };
  }
  const b = rand(2, 9);
  const q = rand(4, Math.min(20, Math.floor(100 / b)));
  return { a: b * q, b, op: '÷', answer: q };
}

// ---------- 册次规格 ----------
function genAddSpec(spec) {
  if (spec.mode === 'nocarry20') {
    for (let i = 0; i < 40; i++) {
      const a = rand(10, 19);
      const b = rand(1, 9);
      if ((a % 10) + b < 10) return { a, b, op: '+', answer: a + b };
    }
    return { a: 12, b: 3, op: '+', answer: 15 };
  }
  if (spec.mode === 'carry20') {
    const a = rand(2, 9);
    const b = rand(11 - a, 9);
    return { a, b, op: '+', answer: a + b, cross10: true };
  }
  if (spec.mode === 'oral100') {
    const a = rand(11, 89);
    const tens = Math.random() < 0.35;
    const b = tens ? rand(1, Math.max(1, Math.floor((99 - a) / 10))) * 10 : rand(1, Math.min(9, 99 - a));
    return { a, b, op: '+', answer: a + b, cross10: (a % 10) + (b % 10) >= 10 };
  }
  if (spec.mode === 'carry100') {
    for (let i = 0; i < 40; i++) {
      const a = rand(15, 79);
      const b = rand(6, 99 - a);
      if ((a % 10) + (b % 10) >= 10) return { a, b, op: '+', answer: a + b, cross10: true };
    }
    return { a: 27, b: 15, op: '+', answer: 42, cross10: true };
  }
  if (spec.mode === 'hundreds') {
    const a = rand(1, 7) * 100 + rand(1, 9) * 10;
    const b = rand(1, Math.max(1, 9 - Math.floor(a / 100))) * 100 + rand(0, 9) * 10;
    return { a, b: Math.max(10, b), op: '+', answer: a + Math.max(10, b) };
  }
  if (spec.mode === 'digits3') {
    const a = rand(123, 786);
    const b = rand(108, Math.min(876, 999 - a + 200));
    return { a, b, op: '+', answer: a + b };
  }
  if (spec.mode === 'wan') {
    const a = rand(1200, 6800);
    const b = rand(1100, Math.min(7500, 9999 - a));
    return { a, b, op: '+', answer: a + b };
  }
  return genAdd(20);
}

function genSubSpec(spec) {
  if (spec.mode === 'noborrow20') {
    const a = rand(11, 20);
    const ones = a % 10;
    const b = ones === 0 ? 10 : rand(1, ones);
    return { a, b, op: '−', answer: a - b };
  }
  if (spec.mode === 'borrow20') {
    const b = rand(2, 9);
    const a = rand(Math.max(11, b + 1), 18);
    if (a % 10 >= b) return genSubSpec(spec);
    return { a, b, op: '−', answer: a - b, cross10: true };
  }
  if (spec.mode === 'oral100') {
    const a = rand(21, 99);
    if (Math.random() < 0.35) {
      const b = rand(1, Math.max(1, Math.floor(a / 10) - 1)) * 10;
      return { a, b, op: '−', answer: a - b };
    }
    const b = rand(1, 9);
    return { a, b, op: '−', answer: a - b, cross10: (a % 10) < b };
  }
  if (spec.mode === 'borrow100') {
    for (let i = 0; i < 40; i++) {
      const a = rand(21, 99);
      const b = rand(11, a - 1);
      if ((a % 10) < (b % 10)) return { a, b, op: '−', answer: a - b, cross10: true };
    }
    return { a: 52, b: 27, op: '−', answer: 25, cross10: true };
  }
  if (spec.mode === 'hundreds') {
    const a = rand(3, 9) * 100 + rand(1, 9) * 10;
    const b = rand(1, Math.floor(a / 100) - 1) * 100 + rand(0, 9) * 10;
    const sub = Math.max(10, b);
    if (a <= sub) return genSubSpec(spec);
    return { a, b: sub, op: '−', answer: a - sub };
  }
  if (spec.mode === 'digits3') {
    const a = rand(246, 987);
    const b = rand(108, a - 20);
    return { a, b, op: '−', answer: a - b };
  }
  if (spec.mode === 'wan') {
    const a = rand(2500, 9800);
    const b = rand(1100, a - 200);
    return { a, b, op: '−', answer: a - b };
  }
  return genSub(20);
}

function genMultSpec(spec) {
  if (spec.mode === 'table') {
    const a = rand(spec.lo, spec.hi);
    const b = rand(1, 9);
    return Math.random() < 0.5
      ? { a, b, op: '×', answer: a * b }
      : { a: b, b: a, op: '×', answer: a * b };
  }
  if (spec.mode === 'tens') {
    const a = rand(2, 9) * 10;
    const b = rand(2, 9);
    return { a, b, op: '×', answer: a * b };
  }
  if (spec.mode === 'digits3') {
    const a = rand(102, 399);
    const b = rand(2, 9);
    return { a, b, op: '×', answer: a * b };
  }
  if (spec.mode === 'zero') {
    if (Math.random() < 0.5) {
      const a = rand(2, 9) * 10;
      const b = rand(2, 9);
      return { a, b, op: '×', answer: a * b };
    }
    const a = rand(2, 8) * 100 + rand(1, 9);
    const b = rand(2, 6);
    return { a, b, op: '×', answer: a * b };
  }
  return genMult(20);
}

function genDivSpec(spec) {
  if (spec.mode === 'table') {
    const b = rand(spec.lo, spec.hi);
    const q = rand(1, 9);
    return { a: b * q, b, op: '÷', answer: q };
  }
  if (spec.mode === 'tens') {
    const b = rand(2, 9);
    const tens = rand(1, 9);
    const dividend = Math.random() < 0.45 ? b * tens * 10 : b * tens;
    return { a: dividend, b, op: '÷', answer: dividend / b };
  }
  if (spec.mode === 'digits3') {
    const b = rand(2, 9);
    const q = rand(12, Math.min(80, Math.floor(999 / b)));
    return { a: b * q, b, op: '÷', answer: q };
  }
  if (spec.mode === 'remainder' || spec.mode === 'remainderWord') {
    const divisor = rand(2, 9);
    const quot = rand(1, 9);
    const rem = rand(1, divisor - 1);
    const dividend = divisor * quot + rem;
    const answer = `${quot} 余 ${rem}`;
    const prompt = spec.mode === 'remainderWord'
      ? `${dividend} 个苹果，每 ${divisor} 个装一袋。先写商，再写余数。`
      : `${dividend} ÷ ${divisor} = ？先写商，再写余数。`;
    return {
      a: dividend, b: divisor, op: '÷', answer, answerDisplay: answer,
      prompt, layout: 'prompt', kind: 'remainder', quot, rem,
      options: remainderOptions(quot, rem, divisor),
    };
  }
  return genDiv(20);
}

function genEqSpec(spec) {
  if (spec.mode === 'addsub') {
    const max = spec.max;
    if (Math.random() < 0.5) {
      const a = rand(1, max - 1);
      const x = rand(1, max - a);
      return { a, b: x + a, op: 'eq', form: 'x+a', answer: x };
    }
    const a = rand(1, max - 1);
    const x = rand(a + 1, max);
    return { a, b: x - a, op: 'eq', form: 'x-a', answer: x };
  }
  if (spec.mode === 'unknownAdd') {
    const a = rand(2, 9);
    const x = rand(2, Math.min(9, spec.max - a));
    return { a, b: a + x, op: 'eq', form: 'x+a', answer: x };
  }
  if (spec.mode === 'mul') {
    const a = rand(spec.lo, spec.hi);
    const x = spec.wide ? rand(11, 30) : rand(1, 9);
    return { a, b: a * x, op: 'eq', form: 'a×x', answer: x };
  }
  if (spec.mode === 'div') {
    const a = rand(spec.lo, spec.hi);
    const b = spec.wide ? rand(11, 30) : rand(1, 9);
    return { a, b, op: 'eq', form: 'x÷a', answer: b * a };
  }
  if (spec.mode === 'muldiv') {
    return Math.random() < 0.5 ? genEqSpec({ mode: 'mul', lo: 2, hi: 9 }) : genEqSpec({ mode: 'div', lo: 2, hi: 9 });
  }
  if (spec.mode === 'mix') {
    return genEquation(100);
  }
  return genEquation(10);
}

function genChain(spec) {
  if (spec.op === '+') {
    const a = rand(1, Math.max(2, Math.floor(spec.max / 3)));
    const b = rand(1, Math.max(2, Math.floor(spec.max / 3)));
    const c = rand(1, Math.max(1, spec.max - a - b));
    const answer = a + b + c;
    return {
      a, b, c, op: '+', answer, kind: 'chain', layout: 'prompt',
      prompt: `${a} + ${b} + ${c} = ？`,
    };
  }
  const a = rand(Math.max(6, Math.floor(spec.max / 2)), spec.max);
  const b = rand(1, Math.max(1, Math.floor(a / 3)));
  const c = rand(1, Math.max(1, a - b - 1));
  const answer = a - b - c;
  return {
    a, b, c, op: '−', answer, kind: 'chain', layout: 'prompt',
    prompt: `${a} − ${b} − ${c} = ？`,
  };
}

function genMulAdd() {
  const a = rand(2, 9);
  const b = rand(2, 9);
  const add = Math.random() < 0.5;
  if (add) {
    const c = rand(1, 9);
    const answer = a * b + c;
    return {
      a, b, c, op: '+', answer, kind: 'mix', layout: 'prompt',
      prompt: `${a} × ${b} + ${c} = ？`,
      expr: [a, '×', b, '+', c],
    };
  }
  const c = rand(1, a * b - 1);
  const answer = a * b - c;
  return {
    a, b, c, op: '−', answer, kind: 'mix', layout: 'prompt',
    prompt: `${a} × ${b} − ${c} = ？`,
    expr: [a, '×', b, '−', c],
  };
}

function genMix(spec) {
  if (spec.paren) {
    const form = rand(0, 2);
    if (form === 0) {
      const a = rand(2, 9);
      const b = rand(2, 9);
      const c = rand(2, 6);
      const answer = (a + b) * c;
      return {
        a, b, c, op: '+', answer, kind: 'mix', layout: 'prompt',
        prompt: `(${a} + ${b}) × ${c} = ？`,
        expr: ['(', a, '+', b, ')', '×', c],
      };
    }
    if (form === 1) {
      const b = rand(2, 6);
      const c = rand(2, 6);
      const a = rand(b + 1, 12);
      const answer = (a - b) * c;
      return {
        a, b, c, op: '−', answer, kind: 'mix', layout: 'prompt',
        prompt: `(${a} − ${b}) × ${c} = ？`,
        expr: ['(', a, '−', b, ')', '×', c],
      };
    }
    const a = rand(2, 6);
    const b = rand(2, 6);
    const c = rand(2, 5);
    const answer = a * (b + c);
    return {
      a, b, c, op: '+', answer, kind: 'mix', layout: 'prompt',
      prompt: `${a} × (${b} + ${c}) = ？`,
      expr: [a, '×', '(', b, '+', c, ')'],
    };
  }
  const form = rand(0, 3);
  if (form === 0) {
    const a = rand(12, 40);
    const b = rand(3, 18);
    const c = rand(2, Math.min(20, a + b - 1));
    return {
      a, b, c, op: '+', answer: a + b - c, kind: 'mix', layout: 'prompt',
      prompt: `${a} + ${b} − ${c} = ？`,
      expr: [a, '+', b, '−', c],
    };
  }
  if (form === 1) {
    const a = rand(2, 9);
    const b = rand(2, 9);
    const c = rand(2, 5);
    const d = rand(2, 5);
    return {
      a, b, c, d, op: '×', answer: a * b + c * d, kind: 'mix', layout: 'prompt',
      prompt: `${a} × ${b} + ${c} × ${d} = ？`,
      expr: [a, '×', b, '+', c, '×', d],
    };
  }
  if (form === 2) {
    const b = rand(2, 9);
    const q = rand(2, 9);
    const a = b * q;
    const c = rand(2, 9);
    return {
      a, b, c, op: '÷', answer: q + c, kind: 'mix', layout: 'prompt',
      prompt: `${a} ÷ ${b} + ${c} = ？`,
      expr: [a, '÷', b, '+', c],
    };
  }
  const a = rand(3, 9);
  const b = rand(2, 8);
  const c = rand(2, 6);
  return {
    a, b, c, op: '×', answer: a + b * c, kind: 'mix', layout: 'prompt',
    prompt: `${a} + ${b} × ${c} = ？`,
    expr: [a, '+', b, '×', c],
  };
}

function remainderOptions(quot, rem, divisor) {
  const answer = `${quot} 余 ${rem}`;
  const pool = [
    `${quot + 1} 余 ${rem}`,
    `${Math.max(1, quot - 1)} 余 ${rem}`,
    `${quot} 余 ${rem + 1 === divisor ? Math.max(1, rem - 1) : rem + 1}`,
    `${quot} 余 ${Math.max(1, rem - 1)}`,
    `${quot + 2} 余 ${Math.max(1, rem - 1)}`,
  ];
  return makeTextOptions(answer, pool);
}

// ---------- 选项 ----------
export function makeOptions(answer) {
  const opts = new Set([answer]);
  const spread = Math.max(1, Math.round(answer * 0.15));
  const candidates = [1, -1, 2, -2, 10, -10, spread, -spread, rand(1, spread + 2), rand(-spread - 2, -1)];
  shuffle(candidates).forEach(d => {
    const v = answer + d;
    if (opts.size < 4 && v >= 0 && v !== answer) opts.add(v);
  });
  let n = 0;
  while (opts.size < 4) { n++; const v = answer + n; if (!opts.has(v)) opts.add(v); }
  return shuffle([...opts]);
}

export function makeTextOptions(answer, extras) {
  const values = [];
  const seen = new Set();
  const push = (v) => {
    const s = String(v).trim();
    if (!s || seen.has(s)) return;
    seen.add(s);
    values.push(s);
  };
  push(answer);
  extras.forEach(push);
  let n = 1;
  while (values.length < 4 && n < 12) {
    push(`${answer} ·${n}`);
    n += 1;
  }
  return shuffle(values.slice(0, 4));
}
