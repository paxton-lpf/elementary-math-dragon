// 打印练习卷：自由口算仍按模块出题；也可以按薄弱知识点或当前册章节出卷。

import { isSupported, safeSvg, toQuizQuestion } from './adapter.js';
import { ensureLoaded } from './knowledge.js';
import { listPracticeRows } from './mastery.js';
import { generateQuestions } from './questions.js';
import { resolveVolume, tiersFor } from './levels.js';
import { getProfile, getRawSave } from './storage.js';
import { canGenerate, generateForTopic } from './topic-gen.js';
import { sfx } from './audio.js';

const $ = (sel) => document.querySelector(sel);

const MODULES = [
  { key: 'add', label: '➕ 加法' },
  { key: 'sub', label: '➖ 减法' },
  { key: 'mult', label: '✖️ 乘法' },
  { key: 'div', label: '➗ 除法' },
  { key: 'eq', label: '⚖️ 方程' },
  { key: 'mix', label: '🎲 混合' },
];
const COUNTS = [{ key: 10, label: '10 题' }, { key: 20, label: '20 题' }, { key: 30, label: '30 题' }, { key: 50, label: '50 题' }];
const FLAGS = [{ key: 'answers', label: '📄 附答案页' }, { key: 'name', label: '✏️ 姓名/日期栏' }];
const MODES = [
  { key: 'oral', label: '自由口算' },
  { key: 'weak', label: '薄弱知识点' },
  { key: 'chapter', label: '按章节' },
];
const GRADE_CN = { 1: '一', 2: '二', 3: '三' };
const BLANK_HTML = '<span class="ws-blank ws-blank-inline" aria-hidden="true"></span>';
const GEN_GUARD_PER_QUESTION = 40;
const MIN_GEN_GUARD = 80;
const DENSE_QUESTION_COUNT = 30;
const GRID_COLS_DEFAULT = 2;
const GRID_COLS_DENSE = 3;
const WIDE_CJK_MIN = 6;
const WIDE_TEXT_MIN = 28;

export function mixScopeLabel(grade, semester) {
  const gradeName = GRADE_CN[grade] || String(grade);
  const term = semester === '下' ? '下' : '上';
  return `${gradeName}年级${term}册混合`;
}

const cfg = { mode: 'oral', module: 'add', rank: 'easy', level: 10, count: 20, answers: false, name: true, chapter: '' };
let inited = false;

function currentTiers() {
  const vol = resolveVolume(getProfile());
  if (cfg.module === 'mix') {
    return tiersFor('add', vol.grade, vol.semester).map(t => ({
      ...t,
      scope: mixScopeLabel(vol.grade, vol.semester),
    }));
  }
  return tiersFor(cfg.module, vol.grade, vol.semester);
}

