// 错题解析模块：凑十法 / 进十法 / 破十法（拆十法） / 拆数法

/**
 * 根据题目生成逐步解析
 * @param {{a:number,b:number,op:'+'|'−',answer:number,cross10?:boolean}} q
 * @returns {{title:string, steps:{icon:string,text:string,math:string,final?:boolean}[]}}
 */
export function buildExplanation(q) {
  if (q.kind === 'remainder') return explainRemainder(q);
  if (q.kind === 'chain' || q.kind === 'mix') return explainExpr(q);
  if (q.op === '+') return explainAdd(q);
  if (q.op === '−') return explainSub(q);
  if (q.op === '×') return explainMult(q);
  if (q.op === '÷') return explainDiv(q);
  if (q.op === 'eq') return explainEquation(q);
  return {
    title: '这道题可以这样想',
    steps: [
      { icon: '👀', text: q.prompt || '看清算式', math: q.prompt || '' },
      { icon: '🎉', text: '所以', math: `答案是 ${q.answerDisplay ?? q.answer}`, final: true },
    ],
  };
}

function explainRemainder({ a, b, quot, rem, answer }) {
  const product = b * quot;
  return {
    title: `有余数的除法：${a} ÷ ${b}`,
    steps: [
      { icon: '🧠', text: `先想 ${b} 乘几最接近 ${a}，又不能超过 ${a}`, math: `${b} × ${quot} = ${product}` },
      { icon: '➖', text: `再用总数减去已经分掉的`, math: `${a} − ${product} = ${rem}` },
      { icon: '🎉', text: `余数 ${rem} 比除数 ${b} 小`, math: `${a} ÷ ${b} = ${answer}`, final: true },
    ],
  };
}

function explainExpr(q) {
  const prompt = String(q.prompt || '').replace(' = ？', '').replace(' = ?', '');
  const steps = [{ icon: '👀', text: '先看清运算顺序', math: prompt }];
  if (q.kind === 'chain') {
    const mid = q.op === '+' ? q.a + q.b : q.a - q.b;
    steps.push({ icon: '➡️', text: '从左往右先算前两个数', math: `${q.a} ${q.op} ${q.b} = ${mid}` });
    steps.push({ icon: '🎉', text: '再算第三个数', math: `${mid} ${q.op} ${q.c} = ${q.answer}`, final: true });
    return { title: `连算解析：${prompt}`, steps };
  }
  if (Array.isArray(q.expr) && q.expr.includes('(')) {
    const inner = q.prompt.includes('+') && q.prompt.trim().startsWith('(')
      ? q.a + q.b
      : q.prompt.trim().startsWith('(')
        ? q.a - q.b
        : q.b + q.c;
    const innerText = q.prompt.trim().startsWith('(')
      ? (q.prompt.includes('+') ? `${q.a} + ${q.b} = ${q.a + q.b}` : `${q.a} − ${q.b} = ${q.a - q.b}`)
      : `${q.b} + ${q.c} = ${q.b + q.c}`;
    steps.push({ icon: '📦', text: '小括号里的要先算', math: innerText });
    steps.push({ icon: '🎉', text: '再算括号外面的乘法', math: `${prompt}，得 ${q.answer}`, final: true });
    return { title: `混合运算：${prompt}`, steps };
  }
  if (q.prompt.includes('×') || q.prompt.includes('÷')) {
    steps.push({ icon: '✖️', text: '有乘除又有加减时，先算乘除', math: prompt });
    steps.push({ icon: '🎉', text: '再算加减', math: `${prompt}，得 ${q.answer}`, final: true });
    return { title: `混合运算：${prompt}`, steps };
  }
  const mid = q.prompt.includes('+') ? q.a + q.b : q.a - q.b;
  steps.push({ icon: '➡️', text: '只有加减时，从左往右算', math: `${q.a} ${q.prompt.includes('+') ? '+' : '−'} ${q.b} = ${mid}` });
  steps.push({ icon: '🎉', text: '再算下一步', math: `${prompt}，得 ${q.answer}`, final: true });
  return { title: `混合运算：${prompt}`, steps };
}

