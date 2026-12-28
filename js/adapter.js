// 把图谱题 / 生成题收成答题页能点的选项。判分也走这里。

import { makeOptions } from './questions.js';

const shuffle = (arr) => arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

export function safeSvg(raw) {
  if (typeof raw !== 'string') return '';
  const t = raw.trim();
  if (!/^<svg[\s>]/i.test(t) || !/<\/svg>\s*$/i.test(t)) return '';
  if (/<script|on\w+\s*=|javascript:|data:text\/html/i.test(t)) return '';
  return t;
}

export function optionView(v) {
  if (v && typeof v === 'object') {
    return {
      value: String(v.value),
      text: v.text == null ? '' : String(v.text),
      label: v.label || v.text || String(v.value),
      figure: v.figure || '',
    };
  }
  return { value: String(v), text: String(v), label: String(v), figure: '' };
}

function asOption(value, text = value, figure = '', label = text) {
  return { value: String(value), text: text == null ? '' : String(text), label: String(label == null ? text : label), figure: figure || '' };
}

function uniqueTexts(cands, answer, limit = 4) {
  const values = [];
  const seen = new Set();
  const push = (v) => {
    const s = String(v).trim();
    if (!s || seen.has(s)) return;
    seen.add(s);
    values.push(s);
  };
  push(answer);
  cands.forEach(push);
  let n = 0;
  while (values.length < limit && n < 12) {
    n += 1;
    push(`${answer}+${n}`);
  }
  return shuffle(values.slice(0, limit)).map(v => asOption(v));
}

export function isSupported(q) {
  if (!q || (q.type !== 'choice' && q.type !== 'numeric')) return false;
  if (q.type === 'choice') {
    return Array.isArray(q.choices) && q.choices.length >= 2 && q.choices.some(c => c.key === q.answer);
  }
  const s = String(q.answer ?? '').trim();
  if (/^-?\d+$/.test(s)) return true;
  if (/^-?\d+\s*\/\s*-?\d+$/.test(s)) return true;
  if (/^-?\d+\.\d+$/.test(s)) return true;
  const pair = s.split(/[，,]/).map(x => x.trim());
  return pair.length === 2 && pair.every(p => /^-?\d+$/.test(p));
}

function numericOptions(answer) {
  const s = String(answer).trim();
  if (/^-?\d+$/.test(s)) return makeOptions(Number(s)).map(n => asOption(n));
  const frac = /^(-?\d+)\s*\/\s*(-?\d+)$/.exec(s);
  if (frac) {
    const n = Number(frac[1]);
    const d = Number(frac[2]);
    return uniqueTexts([
      `${n}/${d}`,
      `${n}/${d + 1}`,
      `${n + 1}/${d}`,
      `${Math.max(1, n - 1)}/${Math.max(1, d)}`,
      `1/${d}`,
    ], `${n}/${d}`);
  }
  if (/^-?\d+\.\d+$/.test(s)) {
    const n = Number(s);
    const digits = s.split('.')[1].length;
    const fmt = (x) => x.toFixed(digits);
    const step = 10 ** -digits;
    return uniqueTexts([
      fmt(n),
      fmt(n + step),
      fmt(Math.max(0, n - step)),
      fmt(n + step * 2),
      fmt(n + 1),
    ], fmt(n));
  }
  const pair = s.split(/[，,]/).map(x => x.trim()).map(Number);
  const [q, r] = pair;
  return uniqueTexts([
    `${q}，${r}`,
    `${q + 1}，${r}`,
    `${Math.max(0, q - 1)}，${r}`,
    `${q}，${r + 1}`,
  ], `${q}，${r}`);
}

