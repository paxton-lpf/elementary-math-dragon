// 知识点掌握：可解释规则，不实现私有诊断算法。
// 1. 累计作答 ≥ 4 且正确率 ≥ 80% → mastered
// 2. 最近几次里至少 2 次错 → weak
// 3. 有作答但还没到上面两条 → learning
// 4. 从未作答 → unknown
// mastery_criteria 只给人看，不解析成代码。

export function ensureSaveShape(data) {
  const d = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  if (!d.stats || typeof d.stats !== 'object') d.stats = {};
  if (!Array.isArray(d.wrongs)) d.wrongs = [];
  if (!d.mastery || typeof d.mastery !== 'object' || Array.isArray(d.mastery)) d.mastery = {};
  if (!Array.isArray(d.topicWrongs)) d.topicWrongs = [];
  if (!Array.isArray(d.pathQueue)) d.pathQueue = [];
  if (!d.probeDepth || typeof d.probeDepth !== 'object') d.probeDepth = {};
  if (!d.schemaVersion || d.schemaVersion < 2) d.schemaVersion = 2;
  return d;
}

export function deriveStatus(rec) {
  if (!rec) return 'unknown';
  const correct = rec.correct || 0;
  const wrong = rec.wrong || 0;
  const attempts = correct + wrong;
  if (attempts <= 0) return 'unknown';
  if (attempts >= 4 && correct / attempts >= 0.8) return 'mastered';
  const recent = Array.isArray(rec.recent) ? rec.recent : [];
  const recentWrong = recent.filter(x => x === 0).length;
  if (recent.length >= 2 && recentWrong >= 2) return 'weak';
  return 'learning';
}

