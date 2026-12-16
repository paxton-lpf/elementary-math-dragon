// 本地存储：错题本 / 学习统计 / 星星 / 连续打卡 / 年级册次 / 知识点掌握
// 仍然只有 localStorage，没有后端。旧存档缺字段时补上，不删原来的星星和错题。

import { applyTopicAnswer, ensureSaveShape } from './mastery.js';

const KEY = 'mathdragon_v1';

function load() {
  try { return ensureSaveShape(JSON.parse(localStorage.getItem(KEY)) || {}); } catch { return ensureSaveShape({}); }
}
function save(data) {
  localStorage.setItem(KEY, JSON.stringify(ensureSaveShape(data)));
}
const todayStr = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD
const yesterdayStr = () => {
  const d = new Date(); d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('sv-SE');
};

/**
 * 记录一次答题结果
 * @param {{module:string, level:number, correct:number, total:number, stars:number, wrongs:{a:number,b:number,op:string,answer:number,wrong:number}[]}} result
 * @returns {{bonus:boolean, streak:number}} bonus: 今日首次完成（星星翻倍）
 */
export function recordQuizResult(result) {
  const data = load();
  const today = todayStr();

  // 学习统计：按 模块+难度 累计
  data.stats = data.stats || {};
  const key = `${result.module}_${result.level}`;
  const s = data.stats[key] = data.stats[key] || { attempts: 0, correct: 0, sessions: 0 };
  s.attempts += result.total;
  s.correct += result.correct;
  s.sessions += 1;

  // 错题本（最多保留 50 条，新的在前）。知识点错题另记在 topicWrongs。
  data.wrongs = data.wrongs || [];
  (result.wrongs || []).forEach(w => data.wrongs.unshift({ ...w, date: today }));
  data.wrongs = data.wrongs.slice(0, 50);

  // 星星 + 连续打卡：答对 10 题累计 1 ⭐，今日首次完成星星翻倍
  const bonus = data.lastDone !== today;
  const starsEarned = Math.floor(result.correct / 10) * (bonus ? 2 : 1);
  data.totalStars = (data.totalStars || 0) + starsEarned;
  if (data.lastDone === today) {
    // 已打卡，天数不变
  } else if (data.lastDone === yesterdayStr()) {
    data.streakDays = (data.streakDays || 0) + 1;
  } else {
    data.streakDays = 1;
  }
  data.lastDone = today;

  save(data);
  return { bonus, streakDays: data.streakDays, starsEarned };
}

/** 知识点关卡的一题。自由练习不要走这里。 */
export function recordTopicAnswer(entry) {
  const data = load();
  const rec = applyTopicAnswer(data, { ...entry, date: entry.date || todayStr() });
  save(data);
  return rec;
}

export function getProfile() {
  const p = load().profile;
  if (!p || ![1, 2, 3].includes(Number(p.grade))) return null;
  if (p.semester !== '上' && p.semester !== '下') return null;
  return { ...p, grade: Number(p.grade) };
}

/** 换年级或换册时清掉探路队列，避免还推着上一册的关卡。掌握记录保留。 */
export function setProfile(profile) {
  const data = load();
  const prev = data.profile;
  const next = {
    grade: Number(profile.grade),
    semester: profile.semester === '下' ? '下' : '上',
    displayName: String(profile.displayName || '').trim().slice(0, 12),
    createdAt: prev?.createdAt || todayStr(),
    updatedAt: todayStr(),
  };
  if (!prev || Number(prev.grade) !== next.grade || prev.semester !== next.semester) {
    data.pathQueue = [];
    data.probeDepth = {};
    delete data.probeOrigin;
  }
  data.profile = next;
  save(data);
  return next;
}

/** 首页顶部数据：星星 / 连续天数 / 今日是否已打卡 */
export function getHomeStats() {
  const data = load();
  return {
    totalStars: data.totalStars || 0,
    streakDays: data.streakDays || 0,
    dailyDone: data.lastDone === todayStr(),
    profile: data.profile && data.profile.grade ? data.profile : null,
  };
}

/** 家长报告数据 */
export function getReport() {
  const data = load();
  return {
    totalStars: data.totalStars || 0,
    streakDays: data.streakDays || 0,
    dailyDone: data.lastDone === todayStr(),
    stats: data.stats || {},
    wrongs: data.wrongs || [],
    profile: data.profile || null,
    mastery: data.mastery || {},
    topicWrongs: data.topicWrongs || [],
    pathQueue: data.pathQueue || [],
  };
}

/** 清除已重做掌握的错题 */
export function removeWrongs(keys) {
  const data = load();
  const set = new Set(keys);
  data.wrongs = (data.wrongs || []).filter(w => !set.has(`${w.a}${w.op}${w.b}`));
  save(data);
}

/** 跨设备同步：读取/写回整份存档（同步码方案，无后端） */
export function getRawSave() {
  return load();
}
export function saveRaw(data) {
  save(data);
}