// ---------- 简单方程（天平法：两边同时变化） ----------
function explainEquation({ form, a, b, answer }) {
  const steps = [];
  if (form === 'x+a') {
    steps.push({ icon: '⚖️', text: `方程就是天平：两边一样重`, math: `X + ${a} = ${b}` });
    steps.push({ icon: '➖', text: `两边同时减去 ${a}，天平还是平的`, math: `X = ${b} − ${a}` });
    steps.push({ icon: '🎉', text: `所以`, math: `X = ${answer}`, final: true });
    return { title: `方程解析：X + ${a} = ${b}`, steps };
  }
  if (form === 'x-a') {
    steps.push({ icon: '⚖️', text: `方程就是天平：两边一样重`, math: `X − ${a} = ${b}` });
    steps.push({ icon: '➕', text: `两边同时加回 ${a}，天平还是平的`, math: `X = ${b} + ${a}` });
    steps.push({ icon: '🎉', text: `所以`, math: `X = ${answer}`, final: true });
    return { title: `方程解析：X − ${a} = ${b}`, steps };
  }
  if (form === 'a×x') {
    steps.push({ icon: '⚖️', text: `${a} 个 X 一起是 ${b}，那 1 个 X 是多少？`, math: `${a} × X = ${b}` });
    steps.push({ icon: '➗', text: `两边同时除以 ${a}`, math: `X = ${b} ÷ ${a}` });
    if (answer <= 9 && a <= 9) steps.push({ icon: '🧠', text: `想一想：${a} 乘几等于 ${b}？`, math: `${a} × ${answer} = ${b}` });
    steps.push({ icon: '🎉', text: `所以`, math: `X = ${answer}`, final: true });
    return { title: `方程解析：${a} × X = ${b}`, steps };
  }
  // x ÷ a = b
  steps.push({ icon: '⚖️', text: `X 被平均分成 ${a} 份，每份是 ${b}`, math: `X ÷ ${a} = ${b}` });
  steps.push({ icon: '✖️', text: `两边同时乘 ${a}，还原回 X`, math: `X = ${b} × ${a}` });
  steps.push({ icon: '🎉', text: `所以`, math: `X = ${answer}`, final: true });
  return { title: `方程解析：X ÷ ${a} = ${b}`, steps };
}

// ---------- 乘法 ----------
function explainMult({ a, b, answer }) {
  const steps = [];

  // 多位数 × 一位数：拆数法
  if (a >= 10) {
    if (a >= 100) {
      const hundreds = Math.floor(a / 100) * 100;
      const rest = a - hundreds;
      steps.push({ icon: '✂️', text: `把 ${a} 拆成 ${hundreds} 和 ${rest}`, math: `${a} = ${hundreds} + ${rest}` });
      steps.push({ icon: '💯', text: `整百先乘`, math: `${hundreds} × ${b} = ${hundreds * b}` });
      if (rest > 0) {
        steps.push({ icon: '1️⃣', text: `剩下的再乘`, math: `${rest} × ${b} = ${rest * b}` });
        steps.push({ icon: '🎉', text: `加在一起`, math: `${hundreds * b} + ${rest * b} = ${answer}`, final: true });
      } else {
        steps.push({ icon: '🎉', text: `所以`, math: `${a} × ${b} = ${answer}`, final: true });
      }
      return { title: `拆数法：${a} × ${b}`, steps };
    }
    const at = a - (a % 10), ao = a % 10;
    steps.push({ icon: '✂️', text: `把 ${a} 拆成 ${at} 和 ${ao}`, math: `${a} = ${at} + ${ao}` });
    steps.push({ icon: '🔟', text: `整十数先乘`, math: `${at} × ${b} = ${at * b}` });
    steps.push({ icon: '1️⃣', text: `个位数再乘`, math: `${ao} × ${b} = ${ao * b}` });
    steps.push({ icon: '🎉', text: `加在一起`, math: `${at * b} + ${ao * b} = ${answer}`, final: true });
    return { title: `拆数法：${a} × ${b}`, steps };
  }

  // 表内乘法：连加理解 + 口诀
  const addLine = Array.from({ length: b }, () => a).join(' + ');
  steps.push({ icon: '➕', text: `${a} × ${b} 就是 ${b} 个 ${a} 相加`, math: addLine });
  if (answer <= 20) steps.push({ icon: '🧠', text: `口诀：${MUL_TIPS[`${a}x${b}`] || MUL_TIPS[`${b}x${a}`] || ''}`, math: '' });
  steps.push({ icon: '🎉', text: `所以`, math: `${a} × ${b} = ${answer}`, final: true });
  return { title: `乘法解析：${a} × ${b}`, steps };
}

