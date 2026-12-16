// 今日冒险：按年级册次和掌握情况选 1–2 个知识点，再交给答题页。

import { assembleTopicQuiz } from './bank.js';
import { ensureLoaded } from './knowledge.js';
import { pickTopics } from './mastery.js';
import { getProfile, getRawSave } from './storage.js';
import { startQuiz } from './quiz.js';

export async function startTopicByIds(ids, perTopic = 10) {
  const index = await ensureLoaded();
  const data = getRawSave();
  const profile = getProfile();
  const questions = [];
  for (const id of ids) {
    const topic = index.byId.get(id);
    if (!topic) continue;
    const seen = data.mastery?.[id]?.seen || [];
    questions.push(...assembleTopicQuiz(topic, index.questionsByTopic.get(id) || [], perTopic, seen));
  }
  if (!questions.length) return false;
  startQuiz({
    questions,
    module: 'topic',
    level: profile?.grade || 1,
    count: questions.length,
    mode: 'normal',
  });
  return true;
}

function todayStamp() {
  return new Date().toLocaleDateString('sv-SE');
}

let wired = false;
let show = null;
let openProfile = null;

export function initToday(opts) {
  if (wired) return;
  wired = true;
  show = opts.showScreen;
  openProfile = opts.openProfile;
  document.getElementById('btn-back-today').addEventListener('click', () => {
    opts.renderHome();
    show('home');
  });
  document.getElementById('btn-today-start').addEventListener('click', () => {
    const ids = (document.getElementById('today-topics').dataset.ids || '').split(',').filter(Boolean);
    const per = ids.length > 1 ? 5 : 10;
    startTopicByIds(ids, per);
  });
  document.getElementById('btn-today-profile').addEventListener('click', () => openProfile());
}

export async function openToday() {
  const profile = getProfile();
  if (!profile) {
    openProfile();
    return;
  }
  show('today');
  const blurb = document.getElementById('today-blurb');
  const box = document.getElementById('today-topics');
  const chapters = document.getElementById('today-chapters');
  const startBtn = document.getElementById('btn-today-start');
  blurb.textContent = '小火龙正在翻开这一册……';
  box.innerHTML = '';
  chapters.innerHTML = '';
  try {
    const index = await ensureLoaded();
    const data = getRawSave();
    const topics = pickTopics(profile, data, index, { today: todayStamp() });
    const who = profile.displayName ? `${profile.displayName} · ` : '';
    const queued = (data.pathQueue || [])[0];
    const probeNote = queued && topics[0] && topics[0].id === queued ? '先去探路，打通了再回来。' : '今天先去这两个地方看看。';
    blurb.textContent = `${who}${profile.grade}年级${profile.semester}册。${topics.length > 1 ? probeNote : '今天先闯这一关。'}`;
    box.dataset.ids = topics.map(t => t.id).join(',');
    box.innerHTML = topics.map(t => `
      <article class="today-card">
        <p class="today-chapter">${t.chapter}</p>
        <h3>${t.name}</h3>
      </article>`).join('') || '<p class="report-empty">这一册还没有可练的关卡。</p>';
    startBtn.disabled = topics.length === 0;
    const groups = index.chaptersOf(profile.grade, profile.semester);
    chapters.innerHTML = groups.map(g => `
      <section class="chapter-block">
        <h4>${g.chapter}</h4>
        <div class="chapter-topics">
          ${g.topics.map(t => `<button type="button" class="chapter-topic" data-topic="${t.id}">${t.name}</button>`).join('')}
        </div>
      </section>`).join('');
    chapters.querySelectorAll('[data-topic]').forEach(btn => {
      btn.addEventListener('click', () => startTopicByIds([btn.dataset.topic], 10));
    });
  } catch {
    blurb.textContent = '知识包没有加载成功。加法城堡这些自由练习还可以玩，稍后再试今日冒险。';
    startBtn.disabled = true;
  }
}