export function toQuizQuestion(q, { topicName = '' } = {}) {
  if (q.type === 'choice') {
    const hide = !!q.hideChoiceText;
    const correct = q.choices.find(c => c.key === q.answer);
    return {
      prompt: q.prompt,
      figure: safeSvg(q.figure),
      options: shuffle(q.choices.map(c => asOption(c.key, hide ? '' : (c.text || ''), safeSvg(c.figure), c.text || c.key))),
      answer: q.answer,
      answerDisplay: correct ? (correct.text || correct.key) : String(q.answer),
      accept: q.accept || [],
      explanation: q.explanation || '',
      topicId: q.topicId,
      topicName,
      questionId: q.id,
      source: 'bank',
      layout: 'prompt',
      explainText: true,
    };
  }
  const shown = String(q.answer).trim();
  const numeric = /^-?\d+$/.test(shown);
  return {
    prompt: q.prompt,
    figure: safeSvg(q.figure),
    options: numericOptions(shown),
    answer: numeric ? Number(shown) : shown,
    answerDisplay: shown,
    accept: q.accept || [],
    explanation: q.explanation || '',
    topicId: q.topicId,
    topicName,
    questionId: q.id,
    source: 'bank',
    layout: 'prompt',
    explainText: true,
  };
}

/** 算式题保留问号框；完整句子、概念题和应用题不显示。 */
export function showsAnswerBox(q) {
  if (!q) return false;
  if (q.op === 'eq') return true;
  const usePrompt = q.layout === 'prompt' || (q.prompt && !q.op);
  if (!usePrompt) return true;
  return isEquationStem(q.prompt);
}

function isEquationStem(prompt) {
  let s = String(prompt || '').trim();
  if (!s) return false;
  s = s.replace(/先写商[，,]?\s*再写余数[。.]?$/, '').trim();
  const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  if (/[。]/.test(s) && cjk >= 4) return false;
  const hasEq = /[=＝]/.test(s);
  const hasOp = /[+＋\-−×÷]/.test(s);
  const hasBlank = /[□？?]/.test(s);
  if (!(hasEq && hasOp)) return false;
  if (cjk <= 8) return true;
  return hasBlank && !/[。]/.test(String(prompt || ''));
}

export function answersEqual(given, question) {
  const accepted = [question.answer, ...(Array.isArray(question.accept) ? question.accept : [])];
  return accepted.some(expected => valuesEqual(given, expected));
}

function valuesEqual(given, expected) {
  if (typeof expected === 'number') return Number(given) === expected;
  const g = String(given ?? '').trim();
  const e = String(expected ?? '').trim();
  if (g === e) return true;
  if (/^-?\d+(\.\d+)?$/.test(g) && /^-?\d+(\.\d+)?$/.test(e)) return Number(g) === Number(e);
  return false;
}

/** 错题重做：银行题尽量还原图形，生成题用当时的选项。 */
export function questionFromWrong(wrong, index) {
  if (index && wrong.questionId && wrong.source !== 'gen') {
    const bank = (index.questionsByTopic.get(wrong.topicId) || []).find(q => q.id === wrong.questionId);
    if (bank && isSupported(bank)) {
      const topic = index.byId.get(wrong.topicId);
      return toQuizQuestion(bank, { topicName: topic ? topic.name : '' });
    }
  }
  const topic = index ? index.byId.get(wrong.topicId) : null;
  return {
    prompt: wrong.prompt || '',
    figure: '',
    options: wrong.options && wrong.options.length ? wrong.options : numericOptions(wrong.answer),
    answer: wrong.answer,
    answerDisplay: wrong.answerDisplay != null ? wrong.answerDisplay : wrong.answer,
    accept: [],
    explanation: wrong.explanation || '',
    topicId: wrong.topicId,
    topicName: topic ? topic.name : '',
    questionId: wrong.questionId || '',
    source: wrong.source || 'redo',
    layout: wrong.op && !wrong.prompt ? 'equation' : 'prompt',
    explainText: !wrong.op || !!wrong.explanation,
    a: wrong.a,
    b: wrong.b,
    op: wrong.op,
    form: wrong.form,
  };
}
