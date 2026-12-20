// 自由练习难度：按档案里的年级 + 上下册切换简单 / 进阶 / 挑战。
// 依据本仓库 data/knowledge/ 的人教版 1–3 年级知识点，不按笼统的「几年级一个范围」。
// 没选册时按一年级上册，并继续兼容旧的 10 / 20 / 100 出题入口。

export const VOLUMES = ['1上', '1下', '2上', '2下', '3上', '3下'];

const TIER_UI = {
  easy: { name: '简单', tag: '⭐ 简单', tagClass: 'tag-easy' },
  mid: { name: '进阶', tag: '⭐⭐ 进阶', tagClass: 'tag-mid' },
  hard: { name: '挑战', tag: '⭐⭐⭐ 挑战', tagClass: 'tag-hard' },
};

/** 旧存档和旧测试仍用 10 / 20 / 100，标签保持「N 以内」。 */
export const LEGACY_LEVELS = {
  add: { 10: '10 以内', 20: '20 以内', 100: '100 以内' },
  sub: { 10: '10 以内', 20: '20 以内', 100: '100 以内' },
  mult: { 10: '10 以内', 20: '20 以内', 100: '100 以内' },
  div: { 10: '10 以内', 20: '20 以内', 100: '100 以内' },
  eq: { 10: '10 以内', 20: '20 以内', 100: '100 以内' },
};

function tier(id, rank, big, unit, scope, spec, basis) {
  const ui = TIER_UI[rank];
  return { id, rank, big, unit, scope, spec, basis, name: ui.name, tag: ui.tag, tagClass: ui.tagClass };
}

