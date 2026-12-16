// 口算类知识点的参数化出题。概念题、图形题不在这里生成，继续用题库。
// 有余数除法单独写，因为原来的 genDiv 强制整除。

import { makeOptions } from './questions.js';

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[rand(0, arr.length - 1)];
const shuffle = (arr) => arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

function numOptions(answer) {
  return makeOptions(answer).map(n => ({ value: String(n), text: String(n), label: String(n), figure: '' }));
}

function textOptions(answer, extras) {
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
  return shuffle(values.slice(0, 4)).map(v => ({ value: v, text: v, label: v, figure: '' }));
}

function arith(topicId, a, b, op, answer) {
  return {
    a, b, op, answer,
    options: numOptions(answer),
    topicId,
    source: 'gen',
    questionId: `gen_${topicId}_${a}_${op}_${b}`,
    layout: 'equation',
    explainText: false,
    answerDisplay: String(answer),
    prompt: '',
    figure: '',
    explanation: '',
  };
}

function word(topicId, spec) {
  return {
    prompt: spec.prompt,
    answer: spec.answer,
    answerDisplay: String(spec.answer),
    options: spec.options,
    explanation: spec.explanation,
    topicId,
    source: 'gen',
    questionId: spec.id,
    layout: 'prompt',
    explainText: true,
    figure: '',
    a: spec.a,
    b: spec.b,
    op: spec.op,
  };
}

function addWithin(maxSum, minA = 1) {
  const a = rand(minA, maxSum - 1);
  const b = rand(1, maxSum - a);
  return [a, b, a + b];
}

function subWithin(max) {
  const a = rand(2, max);
  const b = rand(1, a - 1);
  return [a, b, a - b];
}

function noCarry20() {
  for (let i = 0; i < 30; i++) {
    const a = rand(1, 19);
    const b = rand(1, 20 - a);
    if ((a % 10) + (b % 10) < 10) return [a, b, a + b];
  }
  return [12, 3, 15];
}

function teenMinus(subs) {
  const b = pick(subs);
  const a = rand(Math.max(11, b + 1), 18);
  return [a, b, a - b];
}

function tableMult(lo, hi, otherLo, otherHi) {
  const a = rand(lo, hi);
  const b = rand(otherLo, otherHi);
  return Math.random() < 0.5 ? [a, b] : [b, a];
}

function exactDiv(divLo, divHi, qLo, qHi) {
  const b = rand(divLo, divHi);
  const q = rand(qLo, qHi);
  return [b * q, b, q];
}

function remainder(divLo, divHi) {
  const divisor = rand(divLo, divHi);
  const quot = rand(1, 9);
  const rem = rand(1, divisor - 1);
  const dividend = divisor * quot + rem;
  const answer = `${quot} 余 ${rem}`;
  return {
    dividend, divisor, quot, rem, answer,
    options: textOptions(answer, [
      `${quot + 1} 余 ${rem}`,
      `${Math.max(0, quot - 1)} 余 ${rem}`,
      `${quot} 余 ${rem + 1}`,
    ]),
    explanation: `${dividend} ÷ ${divisor}：${divisor} × ${quot} = ${divisor * quot}，${dividend} − ${divisor * quot} = ${rem}，所以商是 ${quot}，余数是 ${rem}。`,
  };
}

function hundreds(op) {
  for (let i = 0; i < 40; i++) {
    const a = rand(1, 7) * 100 + rand(1, 9) * 10;
    const b = rand(1, 7) * 100 + rand(0, 9) * 10;
    if (op === '+' && a + b <= 1000) return explainHundreds(a, b, '+');
    if (op === '−' && a > b) return explainHundreds(a, b, '−');
  }
  return explainHundreds(230, 140, op === '−' ? '−' : '+');
}

