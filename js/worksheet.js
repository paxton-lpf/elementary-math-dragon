// 打印练习卷：自由口算仍按模块出题；也可以按薄弱知识点或当前册章节出卷。

import { safeSvg } from './adapter.js';
import { assembleTopicQuiz } from './bank.js';
import { ensureLoaded } from './knowledge.js';
import { listPracticeRows } from './mastery.js';
import { generateQuestions } from './questions.js';
import { resolveVolume, tiersFor } from './levels.js';
import { getProfile, getRawSave } from './storage.js';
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

const cfg = { mode: 'oral', module: 'add', rank: 'easy', level: 10, count: 20, answers: true, name: true, chapter: '' };
let inited = false;

function currentTiers() {
  const vol = resolveVolume(getProfile());
  const module = cfg.module === 'mix' ? 'add' : cfg.module;
  return tiersFor(module, vol.grade, vol.semester);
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

/** 渲染一组可切换的标签 */
function renderTabs(sel, items, getActive, onPick) {
  const box = $(sel);
  if (!box) return;
  box.innerHTML = '';
  items.forEach((it) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'py-pool-tab' + (getActive(it.key) ? ' active' : '');
    btn.textContent = it.label;
    btn.addEventListener('click', () => {
      sfx.pickup();
      onPick(it.key);
      [...box.children].forEach(c => c.classList.toggle('active', c === btn));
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

function paintSheet({ title, chapterLine, questions }) {
  const head = cfg.name
    ? `<div class="ws-meta"><span>姓名：__________</span><span>日期：____月____日</span><span>用时：______ 分钟</span><span>得分：______</span></div>`
    : '';
  const chapter = chapterLine ? `<p class="ws-chapter">${escapeText(chapterLine)}</p>` : '';
  const wrapped = questions.some(q => q.prompt);
  const body = questions.map((q, i) => `
    <div class="ws-q">
      <span class="ws-no">${i + 1}.</span>
      <span class="ws-expr${q.prompt ? ' wrap' : ''}">${escapeText(textOf(q))}</span>
      ${q.figure ? `<span class="ws-figure">${safeSvg(q.figure)}</span>` : ''}
      <span class="ws-blank"></span>
    </div>`).join('');
  const answers = cfg.answers
    ? `<div class="ws-answers"><h2>参考答案</h2><p>${questions.map((q, i) => `${i + 1}) ${escapeText(answerOf(q))}`).join('　')}</p></div>`
    : '';
  $('#print-sheet').innerHTML = `
    <div class="ws-paper">
      <h1 class="ws-title">${escapeText(title)}</h1>
      ${chapter}
      ${head}
      <div class="ws-grid${wrapped ? ' wrap' : ''}">${body}</div>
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
    questions: qs,
  });
}

async function topicQuestions(topics) {
  const index = await ensureLoaded();
  const data = getRawSave();
  const per = Math.max(1, Math.ceil(cfg.count / Math.max(topics.length, 1)));
  const questions = [];
  for (const topic of topics) {
    if (questions.length >= cfg.count) break;
    const seen = data.mastery?.[topic.id]?.seen || [];
    const batch = assembleTopicQuiz(topic, index.questionsByTopic.get(topic.id) || [], per, seen);
    questions.push(...batch);
  }
  return { index, questions: questions.slice(0, cfg.count) };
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
  const built = await topicQuestions(topics);
  if (!chapterLine) chapterLine = '章节：' + [...new Set(topics.map(t => t.chapter))].join('；');
  paintSheet({ title, chapterLine, questions: built.questions });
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
