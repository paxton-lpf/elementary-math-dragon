// 家长报告：学习统计 + 错题本 + 薄弱知识点

import { questionFromWrong } from './adapter.js';
import { ensureLoaded, hardPrereqsOf } from './knowledge.js';
import { deriveStatus, dueTopicIds, listPracticeRows } from './mastery.js';
import { getReport } from './storage.js';
import { levelLabel as oralLevelLabel } from './levels.js';

const MODULE_NAMES = {
  add: '加法', sub: '减法', mult: '乘法', div: '除法', eq: '方程',
  py: '拼音', en: '英语', split: '拆数', puzzle: '华容道', topic: '今日冒险',
};
const LEVEL_NAMES = {
  py: {
    10: '单韵母 · 听音认形', 11: '声母 · 听音认形', 12: '复韵母 · 听音认形', 13: '鼻韵母 · 听音认形', 14: '整体认读 · 听音认形',
    40: '单韵母 · 看形选音', 41: '声母 · 看形选音', 42: '复韵母 · 看形选音', 43: '鼻韵母 · 看形选音', 44: '整体认读 · 看形选音',
    15: '声调挑战', 20: '拼读拼字', 21: '拼拼乐',
  },
  en: { 30: '字母', 31: '猜单词', 32: '猜中文', 33: '词族拼词' },
  split: { 50: '凑十', 51: '破十' },
  puzzle: { 60: '3×3', 61: '4×4' },
};
const STATUS_LABEL = { weak: '要再练', learning: '正在练', mastered: '已经会了', unknown: '还没练' };

let topicUiReady = false;
let lastTopicWrongs = [];
let lastDue = [];
let lastIndex = null;

function levelLabel(module, level) {
  if (module === 'topic') return `${level} 年级`;
  if (LEVEL_NAMES[module] && LEVEL_NAMES[module][level]) return LEVEL_NAMES[module][level];
  if (['add', 'sub', 'mult', 'div', 'eq'].includes(module)) return oralLevelLabel(module, level);
  return `${level} 以内`;
}

function bindTopicUi() {
  if (topicUiReady) return;
  const filter = document.getElementById('topic-wrong-filter');
  const redo = document.getElementById('btn-redo-topic');
  const review = document.getElementById('btn-review-due');
  if (!filter || !redo || !review) return;
  topicUiReady = true;
  filter.addEventListener('change', () => paintTopicWrongs(filter.value));
  redo.addEventListener('click', () => {
    const questions = redoQuestions(filter.value);
    if (!questions.length) return;
    window.dispatchEvent(new CustomEvent('topic:redo', { detail: questions }));
  });
  review.addEventListener('click', () => {
    if (!lastDue.length) return;
    window.dispatchEvent(new CustomEvent('topic:review', { detail: lastDue.slice() }));
  });
}

function redoQuestions(topicId) {
  const rows = topicId ? lastTopicWrongs.filter(w => w.topicId === topicId) : lastTopicWrongs;
  const seen = new Set();
  const questions = [];
  for (const wrong of rows) {
    const key = wrong.questionId || wrong.prompt;
    if (seen.has(key)) continue;
    seen.add(key);
    questions.push(questionFromWrong(wrong, lastIndex));
  }
  return questions;
}