function explainHundreds(a, b, op) {
  const answer = op === '+' ? a + b : a - b;
  const ah = Math.floor(a / 100) * 100;
  const at = a % 100;
  const bh = Math.floor(b / 100) * 100;
  const bt = b % 100;
  let explanation;
  if (op === '+') {
    explanation = `先加整百：${ah} + ${bh} = ${ah + bh}，再加整十：${at} + ${bt} = ${at + bt}，合起来是 ${answer}。`;
  } else if (at >= bt) {
    explanation = `整百相减：${ah} − ${bh} = ${ah - bh}，整十相减：${at} − ${bt} = ${at - bt}，合起来是 ${answer}。`;
  } else {
    explanation = `整十不够减，从整百借 100。${at + 100} − ${bt} = ${at + 100 - bt}，整百还剩 ${ah - 100 - bh}，合起来是 ${answer}。`;
  }
  return word('', {
    id: `gen_hundreds_${a}_${op}_${b}`,
    prompt: `${a} ${op} ${b} = ？`,
    answer,
    options: numOptions(answer),
    explanation,
    a, b, op,
  });
}

function sameDenom() {
  const d = pick([2, 3, 4, 5, 6, 8]);
  const add = Math.random() < 0.5;
  if (add) {
    const a = rand(1, d - 2);
    const b = rand(1, d - 1 - a);
    const n = a + b;
    const answer = `${n}/${d}`;
    return word('', {
      id: `gen_frac_${a}_${b}_${d}_+`,
      prompt: `${a}/${d} + ${b}/${d} = ？`,
      answer,
      options: textOptions(answer, [`${n + 1}/${d}`, `${a}/${d}`, `${n}/${d + 1}`, `1/${d}`]),
      explanation: `分母一样，分子相加：${a} + ${b} = ${n}，所以是 ${answer}。`,
    });
  }
  const a = rand(2, d - 1);
  const b = rand(1, a - 1);
  const n = a - b;
  const answer = `${n}/${d}`;
  return word('', {
    id: `gen_frac_${a}_${b}_${d}_-`,
    prompt: `${a}/${d} − ${b}/${d} = ？`,
    answer,
    options: textOptions(answer, [`${n + 1}/${d}`, `${a}/${d}`, `${Math.max(1, n - 1)}/${d}`, `1/${d}`]),
    explanation: `分母一样，分子相减：${a} − ${b} = ${n}，所以是 ${answer}。`,
  });
}

function decimalStep() {
  const add = Math.random() < 0.6;
  if (add) {
    const a = rand(1, 8);
    const b = rand(1, 9);
    const answer = ((a + b) / 10).toFixed(1);
    return word('', {
      id: `gen_dec_${a}_${b}_+`,
      prompt: `${(a / 10).toFixed(1)} + ${(b / 10).toFixed(1)} = ？`,
      answer,
      options: textOptions(answer, [
        ((a + b + 1) / 10).toFixed(1),
        ((Math.max(0, a + b - 1)) / 10).toFixed(1),
        ((a + b + 2) / 10).toFixed(1),
      ]),
      explanation: `都是一位小数，按十分之一来加：${a} 个 0.1 加 ${b} 个 0.1，是 ${a + b} 个 0.1，也就是 ${answer}。`,
    });
  }
  const a = rand(3, 9);
  const b = rand(1, a - 1);
  const answer = ((a - b) / 10).toFixed(1);
  return word('', {
    id: `gen_dec_${a}_${b}_-`,
    prompt: `${(a / 10).toFixed(1)} − ${(b / 10).toFixed(1)} = ？`,
    answer,
    options: textOptions(answer, [
      ((a - b + 1) / 10).toFixed(1),
      ((Math.max(0, a - b - 1)) / 10).toFixed(1),
      (b / 10).toFixed(1),
    ]),
    explanation: `${a} 个 0.1 减去 ${b} 个 0.1，剩下 ${a - b} 个 0.1，也就是 ${answer}。`,
  });
}