// 每一册、每一个口算模块三档。id 写入 stats 的 module_level，同一技能跨册复用同一个 id。
const TABLE = {
  add: {
    '1上': [
      tier(10, 'easy', '10', '以内', '10以内加法', { kind: 'legacy', level: 10 }, '一年级上册：10以内的加法'),
      tier(18, 'mid', '20', '不进位', '20以内不进位加法', { kind: 'add', mode: 'nocarry20' }, '一年级上册：20以内不进位加法'),
      tier(21, 'hard', '20', '进位', '20以内进位加法', { kind: 'add', mode: 'carry20' }, '一年级上册：20以内的进位加法、凑十法'),
    ],
    '1下': [
      tier(20, 'easy', '20', '以内', '20以内加法', { kind: 'legacy', level: 20 }, '一年级上册已学完20以内进位加法，下册以此为起点'),
      tier(30, 'mid', '100', '口算', '100以内口算加法', { kind: 'add', mode: 'oral100' }, '一年级下册：两位数加一位数或整十数，含进位'),
      tier(100, 'hard', '100', '笔算', '100以内笔算加法', { kind: 'legacy', level: 100 }, '一年级下册：两位数加两位数'),
    ],
    '2上': [
      tier(100, 'easy', '100', '以内', '100以内加法', { kind: 'legacy', level: 100 }, '二年级上册巩固一年级下册的100以内加法'),
      tier(101, 'mid', '100', '进位', '100以内进位加法', { kind: 'add', mode: 'carry100' }, '二年级上册继续练100以内进位加法'),
      tier(110, 'hard', '连加', '100以内', '100以内连加', { kind: 'chain', op: '+', max: 100 }, '一年级上册连加，二年级扩到100以内'),
    ],
    '2下': [
      tier(100, 'easy', '100', '以内', '100以内加法', { kind: 'legacy', level: 100 }, '二年级下册仍以100以内加法为熟练起点'),
      tier(200, 'mid', '几百', '几十', '几百几十口算加法', { kind: 'add', mode: 'hundreds' }, '二年级下册：几百几十加几百几十'),
      tier(1000, 'hard', '三位', '加法', '三位数加法', { kind: 'add', mode: 'digits3' }, '二年级下册：三位数加三位数，含连续进位'),
    ],
    '3上': [
      tier(1000, 'easy', '三位', '加法', '三位数加法', { kind: 'add', mode: 'digits3' }, '三年级上册以二年级下册的三位数加法为起点'),
      tier(10000, 'mid', '万', '以内', '万以内加法', { kind: 'add', mode: 'wan' }, '二年级下册已学万以内加减，三年级继续巩固'),
      tier(300, 'hard', '混合', '运算', '混合运算', { kind: 'mix', paren: false }, '三年级上册：同级运算与两级运算'),
    ],
    '3下': [
      tier(10000, 'easy', '万', '以内', '万以内加法', { kind: 'add', mode: 'wan' }, '三年级下册复习万以内加法'),
      tier(300, 'mid', '混合', '运算', '混合运算', { kind: 'mix', paren: false }, '三年级上册混合运算，下册继续练'),
      tier(310, 'hard', '括号', '混合', '含括号的混合运算', { kind: 'mix', paren: true }, '三年级上册：含有小括号的两级运算'),
    ],
  },
  sub: {
    '1上': [
      tier(10, 'easy', '10', '以内', '10以内减法', { kind: 'legacy', level: 10 }, '一年级上册：10以内的减法'),
      tier(12, 'mid', '连减', '10以内', '10以内连减', { kind: 'chain', op: '−', max: 10 }, '一年级上册：连加和连减'),
      tier(19, 'hard', '20', '不退位', '20以内不退位减法', { kind: 'sub', mode: 'noborrow20' }, '一年级上册尚未学退位减，挑战停在不退位'),
    ],
    '1下': [
      tier(22, 'easy', '20', '退位', '20以内退位减法', { kind: 'sub', mode: 'borrow20' }, '一年级下册：20以内的退位减法'),
      tier(32, 'mid', '100', '口算', '100以内口算减法', { kind: 'sub', mode: 'oral100' }, '一年级下册：两位数减一位数或整十数，含退位'),
      tier(100, 'hard', '100', '笔算', '100以内笔算减法', { kind: 'legacy', level: 100 }, '一年级下册：两位数减两位数'),
    ],
    '2上': [
      tier(100, 'easy', '100', '以内', '100以内减法', { kind: 'legacy', level: 100 }, '二年级上册巩固100以内减法'),
      tier(102, 'mid', '100', '退位', '100以内退位减法', { kind: 'sub', mode: 'borrow100' }, '二年级上册继续练100以内退位减法'),
      tier(112, 'hard', '连减', '100以内', '100以内连减', { kind: 'chain', op: '−', max: 100 }, '一年级下册用连减解决问题，二年级扩到100以内'),
    ],
    '2下': [
      tier(100, 'easy', '100', '以内', '100以内减法', { kind: 'legacy', level: 100 }, '二年级下册仍以100以内减法为熟练起点'),
      tier(201, 'mid', '几百', '几十', '几百几十口算减法', { kind: 'sub', mode: 'hundreds' }, '二年级下册：几百几十减几百几十'),
      tier(1000, 'hard', '三位', '减法', '三位数减法', { kind: 'sub', mode: 'digits3' }, '二年级下册：三位数减三位数，含连续退位'),
    ],
    '3上': [
      tier(1000, 'easy', '三位', '减法', '三位数减法', { kind: 'sub', mode: 'digits3' }, '三年级上册以三位数减法为起点'),
      tier(10000, 'mid', '万', '以内', '万以内减法', { kind: 'sub', mode: 'wan' }, '巩固万以内减法'),
      tier(300, 'hard', '混合', '运算', '混合运算', { kind: 'mix', paren: false }, '三年级上册：同级运算与两级运算'),
    ],
    '3下': [
      tier(10000, 'easy', '万', '以内', '万以内减法', { kind: 'sub', mode: 'wan' }, '三年级下册复习万以内减法'),
      tier(300, 'mid', '混合', '运算', '混合运算', { kind: 'mix', paren: false }, '三年级继续练混合运算'),
      tier(310, 'hard', '括号', '混合', '含括号的混合运算', { kind: 'mix', paren: true }, '含有小括号的两级运算'),
    ],
  },
  mult: {
    '1上': [
      tier(10, 'easy', '10', '以内', '积不超过10', { kind: 'legacy', level: 10 }, '一年级上册尚未学乘法，只作相同加数启蒙'),
      tier(20, 'mid', '20', '以内', '积不超过20', { kind: 'legacy', level: 20 }, '一年级乘法启蒙，积扩到20'),
      tier(5, 'hard', '2～5', '乘法', '2～5的乘法', { kind: 'mult', mode: 'table', lo: 2, hi: 5 }, '略早于二年级上册的2～6口诀'),
    ],
    '1下': [
      tier(20, 'easy', '20', '以内', '积不超过20', { kind: 'legacy', level: 20 }, '一年级下册仍未正式学乘法'),
      tier(6, 'mid', '2～6', '口诀', '2～6的乘法', { kind: 'mult', mode: 'table', lo: 2, hi: 6 }, '预习二年级上册2～6的乘法口诀'),
      tier(9, 'hard', '表内', '乘法', '表内乘法', { kind: 'mult', mode: 'table', lo: 1, hi: 9 }, '预习表内乘法'),
    ],
    '2上': [
      tier(6, 'easy', '2～6', '口诀', '2～6的乘法口诀', { kind: 'mult', mode: 'table', lo: 2, hi: 6 }, '二年级上册：2～6的乘法口诀'),
      tier(9, 'mid', '表内', '乘法', '表内乘法', { kind: 'mult', mode: 'table', lo: 1, hi: 9 }, '二年级上册：7～9的乘法口诀，合成表内乘法'),
      tier(57, 'hard', '乘加', '乘减', '乘加与乘减', { kind: 'muladd' }, '二年级上册：乘加、乘减，先乘后加减'),
    ],
    '2下': [
      tier(9, 'easy', '表内', '乘法', '表内乘法', { kind: 'mult', mode: 'table', lo: 1, hi: 9 }, '二年级下册复习表内乘法'),
      tier(57, 'mid', '乘加', '乘减', '乘加与乘减', { kind: 'muladd' }, '二年级继续练乘加、乘减'),
      tier(70, 'hard', '整十', '乘法', '整十数乘一位数', { kind: 'mult', mode: 'tens' }, '预习三年级上册口算乘法'),
    ],
    '3上': [
      tier(9, 'easy', '表内', '乘法', '表内乘法', { kind: 'mult', mode: 'table', lo: 1, hi: 9 }, '三年级上册以表内乘法为起点'),
      tier(100, 'mid', '两位', '乘一位', '两位数乘一位数', { kind: 'legacy', level: 100 }, '三年级上册：多位数乘一位数，先练两位数'),
      tier(300, 'hard', '三位', '乘一位', '三位数乘一位数', { kind: 'mult', mode: 'digits3' }, '三年级上册：三位数乘一位数，含进位'),
    ],
    '3下': [
      tier(100, 'easy', '两位', '乘一位', '两位数乘一位数', { kind: 'legacy', level: 100 }, '三年级下册复习两位数乘一位数'),
      tier(300, 'mid', '三位', '乘一位', '三位数乘一位数', { kind: 'mult', mode: 'digits3' }, '三年级下册复习三位数乘一位数'),
      tier(75, 'hard', '含0', '乘法', '因数含0的乘法', { kind: 'mult', mode: 'zero' }, '三年级上册：因数中间或末尾有0的乘法'),
    ],
  },
  div: {
    '1上': [
      tier(10, 'easy', '10', '以内', '10以内平均分', { kind: 'legacy', level: 10 }, '一年级上册尚未学除法，只作平均分启蒙'),
      tier(20, 'mid', '20', '以内', '20以内整除', { kind: 'legacy', level: 20 }, '一年级除法启蒙'),
      tier(6, 'hard', '2～6', '求商', '用2～6口诀求商', { kind: 'div', mode: 'table', lo: 2, hi: 6 }, '预习二年级上册表内除法'),
    ],
    '1下': [
      tier(20, 'easy', '20', '以内', '20以内整除', { kind: 'legacy', level: 20 }, '一年级下册仍未正式学除法'),
      tier(6, 'mid', '2～6', '求商', '用2～6口诀求商', { kind: 'div', mode: 'table', lo: 2, hi: 6 }, '预习二年级上册用2～6的乘法口诀求商'),
      tier(9, 'hard', '表内', '除法', '表内除法', { kind: 'div', mode: 'table', lo: 2, hi: 9 }, '预习表内除法'),
    ],
    '2上': [
      tier(6, 'easy', '2～6', '求商', '用2～6口诀求商', { kind: 'div', mode: 'table', lo: 2, hi: 6 }, '二年级上册：用2～6的乘法口诀求商'),
      tier(9, 'mid', '7～9', '求商', '用7～9口诀求商', { kind: 'div', mode: 'table', lo: 7, hi: 9 }, '二年级上册：用7～9的乘法口诀求商'),
      tier(90, 'hard', '表内', '除法', '表内除法', { kind: 'div', mode: 'table', lo: 2, hi: 9 }, '二年级上册表内乘除综合'),
    ],
    '2下': [
      tier(90, 'easy', '表内', '除法', '表内除法', { kind: 'div', mode: 'table', lo: 2, hi: 9 }, '二年级下册以表内除法为起点'),
      tier(50, 'mid', '有余', '除法', '有余数的除法', { kind: 'div', mode: 'remainder' }, '二年级下册：有余数的除法，余数比除数小'),
      tier(52, 'hard', '余数', '应用', '有余数除法应用', { kind: 'div', mode: 'remainderWord' }, '二年级下册：有余数除法的应用'),
    ],
    '3上': [
      tier(90, 'easy', '表内', '除法', '表内除法', { kind: 'div', mode: 'table', lo: 2, hi: 9 }, '三年级上册复习表内除法'),
      tier(50, 'mid', '有余', '除法', '有余数的除法', { kind: 'div', mode: 'remainder' }, '三年级上册继续练有余数除法'),
      tier(80, 'hard', '整十', '除法', '整十整百除以一位数', { kind: 'div', mode: 'tens' }, '预习三年级下册口算除法'),
    ],
    '3下': [
      tier(80, 'easy', '整十', '除法', '整十整百除以一位数', { kind: 'div', mode: 'tens' }, '三年级下册：口算整十、整百数除以一位数'),
      tier(100, 'mid', '两位', '除一位', '两位数除以一位数', { kind: 'legacy', level: 100 }, '三年级下册：除数是一位数的除法，先练两位数'),
      tier(300, 'hard', '三位', '除一位', '三位数除以一位数', { kind: 'div', mode: 'digits3' }, '三年级下册：三位数除以一位数'),
    ],
  },
  eq: {
    '1上': [
      tier(11, 'easy', '10', '加减', '10以内加减方程', { kind: 'eq', mode: 'addsub', max: 10 }, '一年级上册用加减法解决问题，并开始想加算减'),
      tier(23, 'mid', '20', '加减', '20以内加减方程', { kind: 'eq', mode: 'addsub', max: 20 }, '一年级上册：逆向用加法解决问题，如9＋□＝15'),
      tier(24, 'hard', '未知', '加数', '求未知加数', { kind: 'eq', mode: 'unknownAdd', max: 20 }, '一年级上册：已知总数和一部分，求另一部分'),
    ],
    '1下': [
      tier(23, 'easy', '20', '加减', '20以内加减方程', { kind: 'eq', mode: 'addsub', max: 20 }, '一年级下册数墙、部分与整体，仍在20以内求未知'),
      tier(30, 'mid', '100', '加减', '100以内加减方程', { kind: 'eq', mode: 'addsub', max: 100 }, '一年级下册数量间的加减关系'),
      tier(100, 'hard', '100', '以内', '100以内方程', { kind: 'legacy', level: 100 }, '一年级下册方程范围扩到100以内，并开始出现乘除形式'),
    ],
    '2上': [
      tier(30, 'easy', '100', '加减', '100以内加减方程', { kind: 'eq', mode: 'addsub', max: 100 }, '二年级上册继续用加减关系求未知'),
      tier(6, 'mid', '乘法', '方程', '表内乘法方程', { kind: 'eq', mode: 'mul', lo: 2, hi: 6 }, '二年级上册学乘法后，用方程表示几个几'),
      tier(9, 'hard', '除法', '方程', '表内除法方程', { kind: 'eq', mode: 'div', lo: 2, hi: 9 }, '二年级上册学除法后，用方程表示平均分'),
    ],
    '2下': [
      tier(30, 'easy', '100', '加减', '100以内加减方程', { kind: 'eq', mode: 'addsub', max: 100 }, '二年级下册仍以100以内加减求未知为起点'),
      tier(1000, 'mid', '万内', '求未知', '万以内加减求未知', { kind: 'eq', mode: 'addsub', max: 1000 }, '二年级下册：加减法各部分间的关系，如□＋250＝600'),
      tier(90, 'hard', '乘除', '方程', '表内乘除方程', { kind: 'eq', mode: 'muldiv' }, '二年级下册数量间的乘除关系'),
    ],
    '3上': [
      tier(1000, 'easy', '万内', '加减', '万以内加减方程', { kind: 'eq', mode: 'addsub', max: 1000 }, '三年级上册以万以内加减求未知为起点'),
      tier(70, 'mid', '乘法', '方程', '乘一位数方程', { kind: 'eq', mode: 'mul', lo: 2, hi: 9, wide: true }, '三年级上册多位数乘一位数，用方程求未知因数'),
      tier(80, 'hard', '除法', '方程', '一位数除法方程', { kind: 'eq', mode: 'div', lo: 2, hi: 9, wide: true }, '预习三年级下册一位数除法，用方程求未知'),
    ],
    '3下': [
      tier(70, 'easy', '乘法', '方程', '乘一位数方程', { kind: 'eq', mode: 'mul', lo: 2, hi: 9, wide: true }, '三年级下册复习乘一位数方程'),
      tier(200, 'mid', '除法', '方程', '一位数除法方程', { kind: 'eq', mode: 'div', lo: 2, hi: 9, wide: true }, '三年级下册除数是一位数的除法'),
      tier(10000, 'hard', '万内', '综合', '万以内综合方程', { kind: 'eq', mode: 'mix', max: 1000 }, '三年级综合加减乘除求未知数'),
    ],
  },
};