function syncLevelFromRank() {
  const tiers = currentTiers();
  const picked = tiers.find(t => t.rank === cfg.rank) || tiers[0];
  cfg.rank = picked.rank;
  cfg.level = picked.id;
  return tiers;
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** 题面规范化，用来判断两道打印题是不是同一道。 */
export function questionPrintKey(q) {
  if (!q) return '';
  const raw = q.prompt
    ? String(q.prompt)
    : q.op === 'eq'
      ? `eq:${q.form || ''}:${q.a}:${q.b}`
      : `${q.a ?? ''}${q.op ?? ''}${q.b ?? ''}${q.c != null ? `:${q.c}` : ''}`;
  return raw
    .replace(/\s+/g, '')
    .replace(/[＋]/g, '+')
    .replace(/[－−]/g, '-')
    .replace(/[×xX]/g, '×')
    .replace(/[÷]/g, '÷')
    .replace(/[＝]/g, '=')
    .replace(/[？?]/g, '?');
}

function fillBlanks(text) {
  return escapeText(text).replaceAll('□', BLANK_HTML);
}

/** 文字应用题、概念题和带图题跨整行；短算式仍走多列。 */
export function isWideWorksheetItem(q) {
  if (!q) return false;
  if (q.figure) return true;
  const prompt = String(q.prompt || '').trim();
  if (!prompt) return false;
  if (q.op === 'eq') return false;
  const stripped = prompt.replace(/先写商[，,]?\s*再写余数[。.]?$/, '').trim();
  const cjk = (stripped.match(/[\u4e00-\u9fff]/g) || []).length;
  const hasEq = /[=＝]/.test(stripped);
  const hasOp = /[+＋\-−×÷]/.test(stripped);
  if (hasEq && hasOp && cjk <= 8 && !/[。]/.test(stripped)) return false;
  if (cjk >= WIDE_CJK_MIN || prompt.length >= WIDE_TEXT_MIN) return true;
  return /[。]/.test(prompt);
}

/** 30 / 50 题用 3 列排满页宽，10 / 20 题保持 2 列。 */
export function worksheetGridColumns(count) {
  return Number(count) >= DENSE_QUESTION_COUNT ? GRID_COLS_DENSE : GRID_COLS_DEFAULT;
}

/** 打印题面：未知数位置放填空线，只有求结果的算式才在等号后留空。 */
export function formatWorksheetStem(q) {
  if (q?.op === 'eq' && !q.prompt) {
    const a = escapeText(q.a);
    const b = escapeText(q.b);
    if (q.form === 'x+a') return { html: `${BLANK_HTML} + ${a} = ${b}`, trailingBlank: false };
    if (q.form === 'x-a') return { html: `${BLANK_HTML} − ${a} = ${b}`, trailingBlank: false };
    if (q.form === 'a×x') return { html: `${a} × ${BLANK_HTML} = ${b}`, trailingBlank: false };
    return { html: `${BLANK_HTML} ÷ ${a} = ${b}`, trailingBlank: false };
  }
  if (q?.prompt) {
    const raw = String(q.prompt).trim();
    if (raw.includes('□')) return { html: fillBlanks(raw), trailingBlank: false };
    if (/=\s*[？?]\s*$/.test(raw)) {
      const stem = raw.replace(/=\s*[？?]\s*$/, '=');
      return { html: `${escapeText(stem)} ${BLANK_HTML}`, trailingBlank: false };
    }
    return { html: escapeText(raw), trailingBlank: true };
  }
  if (q?.op && q.a != null && q.b != null) {
    return { html: `${escapeText(q.a)} ${escapeText(q.op)} ${escapeText(q.b)} =`, trailingBlank: true };
  }
  return { html: escapeText(textOf(q || {})), trailingBlank: true };
}

export function shortfallNotice(uniqueCount, requested) {
  if (!(uniqueCount < requested)) return '';
  return `当前范围共有 ${uniqueCount} 道不重复题，已全部列出。`;
}

function takeUnique(questions, seenKeys, q, count) {
  if (!q || questions.length >= count) return false;
  const key = questionPrintKey(q);
  if (!key || seenKeys.has(key)) return false;
  seenKeys.add(key);
  questions.push(q);
  return true;
}

function pullBankRoundRobin(rows, field, questions, seenKeys, count) {
  let progressed = true;
  while (questions.length < count && progressed) {
    progressed = false;
    for (const row of rows) {
      if (questions.length >= count) break;
      while (row[field].length) {
        const raw = row[field].shift();
        const q = toQuizQuestion(raw, { topicName: row.topic.name });
        if (takeUnique(questions, seenKeys, q, count)) {
          progressed = true;
          break;
        }
      }
    }
  }
}

/** 按章节或薄弱知识点组卷：先静态题，再同主题变式，绝不重复凑数。 */
export function assemblePrintQuestions(topics, index, data, count) {
  const questions = [];
  const seenKeys = new Set();
  const rows = (topics || []).map(topic => {
    const seen = new Set(data?.mastery?.[topic.id]?.seen || []);
    const playable = (index.questionsByTopic.get(topic.id) || []).filter(isSupported);
    return {
      topic,
      unused: playable.filter(q => !seen.has(q.id)),
      used: playable.filter(q => seen.has(q.id)),
    };
  });
  pullBankRoundRobin(rows, 'unused', questions, seenKeys, count);
  pullBankRoundRobin(rows, 'used', questions, seenKeys, count);

  const generators = (topics || []).filter(t => canGenerate(t.id));
  const usedIds = new Set(questions.map(q => q.questionId).filter(Boolean));
  let guard = 0;
  const maxGuard = Math.max(MIN_GEN_GUARD, count * GEN_GUARD_PER_QUESTION);
  while (questions.length < count && generators.length && guard < maxGuard) {
    const topic = generators[guard % generators.length];
    guard += 1;
    const batch = generateForTopic(topic.id, 1, { topicName: topic.name, avoid: [...usedIds] });
    const q = batch[0];
    if (!q) continue;
    if (q.questionId) usedIds.add(q.questionId);
    takeUnique(questions, seenKeys, q, count);
  }

  return {
    questions,
    requested: count,
    uniqueCount: questions.length,
    short: questions.length < count,
  };
}

/** 渲染一组可切换的标签 */
function renderTabs(sel, items, getActive, onPick) {
  const box = $(sel);
  if (!box) return;
  const paintActive = (root) => {
    [...root.children].forEach((child, i) => {
      const item = items[i];
      if (item) child.classList.toggle('active', !!getActive(item.key));
    });
  };
  box.innerHTML = '';
  items.forEach((it) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'py-pool-tab' + (getActive(it.key) ? ' active' : '');
    btn.textContent = it.label;
    btn.addEventListener('click', () => {
      sfx.pickup();
      onPick(it.key);
      const root = $(sel);
      if (root) paintActive(root);
    });
    box.appendChild(btn);
  });
}