const GEN = {
  cnm_p006: () => { const [a, b, s] = addWithin(5); return arith('cnm_p006', a, b, '+', s); },
  cnm_p007: () => { const [a, b, s] = subWithin(5); return arith('cnm_p007', a, b, '−', s); },
  cnm_p010: () => { const [a, b, s] = addWithin(10); return arith('cnm_p010', a, b, '+', s); },
  cnm_p011: () => { const [a, b, s] = subWithin(10); return arith('cnm_p011', a, b, '−', s); },
  cnm_p012: () => {
    const a = rand(1, 4); const b = rand(1, 4); const c = rand(1, Math.max(1, 10 - a - b));
    const answer = a + b + c;
    return word('cnm_p012', {
      id: `gen_cnm_p012_${a}_${b}_${c}`,
      prompt: `${a} + ${b} + ${c} = ？`,
      answer,
      options: numOptions(answer),
      explanation: `从左往右：${a} + ${b} = ${a + b}，再加 ${c}，得 ${answer}。`,
    });
  },
  cnm_p013: () => {
    const a = rand(2, 8); const b = rand(1, 10 - a); const sum = a + b; const c = rand(1, sum);
    const answer = sum - c;
    return word('cnm_p013', {
      id: `gen_cnm_p013_${a}_${b}_${c}`,
      prompt: `${a} + ${b} − ${c} = ？`,
      answer,
      options: numOptions(answer),
      explanation: `先算加法：${a} + ${b} = ${sum}，再减 ${c}，得 ${answer}。`,
    });
  },
  cnm_p018: () => { const [a, b, s] = noCarry20(); return arith('cnm_p018', a, b, '+', s); },
  cnm_p019: () => {
    const a = rand(7, 9);
    const b = rand(11 - a, 9);
    return arith('cnm_p019', a, b, '+', a + b);
  },
  cnm_p020: () => { const b = rand(1, 9); return arith('cnm_p020', 9, b, '+', 9 + b); },
  cnm_p021: () => { const a = pick([8, 7, 6]); const b = rand(1, 9); return arith('cnm_p021', a, b, '+', a + b); },
  cnm_p251: () => { const a = pick([5, 4, 3, 2]); const b = rand(1, 9); return arith('cnm_p251', a, b, '+', a + b); },
  cnm_p025: () => { const [a, b, s] = teenMinus([9]); return arith('cnm_p025', a, b, '−', s); },
  cnm_p026: () => { const [a, b, s] = teenMinus([8, 7, 6]); return arith('cnm_p026', a, b, '−', s); },
  cnm_p027: () => { const [a, b, s] = teenMinus([5, 4, 3, 2]); return arith('cnm_p027', a, b, '−', s); },
  cnm_p030: () => {
    if (Math.random() < 0.5) {
      const a = rand(1, 8) * 10; const b = rand(1, 10 - a / 10) * 10;
      return arith('cnm_p030', a, b, '+', a + b);
    }
    const a = rand(2, 10) * 10; const b = rand(1, a / 10 - 1) * 10;
    return arith('cnm_p030', a, b, '−', a - b);
  },
  cnm_p031: () => {
    const a = rand(11, 89);
    const b = rand(1, Math.min(9, 100 - a));
    return arith('cnm_p031', a, b, '+', a + b);
  },
  cnm_p032: () => {
    const a = rand(20, 99);
    const b = rand(1, Math.min(9, a % 10 === 0 ? 9 : a % 10));
    return arith('cnm_p032', a, b, '−', a - b);
  },
  cnm_p033: () => {
    const a = rand(11, 70);
    const b = rand(11, Math.min(89, 100 - a));
    return arith('cnm_p033', a, b, '+', a + b);
  },
  cnm_p034: () => {
    const a = rand(20, 99);
    const b = rand(11, a - 1);
    return arith('cnm_p034', a, b, '−', a - b);
  },
  cnm_p039: () => {
    const [a, b] = tableMult(2, 6, 2, 6);
    return arith('cnm_p039', a, b, '×', a * b);
  },
  cnm_p042: () => {
    const [a, b] = tableMult(7, 9, 1, 9);
    return arith('cnm_p042', a, b, '×', a * b);
  },
  cnm_p046: () => { const [a, b, q] = exactDiv(2, 6, 1, 6); return arith('cnm_p046', a, b, '÷', q); },
  cnm_p044: () => { const [a, b, q] = exactDiv(7, 9, 1, 9); return arith('cnm_p044', a, b, '÷', q); },
  cnm_p050: () => {
    const item = remainder(2, 9);
    const q = word('cnm_p050', {
      id: `gen_cnm_p050_${item.dividend}_${item.divisor}`,
      prompt: `${item.dividend} ÷ ${item.divisor} = ？先写商，再写余数。`,
      answer: item.answer,
      options: item.options,
      explanation: item.explanation,
    });
    return q;
  },
  cnm_p051: () => {
    const item = remainder(2, 9);
    return word('cnm_p051', {
      id: `gen_cnm_p051_${item.dividend}_${item.divisor}`,
      prompt: `${item.dividend} ÷ ${item.divisor}，商是几，余数是几？`,
      answer: item.answer,
      options: item.options,
      explanation: item.explanation,
    });
  },
  cnm_p052: () => {
    const item = remainder(2, 9);
    return word('cnm_p052', {
      id: `gen_cnm_p052_${item.dividend}_${item.divisor}`,
      prompt: `${item.dividend} 个苹果，每 ${item.divisor} 个装一袋。可以装几袋，还剩几个？`,
      answer: item.answer,
      options: item.options,
      explanation: item.explanation,
    });
  },
  cnm_p057: () => {
    const a = rand(2, 6); const b = rand(2, 6); const c = rand(1, 9);
    const add = Math.random() < 0.5;
    const answer = add ? a * b + c : a * b + c;
    const expr = add ? `${a} × ${b} + ${c}` : `${a} × ${b} + ${c}`;
    // 乘减要保证不为负
    if (!add) {
      const sub = rand(1, a * b - 1);
      const ans = a * b - sub;
      return word('cnm_p057', {
        id: `gen_cnm_p057_${a}_${b}_${sub}_-`,
        prompt: `${a} × ${b} − ${sub} = ？`,
        answer: ans,
        options: numOptions(ans),
        explanation: `先算乘法：${a} × ${b} = ${a * b}，再减 ${sub}，得 ${ans}。`,
      });
    }
    return word('cnm_p057', {
      id: `gen_cnm_p057_${a}_${b}_${c}_+`,
      prompt: `${expr} = ？`,
      answer,
      options: numOptions(answer),
      explanation: `先算乘法：${a} × ${b} = ${a * b}，再加 ${c}，得 ${answer}。`,
    });
  },
  cnm_p064: () => {
    const q = hundreds('+');
    q.topicId = 'cnm_p064';
    q.questionId = `gen_cnm_p064_${q.a}_+_${q.b}`;
    return q;
  },
  cnm_p065: () => {
    const q = hundreds('−');
    q.topicId = 'cnm_p065';
    q.questionId = `gen_cnm_p065_${q.a}_−_${q.b}`;
    return q;
  },
  cnm_p074: () => {
    const a = rand(12, 99);
    const b = rand(2, 9);
    return arith('cnm_p074', a, b, '×', a * b);
  },
  cnm_p275: () => {
    const a = rand(2, 9) * 10;
    const b = rand(2, 9);
    return arith('cnm_p275', a, b, '×', a * b);
  },
  cnm_p282: () => { const [a, b, q] = exactDiv(2, 9, 2, 9); return arith('cnm_p282', a, b, '÷', q); },
  cnm_p083: () => {
    const b = rand(2, 9);
    const q = rand(10, Math.floor(99 / b));
    return arith('cnm_p083', b * q, b, '÷', q);
  },
  cnm_p080: () => {
    const q = sameDenom();
    q.topicId = 'cnm_p080';
    q.questionId = q.questionId.replace('gen_frac', 'gen_cnm_p080');
    return q;
  },
  cnm_p094: () => {
    const q = decimalStep();
    q.topicId = 'cnm_p094';
    q.questionId = q.questionId.replace('gen_dec', 'gen_cnm_p094');
    return q;
  },
};

export function canGenerate(topicId) {
  return Object.prototype.hasOwnProperty.call(GEN, topicId);
}

export function generateForTopic(topicId, count, { topicName = '', avoid = [] } = {}) {
  const make = GEN[topicId];
  if (!make || count <= 0) return [];
  const seen = new Set(avoid);
  const out = [];
  let guard = 0;
  while (out.length < count && guard < count * 50) {
    guard += 1;
    const q = make();
    q.topicName = topicName;
    if (seen.has(q.questionId)) continue;
    seen.add(q.questionId);
    out.push(q);
  }
  while (out.length < count) {
    const q = make();
    q.topicName = topicName;
    q.questionId = `${q.questionId}_${out.length}`;
    out.push(q);
  }
  return out;
}

export const GENERATOR_IDS = Object.keys(GEN);