export function addDays(iso, n) {
  const dt = new Date(`${iso}T12:00:00`);
  dt.setDate(dt.getDate() + n);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function slimOptions(options) {
  return (options || []).map(o => {
    if (o && typeof o === 'object') return { value: String(o.value), text: o.text || '', label: o.label || o.text || String(o.value) };
    return o;
  });
}

export function applyTopicAnswer(data, entry) {
  ensureSaveShape(data);
  const today = entry.date;
  const prev = data.mastery[entry.topicId] || {};
  const rec = {
    correct: prev.correct || 0,
    wrong: prev.wrong || 0,
    streakCorrect: prev.streakCorrect || 0,
    recent: Array.isArray(prev.recent) ? prev.recent.slice() : [],
    seen: Array.isArray(prev.seen) ? prev.seen.slice() : [],
    lastAt: prev.lastAt || '',
    nextReviewAt: prev.nextReviewAt || '',
    status: prev.status || 'unknown',
  };
  if (entry.correct) {
    rec.correct += 1;
    rec.streakCorrect += 1;
    rec.recent.push(1);
  } else {
    rec.wrong += 1;
    rec.streakCorrect = 0;
    rec.recent.push(0);
    data.topicWrongs.unshift({
      topicId: entry.topicId,
      questionId: entry.questionId || '',
      prompt: entry.prompt || '',
      answer: entry.answer,
      answerDisplay: entry.answerDisplay != null ? entry.answerDisplay : entry.answer,
      wrong: entry.wrong,
      wrongLabel: entry.wrongLabel != null ? entry.wrongLabel : entry.wrong,
      date: today,
      options: slimOptions(entry.options),
      explanation: entry.explanation || '',
      source: entry.source || '',
      a: entry.a,
      b: entry.b,
      op: entry.op,
      form: entry.form,
    });
    data.topicWrongs = data.topicWrongs.slice(0, 80);
  }
  rec.recent = rec.recent.slice(-3);
  if (entry.questionId && !rec.seen.includes(entry.questionId)) rec.seen.push(entry.questionId);
  rec.seen = rec.seen.slice(-40);
  rec.lastAt = today;
  rec.status = deriveStatus(rec);
  const days = entry.correct ? (rec.status === 'mastered' ? 7 : 2) : 1;
  rec.nextReviewAt = addDays(today, days);
  data.mastery[entry.topicId] = rec;
  return rec;
}

/** 连续错 2 题立刻成立；正确率低于 50% 只在本轮结束时看，避免第一题错就探路。 */
export function shouldProbe(answers, { roundComplete = false } = {}) {
  if (!answers || !answers.length) return false;
  let streak = 0;
  for (const a of answers) {
    if (a.correct) streak = 0;
    else if (++streak >= 2) return true;
  }
  if (!roundComplete) return false;
  const wrong = answers.filter(a => !a.correct).length;
  return wrong / answers.length > 0.5;
}

function probeRank(topic, current, status) {
  let score = 0;
  if (topic.grade === current.grade && topic.semester === current.semester) score -= 4;
  else if (topic.grade === current.grade) score -= 2;
  if (status === 'weak') score -= 1;
  return score;
}

/**
 * 沿 hard 先修找下一关。深度不超过 3，并且不跳到比出发年级远超过 1 年的点。
 * 同一年级同一册优先。
 */
export function planProbe(data, topicId, index) {
  ensureSaveShape(data);
  const depth = data.probeDepth[topicId] || 0;
  if (depth >= 3) return null;
  const topic = index.byId.get(topicId);
  if (!topic) return null;
  const origin = index.byId.get(data.probeOrigin || topicId) || topic;
  const candidates = (index.hardPrereq.get(topicId) || [])
    .map(id => index.byId.get(id))
    .filter(Boolean)
    .filter(t => deriveStatus(data.mastery[t.id]) !== 'mastered');
  if (!candidates.length) return null;
  candidates.sort((a, b) => probeRank(a, topic, deriveStatus(data.mastery[a.id])) - probeRank(b, topic, deriveStatus(data.mastery[b.id])) || a._i - b._i);
  const chosen = candidates[0];
  if (Math.abs(chosen.grade - origin.grade) > 1) return null;
  return chosen.id;
}

export function queueProbe(data, topicId, answers, index, opts = {}) {
  ensureSaveShape(data);
  if (!shouldProbe(answers, opts)) return null;
  const next = planProbe(data, topicId, index);
  if (!next) return null;
  if (data.pathQueue[0] === next) return next;
  data.pathQueue = [next, topicId, ...data.pathQueue.filter(id => id !== next && id !== topicId)];
  data.probeDepth[next] = (data.probeDepth[topicId] || 0) + 1;
  if (!data.probeOrigin) data.probeOrigin = topicId;
  return next;
}

export function listPracticeRows(data, index) {
  const rows = [];
  for (const [id, rec] of Object.entries(data.mastery || {})) {
    const topic = index.byId.get(id);
    if (!topic) continue;
    const status = deriveStatus(rec);
    const attempts = (rec.correct || 0) + (rec.wrong || 0);
    if (!attempts) continue;
    rows.push({
      topic,
      rec,
      status,
      attempts,
      rate: rec.correct / attempts,
    });
  }
  const rank = { weak: 0, learning: 1, mastered: 2, unknown: 3 };
  rows.sort((a, b) => rank[a.status] - rank[b.status] || a.rate - b.rate || (b.rec.lastAt || '').localeCompare(a.rec.lastAt || ''));
  return rows;
}

export function dueTopicIds(data, index, today) {
  const ids = [];
  for (const [id, rec] of Object.entries(data.mastery || {})) {
    if (!index.byId.has(id)) continue;
    if (!rec.nextReviewAt || rec.nextReviewAt > today) continue;
    if (deriveStatus(rec) === 'mastered') continue;
    ids.push(id);
  }
  return ids;
}

/** 空队列时只从当前册挑；探路队列可以带上先修关，哪怕它在更早的一册。 */
export function pickTopics(profile, data, index, { limit = 2, today = '' } = {}) {
  if (!profile || !index) return [];
  const pool = index.byGradeSemester.get(`${profile.grade}|${profile.semester}`) || [];
  const inVolume = new Set(pool.map(t => t.id));
  const queued = (data.pathQueue || []).filter(id => index.byId.has(id) && deriveStatus((data.mastery || {})[id]) !== 'mastered');
  if (queued.length) return queued.slice(0, limit).map(id => index.byId.get(id));
  const due = new Set((today ? dueTopicIds(data, index, today) : []).filter(id => inVolume.has(id)));
  const buckets = { due: [], weak: [], unknown: [], learning: [], mastered: [] };
  for (const topic of pool) {
    const status = deriveStatus((data.mastery || {})[topic.id]);
    if (due.has(topic.id)) buckets.due.push(topic);
    else buckets[status].push(topic);
  }
  const picked = [];
  for (const key of ['due', 'weak', 'unknown', 'learning', 'mastered']) {
    for (const topic of buckets[key]) {
      if (picked.length >= limit) return picked;
      picked.push(topic);
    }
  }
  return picked;
}

export function mergeMastery(local = {}, remote = {}) {
  const ids = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
  const out = {};
  ids.forEach(id => {
    const a = local[id];
    const b = remote[id];
    if (!a) { out[id] = { ...b }; return; }
    if (!b) { out[id] = { ...a }; return; }
    const an = (a.correct || 0) + (a.wrong || 0);
    const bn = (b.correct || 0) + (b.wrong || 0);
    if (an !== bn) out[id] = { ...(an > bn ? a : b) };
    else out[id] = { ...((a.lastAt || '') >= (b.lastAt || '') ? a : b) };
  });
  return out;
}