/** 题面文本 */
function textOf(q) {
  if (q.prompt) return q.prompt;
  if (q.op !== 'eq') return `${q.a} ${q.op} ${q.b} =`;
  if (q.form === 'x+a') return `x + ${q.a} = ${q.b}`;
  if (q.form === 'x-a') return `x − ${q.a} = ${q.b}`;
  if (q.form === 'a×x') return `${q.a} × x = ${q.b}`;
  return `x ÷ ${q.a} = ${q.b}`;
}

function answerOf(q) {
  return q.answerDisplay != null ? q.answerDisplay : q.answer;
}

/** 出题：混合模式按模块轮换，保证题型均匀 */
function buildOralQuestions() {
  const vol = resolveVolume(getProfile());
  if (cfg.module !== 'mix') {
    const tier = tiersFor(cfg.module, vol.grade, vol.semester).find(t => t.rank === cfg.rank);
    return generateQuestions(cfg.module, tier ? tier.id : cfg.level, cfg.count);
  }
  const list = [];
  const keys = MODULES.map(m => m.key).filter(k => k !== 'mix');
  for (let i = 0; i < cfg.count; i++) {
    const module = keys[i % keys.length];
    const tier = tiersFor(module, vol.grade, vol.semester).find(t => t.rank === cfg.rank);
    list.push(...generateQuestions(module, tier ? tier.id : cfg.level, 1));
  }
  return list;
}

function paintSheet({ title, chapterLine, notice, questions }) {
  const head = cfg.name
    ? `<div class="ws-meta"><span>姓名：__________</span><span>日期：____月____日</span><span>用时：______ 分钟</span><span>得分：______</span></div>`
    : '';
  const chapter = chapterLine ? `<p class="ws-chapter">${escapeText(chapterLine)}</p>` : '';
  const note = notice ? `<p class="ws-note">${escapeText(notice)}</p>` : '';
  const cols = worksheetGridColumns(cfg.count);
  const body = questions.map((q, i) => {
    const stem = formatWorksheetStem(q);
    const wide = isWideWorksheetItem(q);
    return `
    <div class="ws-q${wide ? ' span' : ''}">
      <span class="ws-no">${i + 1}.</span>
      <span class="ws-expr${wide ? ' wrap' : ''}">${stem.html}${stem.trailingBlank ? '<span class="ws-blank"></span>' : ''}</span>
      ${q.figure ? `<span class="ws-figure">${safeSvg(q.figure)}</span>` : ''}
    </div>`;
  }).join('');
  const answers = cfg.answers
    ? `<div class="ws-answers"><h2>参考答案</h2><p>${questions.map((q, i) => `${i + 1}) ${escapeText(answerOf(q))}`).join('　')}</p></div>`
    : '';
  $('#print-sheet').innerHTML = `
    <div class="ws-paper">
      <h1 class="ws-title">${escapeText(title)}</h1>
      ${chapter}
      ${note}
      ${head}
      <div class="ws-grid cols-${cols}">${body}</div>
      ${answers}
      <p class="ws-foot">🐉 小火龙数学成长站 · 题目来自公开数据集时为 AI 生成、未经教师审核，不能代替教材</p>
    </div>`;
}

function paintOral() {
  const qs = buildOralQuestions();
  const modName = MODULES.find(m => m.key === cfg.module).label.replace(/^\S+\s/, '');
  const tier = currentTiers().find(t => t.rank === cfg.rank);
  paintSheet({
    title: `小火龙数学练习卷 · ${modName}（${tier ? `${tier.name} · ${tier.scope}` : cfg.level}）`,
    chapterLine: '',
    notice: '',
    questions: qs,
  });
}