function paintTopicWrongs(topicId) {
  const listEl = document.getElementById('report-topic-wrongs');
  if (!listEl) return;
  const rows = (topicId ? lastTopicWrongs.filter(w => w.topicId === topicId) : lastTopicWrongs).slice(0, 30);
  if (!rows.length) {
    listEl.innerHTML = '<p class="report-empty">知识点错题本是空的。去今日冒险练一练，错题会按知识点记在这里。</p>';
    return;
  }
  let html = '';
  let last = '';
  for (const w of rows) {
    const name = lastIndex?.byId.get(w.topicId)?.name || w.topicId;
    if (name !== last) {
      html += `<p class="topic-wrong-head">${escapeText(name)}</p>`;
      last = name;
    }
    const prompt = w.prompt || (w.a != null ? `${w.a} ${w.op || ''} ${w.b}` : '题目');
    html += `
      <div class="wrong-item">
        <span class="wrong-expr">${escapeText(prompt)}</span>
        <span class="wrong-mine">正确：${escapeText(w.answerDisplay ?? w.answer)} · 孩子答了 ${escapeText(w.wrongLabel ?? w.wrong)}</span>
        <span class="wrong-date">${escapeText(w.date || '')}</span>
      </div>`;
  }
  listEl.innerHTML = html;
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** 渲染家长报告页，返回错题列表（供"重做错题"使用） */
export function renderReport() {
  const report = getReport();
  const { totalStars, streakDays, dailyDone, stats, wrongs } = report;

  const summary = document.getElementById('report-summary');
  summary.innerHTML = `
    <div class="stat-chip">⭐ 累计星星 <strong>${totalStars}</strong></div>
    <div class="stat-chip">🔥 连续打卡 <strong>${streakDays}</strong> 天</div>
    <div class="stat-chip">${dailyDone ? '✅ 今日已完成' : '⏳ 今日还未完成'}</div>
  `;

  const profileEl = document.getElementById('report-profile');
  if (profileEl) {
    const p = report.profile;
    profileEl.textContent = p && p.grade
      ? `${p.displayName ? p.displayName + ' · ' : ''}${p.grade}年级${p.semester}册（章节按人教版图谱字段）`
      : '还没有选年级和上下册。';
  }

  const statsEl = document.getElementById('report-stats');
  const keys = Object.keys(stats);
  if (keys.length === 0) {
    statsEl.innerHTML = '<p class="report-empty">还没有学习记录，快去答题吧！</p>';
  } else {
    statsEl.innerHTML = keys.map(key => {
      const s = stats[key];
      const [module, level] = key.split('_');
      const rate = s.attempts ? Math.round((s.correct / s.attempts) * 100) : 0;
      const color = rate >= 80 ? '#66bb6a' : rate >= 60 ? '#ffb74d' : '#ef5350';
      return `
        <div class="stat-row">
          <span class="stat-name">${MODULE_NAMES[module] || module} · ${levelLabel(module, level)}</span>
          <div class="stat-bar"><div class="stat-bar-fill" style="width:${rate}%;background:${color}"></div></div>
          <span class="stat-rate" style="color:${color}">${rate}%</span>
          <span class="stat-detail">（${s.correct}/${s.attempts} 题 · ${s.sessions} 轮）</span>
        </div>`;
    }).join('');
  }

  const listEl = document.getElementById('report-wrong-list');
  const recent = wrongs.slice(0, 20);
  if (recent.length === 0) {
    listEl.innerHTML = '<p class="report-empty">错题本是空的，太厉害啦！🎉</p>';
  } else {
    listEl.innerHTML = recent.map(w => w.text
      ? `
      <div class="wrong-item">
        <span class="wrong-expr">${escapeText(w.text)}</span>
        <span class="wrong-mine">正确：${escapeText(w.right)} · 孩子答了 ${escapeText(w.wrong)}</span>
        <span class="wrong-date">${escapeText(w.date)}</span>
      </div>`
      : `
      <div class="wrong-item">
        <span class="wrong-expr">${escapeText(w.prompt ? String(w.prompt).replace(/\s*=\s*[？?]\s*$/, '') : `${w.a} ${w.op} ${w.b}`)} = ${escapeText(w.answerDisplay ?? w.answer)}</span>
        <span class="wrong-mine">孩子答了 ${escapeText(w.wrong)}</span>
        <span class="wrong-date">${escapeText(w.date)}</span>
      </div>`).join('');
  }

  renderTopicReport(report);
  return recent;
}

async function renderTopicReport(report) {
  const weakEl = document.getElementById('report-weak');
  const filter = document.getElementById('topic-wrong-filter');
  if (!weakEl || !filter) return;
  bindTopicUi();
  try {
    const index = await ensureLoaded();
    lastIndex = index;
    const rows = listPracticeRows(report, index);
    const focus = rows.filter(r => r.status === 'weak' || r.status === 'learning').slice(0, 5);
    const shown = focus.length ? focus : rows.slice(0, 3);
    if (!shown.length) {
      weakEl.innerHTML = '<p class="report-empty">还没有知识点练习。完成一次今日冒险后，这里会写出具体知识点，而不只是「乘法正确率」。</p>';
    } else {
      weakEl.innerHTML = shown.map(row => {
        const unmet = hardPrereqsOf(index, row.topic.id)
          .map(id => index.byId.get(id))
          .find(t => t && deriveStatus(report.mastery[t.id]) !== 'mastered');
        const rate = Math.round(row.rate * 100);
        const advice = unmet ? `建议先补：${unmet.name}` : (row.topic.mastery_criteria || '');
        return `
          <div class="weak-row">
            <div class="weak-name">${escapeText(row.topic.name)} <em>${STATUS_LABEL[row.status]}</em></div>
            <div class="weak-chapter">${escapeText(row.topic.chapter)} · ${row.rec.correct}/${row.attempts} 题对 · ${rate}%</div>
            <div class="weak-advice">${escapeText(advice)}</div>
          </div>`;
      }).join('');
    }
    lastTopicWrongs = report.topicWrongs || [];
    const ids = [...new Set(lastTopicWrongs.map(w => w.topicId))];
    const current = filter.value;
    filter.innerHTML = `<option value="">全部知识点</option>` + ids.map(id => {
      const name = index.byId.get(id)?.name || id;
      return `<option value="${id}">${escapeText(name)}</option>`;
    }).join('');
    if (ids.includes(current)) filter.value = current;
    paintTopicWrongs(filter.value);
    const today = new Date().toLocaleDateString('sv-SE');
    lastDue = dueTopicIds(report, index, today);
    const review = document.getElementById('btn-review-due');
    if (review) {
      review.classList.toggle('hidden', lastDue.length === 0);
      review.textContent = lastDue.length ? `🔁 复习到期待复测的（${lastDue.length} 个）` : '🔁 复习到期待复测的';
    }
  } catch {
    weakEl.innerHTML = '<p class="report-empty">知识包暂时没加载，薄弱知识点先空着。星星和原来的错题本不受影响。</p>';
  }
}
