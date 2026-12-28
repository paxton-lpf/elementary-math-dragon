// 知识包、先修探路、生成题和同步合并。不进浏览器，也不加载答题页。
// 用法：node tools/test-knowledge.mjs
import { readFileSync, statSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { answersEqual, isSupported, showsAnswerBox, toQuizQuestion } from '../js/adapter.js';
import { assembleTopicQuiz } from '../js/bank.js';
import { buildIndex, hardPrereqsOf, topicsFor } from '../js/knowledge.js';
import {
  deriveStatus, ensureSaveShape, mergeMastery, pickTopics, planProbe, queueProbe,
} from '../js/mastery.js';
import { decodeSave, encodeSave, mergeSave } from '../js/sync.js';
import { generateForTopic } from '../js/topic-gen.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'data', 'knowledge');
const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
const pack = {
  meta: read('meta.json'),
  topics: read('topics.json'),
  edges: read('edges.json'),
  questions: read('questions.json'),
};
const index = buildIndex(pack);
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`);

check('topics 154', pack.topics.length === 154, String(pack.topics.length));
check('edges 243', pack.edges.length === 243, String(pack.edges.length));
check('questions 616', pack.questions.length === 616, String(pack.questions.length));
check('meta counts', pack.meta.counts.topics === 154 && pack.meta.counts.edges === 243 && pack.meta.counts.questions === 616);
check('pinned v2026.12.11', pack.meta.sourceCommit === '6361d637dbcfd1bfb0aa5e70828639911f6b50a1' && pack.meta.sourceVersion === 'v2026.12.11');
check('questions.json under 1MB', statSync(join(dir, 'questions.json')).size < 1024 * 1024, String(statSync(join(dir, 'questions.json')).size));

const grades = new Set(pack.topics.map(t => t.grade));
check('only grades 1-3', [...grades].every(g => g === 1 || g === 2 || g === 3), [...grades].join(','));
const sem = (g, s) => pack.topics.filter(t => t.grade === g && t.semester === s).length;
check('semester counts', sem(1, '上') === 29 && sem(1, '下') === 27 && sem(2, '上') === 24 && sem(2, '下') === 23 && sem(3, '上') === 31 && sem(3, '下') === 20,
  `1上${sem(1, '上')} 1下${sem(1, '下')} 2上${sem(2, '上')} 2下${sem(2, '下')} 3上${sem(3, '上')} 3下${sem(3, '下')}`);
check('chapters 54', new Set(pack.topics.map(t => t.chapter)).size === 54, String(new Set(pack.topics.map(t => t.chapter)).size));
const hard = pack.edges.filter(e => e.strength === 'hard').length;
const soft = pack.edges.filter(e => e.strength === 'soft').length;
check('hard 205 / soft 38', hard === 205 && soft === 38, `hard=${hard} soft=${soft}`);

const ids = new Set(pack.topics.map(t => t.id));
check('unique topic ids', ids.size === pack.topics.length);
let dangling = 0;
let leaked = 0;
let unsupported = 0;
let missingQ = 0;
let badOption = 0;
for (const e of pack.edges) {
  if (!ids.has(e.topicId) || !ids.has(e.prerequisiteId)) dangling += 1;
  if (e.strength !== 'hard' && e.strength !== 'soft') dangling += 1;
}
for (const q of pack.questions) {
  if ('verify' in q) leaked += 1;
  if (!isSupported(q)) unsupported += 1;
}
for (const topic of pack.topics) {
  const bank = index.questionsByTopic.get(topic.id) || [];
  if (!bank.length) missingQ += 1;
  const quiz = assembleTopicQuiz(topic, bank, 4, []);
  if (!quiz.length) missingQ += 1;
  for (const item of quiz) {
    const values = (item.options || []).map(o => String(o.value));
    if (!values.includes(String(item.answer))) badOption += 1;
  }
}
check('no dangling edges', dangling === 0, String(dangling));
check('verify stripped', leaked === 0, String(leaked));
check('every question playable', unsupported === 0, String(unsupported));
check('every topic has a question', missingQ === 0, String(missingQ));
check('every option set contains the answer', badOption === 0, String(badOption));

check('p039 hard prereq is p038', hardPrereqsOf(index, 'cnm_p039').includes('cnm_p038'), hardPrereqsOf(index, 'cnm_p039').join(','));
check('p042 hard prereq includes p039', hardPrereqsOf(index, 'cnm_p042').includes('cnm_p039'));
check('p050 hard prereq includes p046', hardPrereqsOf(index, 'cnm_p050').includes('cnm_p046'));

const fresh = ensureSaveShape({});
const next = queueProbe(fresh, 'cnm_p039', [
  { topicId: 'cnm_p039', correct: false },
  { topicId: 'cnm_p039', correct: false },
], index);
check('two wrongs on p039 queue p038', next === 'cnm_p038' && fresh.pathQueue[0] === 'cnm_p038' && fresh.pathQueue[1] === 'cnm_p039',
  `${next} ${fresh.pathQueue.join('>')}`);
check('one wrong does not probe', queueProbe(ensureSaveShape({}), 'cnm_p039', [{ correct: false }], index) === null);

const mastered = ensureSaveShape({
  mastery: { cnm_p038: { correct: 4, wrong: 0, recent: [1, 1, 1, 1] } },
});
check('mastered prereq is not queued', planProbe(mastered, 'cnm_p039', index) === null);
check('status mastered before weak', deriveStatus({ correct: 8, wrong: 2, recent: [0, 0] }) === 'mastered');
check('two recent wrongs are weak', deriveStatus({ correct: 0, wrong: 2, recent: [0, 0] }) === 'weak');
check('empty is unknown', deriveStatus(null) === 'unknown');

const volume = topicsFor(index, 2, '上');
const picked = pickTopics({ grade: 2, semester: '上' }, ensureSaveShape({}), index);
check('grade 2 volume has 24 topics', volume.length === 24, String(volume.length));
check('today pick stays in 二年级上册', picked.length > 0 && picked.every(t => t.grade === 2 && t.semester === '上' && t.chapter.includes('二年级上册')));
check('乘法的初步认识 is in that volume', volume.some(t => t.name === '乘法的初步认识'));

let genOk = true;
let genWhy = '';
for (let i = 0; i < 30; i++) {
  const mult = generateForTopic('cnm_p039', 1)[0];
  if (!(mult.a >= 2 && mult.a <= 6 && mult.b >= 2 && mult.b <= 6 && mult.answer === mult.a * mult.b)) {
    genOk = false; genWhy = `p039 ${mult.a}×${mult.b}`;
  }
  const add = generateForTopic('cnm_p006', 1)[0];
  if (!(add.answer === add.a + add.b && add.answer <= 5)) {
    genOk = false; genWhy = `p006 ${add.a}+${add.b}`;
  }
  const rem = generateForTopic('cnm_p050', 1)[0];
  const pm = String(rem.prompt).match(/(\d+)\s*÷\s*(\d+)/);
  const am = String(rem.answer).match(/(\d+)\s*余\s*(\d+)/);
  if (!pm || !am || Number(pm[1]) !== Number(pm[2]) * Number(am[1]) + Number(am[2]) || Number(am[2]) >= Number(pm[2])) {
    genOk = false; genWhy = `p050 ${rem.prompt} ${rem.answer}`;
  }
  const hun = generateForTopic('cnm_p064', 1)[0];
  if (!(hun.a % 10 === 0 && hun.b % 10 === 0 && hun.a >= 100 && hun.answer === hun.a + hun.b && hun.answer <= 1000)) {
    genOk = false; genWhy = `p064 ${hun.a}+${hun.b}=${hun.answer}`;
  }
  const frac = generateForTopic('cnm_p080', 1)[0];
  const fm = String(frac.prompt).match(/(\d+)\/(\d+)\s*[+−]\s*(\d+)\/(\d+)/);
  if (!fm || fm[2] !== fm[4]) {
    genOk = false; genWhy = `p080 ${frac.prompt}`;
  }
}
check('generators p006/p039/p050/p064/p080', genOk, genWhy);

const choice = pack.questions.find(q => q.type === 'choice');
const choiceQuiz = toQuizQuestion(choice, { topicName: '选择' });
check('choice options include the key', choiceQuiz.options.some(o => o.value === choice.answer));
const numeric = pack.questions.find(q => q.type === 'numeric' && /^-?\d+$/.test(String(q.answer)));
const numericQuiz = toQuizQuestion(numeric, { topicName: '口算' });
check('numeric options include the answer', numericQuiz.options.some(o => o.value === String(numeric.answer)));
check('answersEqual accepts alternate text', answersEqual('八分之一', { answer: '1/8', accept: ['八分之一'] }));
check('equation layout keeps the answer box', showsAnswerBox({ a: 3, b: 4, op: '×', layout: 'equation' }));
check('equation kingdom keeps the answer box', showsAnswerBox({ op: 'eq', form: 'x+a', a: 3, b: 8 }));
check('chain equation prompt keeps the answer box', showsAnswerBox({ layout: 'prompt', prompt: '3 + 4 + 5 = ？', op: '+' }));
check('mix equation prompt keeps the answer box', showsAnswerBox({ layout: 'prompt', prompt: '(2 + 3) × 4 = ？', op: '×' }));
check('remainder equation prompt keeps the answer box', showsAnswerBox({ layout: 'prompt', prompt: '44 ÷ 7 = ？先写商，再写余数。', op: '÷' }));
check('blank equation sentence keeps the answer box', showsAnswerBox({ layout: 'prompt', prompt: '□＋250＝600，□是多少？' }));
const sortQ = toQuizQuestion(pack.questions.find(q => q.id === 'cnm_p037_q1'), { topicName: '分类与整理' });
check('分类与整理 sentence hides the answer box', !showsAnswerBox(sortQ), sortQ.prompt);
check('word problem hides the answer box', !showsAnswerBox({ layout: 'prompt', prompt: '每盘 3 个苹果，有 4 盘。一共有多少个？' }));
check('concept sentence hides the answer box', !showsAnswerBox({ layout: 'prompt', prompt: '5 比 3 大几？' }));
check('spoken arithmetic hides the answer box', !showsAnswerBox({ layout: 'prompt', prompt: '60÷3 等于多少？' }));
let boxScanOk = true, boxScanWhy = '';
for (const raw of pack.questions) {
  const quizQ = toQuizQuestion(raw, { topicName: '' });
  const show = showsAnswerBox(quizQ);
  const sentence = /[。]/.test(quizQ.prompt || '') && !/先写商/.test(quizQ.prompt || '');
  if (sentence && show) { boxScanOk = false; boxScanWhy = raw.id + ' ' + quizQ.prompt; break; }
}
check('bank sentences do not keep a leftover answer box', boxScanOk, boxScanWhy);

const local = {
  totalStars: 1, streakDays: 1, lastDone: '2026-12-16',
  stats: { add_10: { attempts: 2, correct: 2, sessions: 1 } },
  wrongs: [{ a: 1, b: 1, op: '+', answer: 2, wrong: 3 }],
  topicWrongs: [{ topicId: 'cnm_p039' }],
  mastery: { cnm_p039: { correct: 1, wrong: 2, lastAt: '2026-12-16' } },
  profile: { grade: 2, semester: '上' },
  schemaVersion: 2,
};
const oldRemote = {
  totalStars: 8, streakDays: 3, lastDone: '2026-12-01',
  stats: { add_10: { attempts: 10, correct: 8, sessions: 2 } },
  futureField: { ignore: true },
};
let merged;
let threw = false;
try { merged = mergeSave(oldRemote, local); } catch { threw = true; }
check('old sync payload does not throw', !threw);
check('old sync keeps local mastery and wrongs', !threw && merged.mastery.cnm_p039.correct === 1 && merged.topicWrongs.length === 1 && merged.wrongs.length === 1 && merged.profile.grade === 2);
check('old sync takes the larger star count', !threw && merged.totalStars === 8 && merged.streakDays === 3);

const richer = mergeSave({
  totalStars: 0, streakDays: 0, stats: {},
  mastery: { cnm_p039: { correct: 9, wrong: 1, lastAt: '2026-12-10' } },
  profile: { grade: 1, semester: '下' },
}, local);
check('more attempts win mastery', richer.mastery.cnm_p039.correct === 9);
check('local profile wins a conflict', richer.profile.grade === 2 && richer.profile.semester === '上');
check('empty local takes remote profile', mergeSave({
  totalStars: 2, streakDays: 1, stats: {}, profile: { grade: 3, semester: '下' }, mastery: {},
}, { totalStars: 0, streakDays: 0, stats: {} }).profile.grade === 3);
check('mergeMastery keeps the side with more attempts', mergeMastery(
  { cnm_p006: { correct: 1, wrong: 0, lastAt: '2026-12-16' } },
  { cnm_p006: { correct: 4, wrong: 0, lastAt: '2026-12-01' } },
).cnm_p006.correct === 4);

const code = await encodeSave({
  totalStars: 4, streakDays: 2, lastDone: '2026-12-16',
  stats: { topic_2: { attempts: 4, correct: 3, sessions: 1 } },
  schemaVersion: 2,
  profile: { grade: 2, semester: '上', displayName: '小明' },
  mastery: { cnm_p039: { correct: 3, wrong: 1, lastAt: '2026-12-16' } },
  wrongs: [{ a: 9 }],
  topicWrongs: [{ topicId: 'drop-me' }],
});
const back = await decodeSave(code);
const round = mergeSave(back, {
  totalStars: 1, streakDays: 0, lastDone: '', stats: {},
  mastery: {}, wrongs: [{ a: 1 }], topicWrongs: [{ topicId: 'keep' }],
  profile: { grade: 2, semester: '上' }, schemaVersion: 2,
});
check('sync code omits wrong books', !('wrongs' in back) && !('topicWrongs' in back));
check('sync round trip keeps mastery', round.mastery.cnm_p039?.correct === 3 && round.totalStars === 4 && back.profile?.displayName === '小明',
  `correct=${round.mastery.cnm_p039?.correct} stars=${round.totalStars} name=${back.profile?.displayName}`);
check('sync import keeps this device wrong book', round.topicWrongs[0].topicId === 'keep' && round.wrongs.length === 1);

console.log(results.join('\n'));
const failed = results.filter(r => r.startsWith('FAIL'));
console.log(failed.length ? `FAILED ${failed.length}` : `OK ${results.length}`);
process.exit(failed.length ? 1 : 0);