async function paintKnowledge() {
  const profile = getProfile();
  if (!profile) {
    $('#print-sheet').innerHTML = '<div class="ws-paper"><p>先在首页选好年级和上下册，再按薄弱知识点或章节出卷。</p></div>';
    return;
  }
  const index = await ensureLoaded();
  let topics = [];
  let title = '小火龙数学练习卷';
  let chapterLine = '';
  if (cfg.mode === 'weak') {
    const rows = listPracticeRows(getRawSave(), index).filter(r => r.status === 'weak' || r.status === 'learning');
    const inVolume = rows.filter(r => r.topic.grade === profile.grade);
    const picked = (inVolume.length ? inVolume : rows).slice(0, 3).map(r => r.topic);
    topics = picked;
    title = '小火龙数学练习卷 · 薄弱知识点';
    chapterLine = topics.length
      ? '章节：' + [...new Set(topics.map(t => t.chapter))].join('；')
      : '还没有薄弱知识点。先去今日冒险做几题，再回来打印。';
  } else {
    const groups = index.chaptersOf(profile.grade, profile.semester);
    if (!cfg.chapter || !groups.some(g => g.chapter === cfg.chapter)) cfg.chapter = groups[0]?.chapter || '';
    const group = groups.find(g => g.chapter === cfg.chapter);
    topics = group ? group.topics : [];
    title = `小火龙数学练习卷 · ${cfg.chapter || '当前册'}`;
    chapterLine = cfg.chapter ? `章节：${cfg.chapter}` : '';
    fillChapterSelect(groups);
  }
  if (!topics.length) {
    $('#print-sheet').innerHTML = `<div class="ws-paper"><h1 class="ws-title">${escapeText(title)}</h1><p>${escapeText(chapterLine || '这一册还没有可打印的题。')}</p></div>`;
    return;
  }
  const built = assemblePrintQuestions(topics, index, getRawSave(), cfg.count);
  if (!chapterLine) chapterLine = '章节：' + [...new Set(topics.map(t => t.chapter))].join('；');
  paintSheet({
    title,
    chapterLine,
    notice: shortfallNotice(built.uniqueCount, cfg.count),
    questions: built.questions,
  });
}

function fillChapterSelect(groups) {
  const select = $('#ws-chapter');
  if (!select) return;
  const current = cfg.chapter;
  select.innerHTML = groups.map(g => `<option value="${escapeText(g.chapter)}">${escapeText(g.chapter)}</option>`).join('');
  select.value = groups.some(g => g.chapter === current) ? current : (groups[0]?.chapter || '');
  cfg.chapter = select.value;
}

function refreshModeChrome() {
  $('#ws-oral')?.classList.toggle('hidden', cfg.mode !== 'oral');
  $('#ws-chapter-block')?.classList.toggle('hidden', cfg.mode !== 'chapter');
}

async function generate() {
  refreshModeChrome();
  if (cfg.mode === 'oral') {
    paintOral();
    return;
  }
  try {
    await paintKnowledge();
  } catch {
    $('#print-sheet').innerHTML = '<div class="ws-paper"><p>知识包没有加载成功，自由口算卷还可以用。</p></div>';
  }
}

function refreshWorksheetChrome() {
  const tiers = syncLevelFromRank();
  const levelItems = tiers.map(t => ({ key: t.rank, label: `${t.name} · ${t.scope}` }));
  renderTabs('#ws-modes', MODES, k => k === cfg.mode, (k) => { cfg.mode = k; refreshWorksheetChrome(); generate(); });
  renderTabs('#ws-modules', MODULES, k => k === cfg.module, (k) => { cfg.module = k; refreshWorksheetChrome(); generate(); });
  renderTabs('#ws-levels', levelItems, k => k === cfg.rank, (k) => { cfg.rank = k; syncLevelFromRank(); generate(); });
  renderTabs('#ws-counts', COUNTS, k => k === cfg.count, (k) => { cfg.count = k; generate(); });
  renderTabs('#ws-flags', FLAGS, k => !!cfg[k], (k) => { cfg[k] = !cfg[k]; generate(); refreshWorksheetChrome(); });
}

/** 初始化打印练习卷。每次打开都按当前年级和上下册重画难度。 */
export function initWorksheet() {
  refreshWorksheetChrome();
  generate();
  if (inited) return;
  inited = true;
  $('#ws-chapter')?.addEventListener('change', (e) => {
    cfg.chapter = e.target.value;
    generate();
  });
  $('#ws-generate').addEventListener('click', () => { sfx.pickup(); generate(); });
  $('#ws-print').addEventListener('click', () => { sfx.pickup(); window.print(); });
}