// 九九口诀表
const MUL_TIPS = (() => {
  const formal = { 1: ['一一得一'], 2: ['一二得二', '二二得四'], 3: ['一三得三', '二三得六', '三三得九'], 4: ['一四得四', '二四得八', '三四十二', '四四十六'], 5: ['一五得五', '二五一十', '三五十五', '四五二十', '五五二十五'], 6: ['一六得六', '二六十二', '三六十八', '四六二十四', '五六三十', '六六三十六'], 7: ['一七得七', '二七十四', '三七二十一', '四七二十八', '五七三十五', '六七四十二', '七七四十九'], 8: ['一八得八', '二八十六', '三八二十四', '四八三十二', '五八四十', '六八四十八', '七八五十六', '八八六十四'], 9: ['一九得九', '二九十八', '三九二十七', '四九三十六', '五九四十五', '六九五十四', '七九六十三', '八九七十二', '九九八十一'] };
  const tips = {};
  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    tips[`${a}x${b}`] = formal[hi][lo - 1]; // formal[大数][小数-1]，如 2×4 → 二四得八
  }
  return tips;
})();

// ---------- 除法 ----------
function explainDiv({ a, b, answer }) {
  const steps = [];
  const product = b * answer;
  steps.push({ icon: '🧠', text: `除法用乘法来想：${b} 乘几等于 ${a} 呢？`, math: '' });
  if (answer <= 9 && b <= 9) {
    steps.push({ icon: '📖', text: `想口诀：${MUL_TIPS[`${b}x${answer}`]}`, math: `${b} × ${answer} = ${product}` });
  } else {
    steps.push({ icon: '✖️', text: `试一试`, math: `${b} × ${answer} = ${product}` });
  }
  steps.push({ icon: '🎉', text: `所以`, math: `${a} ÷ ${b} = ${answer}`, final: true });
  return { title: `除法解析：${a} ÷ ${b}`, steps };
}

// ---------- 加法 ----------
function explainAdd({ a, b, answer }) {
  const steps = [];
  const big = Math.max(a, b), small = Math.min(a, b);

  // 十以内：数数法
  if (answer <= 10) {
    steps.push({ icon: '🙋', text: `先记住大数 ${big}，再往上数 ${small} 个：`, math: '' });
    const countUp = Array.from({ length: small }, (_, i) => big + i + 1).join('、');
    steps.push({ icon: '👉', text: `接着数：${countUp}`, math: '' });
    steps.push({ icon: '🎉', text: `所以 ${a} + ${b} 就是`, math: `${a} + ${b} = ${answer}`, final: true });
    return { title: `加法解析：${a} + ${b}`, steps };
  }

  // 20 以内：进位用凑十法，不进位用拆数法
  if (answer <= 20) {
    if (big >= 10) {
      // 不进位：拆两位数
      const [bt, bo] = splitTensOnes(big);
      steps.push({ icon: '✂️', text: `把 ${big} 拆成 ${bt} 和 ${bo}`, math: `${big} = ${bt} + ${bo}` });
      steps.push({ icon: '1️⃣', text: `个位先加`, math: `${bo} + ${small} = ${bo + small}` });
      steps.push({ icon: '🎉', text: `整十数再加回来`, math: `${bt} + ${bo + small} = ${answer}`, final: true });
      return { title: `拆数法：${a} + ${b}`, steps };
    }
    const toTen = 10 - big;
    const rest = small - toTen;
    steps.push({ icon: '👀', text: `看大数 ${big}，它还差 ${toTen} 就能凑成 10！`, math: '' });
    steps.push({ icon: '✂️', text: `把小数 ${small} 拆成 ${toTen} 和 ${rest}`, math: `${small} = ${toTen} + ${rest}` });
    steps.push({ icon: '🧲', text: `先凑十：${big} 加 ${toTen}`, math: `${big} + ${toTen} = 10` });
    steps.push({ icon: '🎉', text: `再加剩下的 ${rest}`, math: `10 + ${rest} = ${answer}`, final: true });
    return { title: `凑十法：${a} + ${b}`, steps };
  }

  // 三位数、万以内：按数位拆开再相加
  if (a >= 100 || b >= 100) {
    return explainWideAdd(a, b, answer);
  }

  // 100 以内进位：进十法（先凑成整十）
  const onesA = a % 10;
  const usesA = onesA !== 0 && 10 - onesA <= b;
  if (usesA) {
    const toTen = 10 - onesA;
    const rest = b - toTen;
    const rounded = a + toTen;
    steps.push({ icon: '👀', text: `${a} 的个位是 ${onesA}，还差 ${toTen} 就变成整十数！`, math: '' });
    steps.push({ icon: '✂️', text: `从 ${b} 里拆出 ${toTen}${rest > 0 ? ` 和 ${rest}` : ''}`, math: rest > 0 ? `${b} = ${toTen} + ${rest}` : `${b} = ${toTen}` });
    steps.push({ icon: '🧲', text: `先凑整十`, math: `${a} + ${toTen} = ${rounded}` });
    steps.push({ icon: '🎉', text: `再加剩下的${rest > 0 ? ` ${rest}` : ''}`, math: `${rounded} + ${rest} = ${answer}`, final: true });
    return { title: `进十法：${a} + ${b}`, steps };
  }

  // 100 以内不进位：拆数法（十位加十位，个位加个位）
  const [at, ao] = splitTensOnes(a);
  const [bt, bo] = splitTensOnes(b);
  steps.push({ icon: '✂️', text: `把两个数都拆开：整十数和个位数`, math: `${a} = ${at} + ${ao}，${b} = ${bt} + ${bo}` });
  steps.push({ icon: '🔟', text: `整十数相加`, math: `${at} + ${bt} = ${at + bt}` });
  steps.push({ icon: '1️⃣', text: `个位数相加`, math: `${ao} + ${bo} = ${ao + bo}` });
  steps.push({ icon: '🎉', text: `合在一起`, math: `${at + bt} + ${ao + bo} = ${answer}`, final: true });
  return { title: `拆数法：${a} + ${b}`, steps };
}