const SPEC_INDEX = (() => {
  const index = { add: {}, sub: {}, mult: {}, div: {}, eq: {} };
  for (const module of Object.keys(TABLE)) {
    for (const volume of VOLUMES) {
      for (const item of TABLE[module][volume]) {
        index[module][item.id] = item;
      }
    }
    for (const [level, scope] of Object.entries(LEGACY_LEVELS[module])) {
      if (!index[module][level]) {
        index[module][level] = {
          id: Number(level),
          scope,
          spec: { kind: 'legacy', level: Number(level) },
          basis: '旧版自由练习难度',
        };
      }
    }
  }
  return index;
})();

export function volumeKey(grade, semester) {
  const g = Number(grade);
  const s = semester === '下' ? '下' : '上';
  if (![1, 2, 3].includes(g)) return '1上';
  return `${g}${s}`;
}

export function resolveVolume(profile) {
  if (!profile || ![1, 2, 3].includes(Number(profile.grade))) {
    return { grade: 1, semester: '上', key: '1上', fallback: true };
  }
  const semester = profile.semester === '下' ? '下' : '上';
  return { grade: Number(profile.grade), semester, key: `${profile.grade}${semester}`, fallback: false };
}

export function tiersFor(module, grade, semester) {
  const key = volumeKey(grade, semester);
  const list = TABLE[module]?.[key] || TABLE.add['1上'];
  return list.map(item => ({ ...item }));
}

export function findTier(module, level) {
  return SPEC_INDEX[module]?.[Number(level)] || null;
}

export function specForLevel(module, level) {
  if (level && typeof level === 'object') return level;
  const n = Number(level);
  if (n === 10 || n === 20 || n === 100) return { kind: 'legacy', level: n };
  return findTier(module, n)?.spec || { kind: 'legacy', level: 10 };
}

export function levelLabel(module, level) {
  const n = Number(level);
  if (LEGACY_LEVELS[module]?.[n]) return LEGACY_LEVELS[module][n];
  const found = findTier(module, n);
  if (found) return found.scope;
  return `${level} 以内`;
}

export function volumeCaption(profile) {
  const vol = resolveVolume(profile);
  if (vol.fallback) return '还没选年级，先按一年级上册';
  return `按 ${vol.grade}年级${vol.semester}册来选难度`;
}

export function allTierRows() {
  const rows = [];
  for (const module of Object.keys(TABLE)) {
    for (const volume of VOLUMES) {
      for (const item of TABLE[module][volume]) rows.push({ module, volume, ...item });
    }
  }
  return rows;
}