// ---------- 减法 ----------
function explainSub({ a, b, answer }) {
  const steps = [];

  // 十以内：倒数法
  if (a <= 10) {
    const countDown = Array.from({ length: b }, (_, i) => a - i - 1).join('、');
    steps.push({ icon: '🙋', text: `从 ${a} 开始，往回数 ${b} 个：`, math: '' });
    steps.push({ icon: '👈', text: `倒数：${countDown}`, math: '' });
    steps.push({ icon: '🎉', text: `数到的最后一个就是答案`, math: `${a} − ${b} = ${answer}`, final: true });
    return { title: `减法解析：${a} − ${b}`, steps };
  }

  const onesA = a % 10;

  if (a >= 100 || b >= 100) {
    return explainWideSub(a, b, answer);
  }

  // 两位数减两位数：十位减十位、个位减个位，个位不够减向十位借 1
  if (b >= 10) {
    const [at, ao] = splitTensOnes(a);
    const [bt, bo] = splitTensOnes(b);
    if (ao >= bo) {
      steps.push({ icon: '✂️', text: `把两个数都拆开：整十数和个位数`, math: `${a} = ${at} + ${ao}，${b} = ${bt} + ${bo}` });
      steps.push({ icon: '1️⃣', text: `个位先减`, math: `${ao} − ${bo} = ${ao - bo}` });
      steps.push({ icon: '🔟', text: `十位再减`, math: `${at} − ${bt} = ${at - bt}` });
      steps.push({ icon: '🎉', text: `合在一起`, math: `${at - bt} + ${ao - bo} = ${answer}`, final: true });
      return { title: `拆数法：${a} − ${b}`, steps };
    }
    // 个位不够减：从十位借 1 当 10（a > b 保证借位后十位仍然够减）
    steps.push({ icon: '✂️', text: `个位 ${ao} 不够减 ${bo}，从十位借 1 当 10`, math: `${a} = ${at - 10} + ${ao + 10}` });
    steps.push({ icon: '1️⃣', text: `个位先减`, math: `${ao + 10} − ${bo} = ${ao + 10 - bo}` });
    steps.push({ icon: '🔟', text: `十位再减`, math: `${at - 10} − ${bt} = ${at - 10 - bt}` });
    steps.push({ icon: '🎉', text: `合在一起`, math: `${at - 10 - bt} + ${ao + 10 - bo} = ${answer}`, final: true });
    return { title: `借位减法：${a} − ${b}`, steps };
  }

  // 退位减（个位不够减）：20 以内用破十法，100 以内用拆十法
  if (onesA < b) {
    if (a <= 20) {
      // 破十法：15 − 8 → 拆成 10 和 5 → 10 − 8 = 2 → 5 + 2 = 7
      const rest = a - 10;
      steps.push({ icon: '✂️', text: `把 ${a} 拆成 10 和 ${rest}`, math: `${a} = 10 + ${rest}` });
      steps.push({ icon: '💥', text: `先破十：用 10 去减`, math: `10 − ${b} = ${10 - b}` });
      steps.push({ icon: '🎉', text: `再把另一部分补回来`, math: `${rest} + ${10 - b} = ${answer}`, final: true });
      return { title: `破十法：${a} − ${b}`, steps };
    }
    // 拆十法（借一当十）：23 − 8 → 拆成 20 和 13 → 13 − 8 = 5 → 20 + 5 = 25
    const tens = a - onesA;
    const onesPart = onesA + 10;
    steps.push({ icon: '✂️', text: `把 ${a} 拆成 ${tens} 和 ${onesPart}`, math: `${a} = ${tens} + ${onesPart}` });
    steps.push({ icon: '💥', text: `先用十几去减（拆十）`, math: `${onesPart} − ${b} = ${onesPart - b}` });
    steps.push({ icon: '🎉', text: `再把整十数加回来`, math: `${tens} + ${onesPart - b} = ${answer}`, final: true });
    return { title: `拆十法：${a} − ${b}`, steps };
  }

  // 不退位减（个位够减）：拆数法（个位减个位，十位不变）
  const [at, ao] = splitTensOnes(a);
  steps.push({ icon: '✂️', text: `把 ${a} 拆成 ${at} 和 ${ao}`, math: `${a} = ${at} + ${ao}` });
  steps.push({ icon: '1️⃣', text: `个位先减`, math: `${ao} − ${b} = ${ao - b}` });
  steps.push({ icon: '🎉', text: `十位不变，合起来`, math: `${at} + ${ao - b} = ${answer}`, final: true });
  return { title: `拆数法：${a} − ${b}`, steps };
}

function explainWideAdd(a, b, answer) {
  const [ah, at, ao] = splitPlaces(a);
  const [bh, bt, bo] = splitPlaces(b);
  const ones = ao + bo;
  const tens = at + bt + (ones >= 10 ? 10 : 0);
  return {
    title: `拆数法：${a} + ${b}`,
    steps: [
      { icon: '✂️', text: '按数位拆开再相加', math: `${a} = ${ah} + ${at} + ${ao}，${b} = ${bh} + ${bt} + ${bo}` },
      { icon: '1️⃣', text: ones >= 10 ? '个位相加满十，向十位进 1' : '个位先加', math: `${ao} + ${bo} = ${ones}` },
      { icon: '🔟', text: tens >= 100 ? '十位相加满十个十，向百位进 1' : '十位再加', math: `${at} + ${bt}${ones >= 10 ? ' + 10' : ''} = ${tens}` },
      { icon: '🎉', text: '合在一起', math: `${a} + ${b} = ${answer}`, final: true },
    ],
  };
}

function explainWideSub(a, b, answer) {
  return {
    title: `拆数法：${a} − ${b}`,
    steps: [
      { icon: '✂️', text: '相同数位对齐，从个位减起', math: `${a} − ${b}` },
      { icon: '1️⃣', text: (a % 10) < (b % 10) ? '个位不够减，向高位借 1' : '个位先减', math: `先看个位 ${a % 10} 和 ${b % 10}` },
      { icon: '🎉', text: '减完就是差', math: `${a} − ${b} = ${answer}`, final: true },
    ],
  };
}

function splitPlaces(n) {
  const ao = n % 10;
  const at = Math.floor(n / 10) % 10 * 10;
  const ah = Math.floor(n / 100) * 100;
  return [ah, at, ao];
}

function splitTensOnes(n) {
  const o = n % 10;
  return [n - o, o];
}
