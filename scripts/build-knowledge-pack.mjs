#!/usr/bin/env node
// 从钉死的 cn-math-taxonomy 数据目录裁出小学 1–3 年级精简包。
// 不把上游全库（尤其是约 15MB 的 questions.json）写进本仓库。
//
// node scripts/build-knowledge-pack.mjs \
//   --source /path/to/cn-math-taxonomy/data \
//   --grades 1,2,3 \
//   --out data/knowledge \
//   --source-version v2026.12.11 \
//   --source-commit <sha> \
//   --generated-at 2026-12-16

import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

function arg(name, fallback = undefined) {
  const i = process.argv.indexOf(name);
  if (i === -1 || i + 1 >= process.argv.length) return fallback;
  return process.argv[i + 1];
}

const source = arg('--source');
const outDir = arg('--out', 'data/knowledge');
const grades = String(arg('--grades', '1,2,3'))
  .split(',')
  .map(s => Number(s.trim()))
  .filter(n => Number.isInteger(n));
const sourceVersion = arg('--source-version', 'v2026.12.11');
const sourceCommit = arg('--source-commit', '');
const generatedAt = arg('--generated-at', new Date().toISOString().slice(0, 10));

if (!source) {
  console.error('缺少 --source <cn-math-taxonomy>/data');
  process.exit(1);
}

function fail(msg) {
  console.error('FAIL', msg);
  process.exit(1);
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

const topicsAll = readJson(join(source, 'topics.json'));
const edgesAll = readJson(join(source, 'dependencies.json'));
const questionsAll = readJson(join(source, 'questions', 'math.json'));

if (!Array.isArray(topicsAll) || !Array.isArray(edgesAll) || !Array.isArray(questionsAll)) {
  fail('上游 JSON 不是数组');
}

const gradeSet = new Set(grades);
const topics = topicsAll.filter(t => String(t.id || '').startsWith('cnm_') && gradeSet.has(t.grade));
const ids = new Set(topics.map(t => t.id));
if (ids.size !== topics.length) fail('知识点 id 有重复');
if (!topics.length) fail('过滤后没有知识点');

for (const t of topics) {
  if (t.semester !== '上' && t.semester !== '下') fail(`册次异常 ${t.id} ${t.semester}`);
}

const edges = edgesAll.filter(e => ids.has(e.topicId) && ids.has(e.prerequisiteId));
for (const e of edges) {
  if (e.strength !== 'hard' && e.strength !== 'soft') fail(`先修强度异常 ${e.topicId}`);
  if (!ids.has(e.topicId) || !ids.has(e.prerequisiteId)) fail('悬空先修边');
}

const questions = questionsAll.filter(q => ids.has(q.topicId));
const perTopic = new Map();
for (const q of questions) perTopic.set(q.topicId, (perTopic.get(q.topicId) || 0) + 1);
const missing = topics.filter(t => !perTopic.get(t.id)).map(t => t.id);
if (missing.length) fail('有知识点没有题目: ' + missing.join(','));

const qIds = new Set(questions.map(q => q.id));
if (qIds.size !== questions.length) fail('题目 id 有重复');

const TOPIC_FIELDS = ['id', 'name', 'domain', 'grade', 'semester', 'chapter', 'type', 'description', 'mastery_criteria', 'diagnostic_question'];
const EDGE_FIELDS = ['topicId', 'prerequisiteId', 'strength', 'reason'];

function pick(obj, fields) {
  const out = {};
  for (const f of fields) {
    if (obj[f] !== undefined && obj[f] !== null && obj[f] !== '') out[f] = obj[f];
  }
  return out;
}

function pickQuestion(q) {
  const out = pick(q, ['id', 'topicId', 'type', 'prompt', 'answer', 'explanation', 'difficulty', 'figure', 'hideChoiceText', 'accept', 'max_items', 'single_value', 'unordered']);
  if (Array.isArray(q.choices)) {
    out.choices = q.choices.map(c => {
      const item = { key: c.key, text: c.text ?? '' };
      if (c.figure) item.figure = c.figure;
      return item;
    });
  }
  if ('verify' in out) delete out.verify;
  return out;
}

const topicsOut = topics.map(t => pick(t, TOPIC_FIELDS));
const edgesOut = edges.map(e => pick(e, EDGE_FIELDS));
const questionsOut = questions.map(pickQuestion);

if (questionsOut.some(q => Object.prototype.hasOwnProperty.call(q, 'verify'))) fail('verify 不应进入精简包');

let integerNumeric = 0;
let choice = 0;
let otherNumeric = 0;
for (const q of questionsOut) {
  if (q.type === 'choice') choice += 1;
  else if (q.type === 'numeric' && /^-?\d+$/.test(String(q.answer).trim())) integerNumeric += 1;
  else otherNumeric += 1;
}

const meta = {
  source: 'cn-math-taxonomy',
  sourceUrl: 'https://github.com/xiaoyang111222/cn-math-taxonomy',
  sourceVersion,
  sourceCommit,
  license: 'CC BY-NC 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
  attribution: '小学数学知识点、先修关系与题目来自 cn-math-taxonomy（CC BY-NC 4.0）。题目为 AI 生成，未经教师审核，不能代替教材。本产品按非商业学习使用。',
  grades,
  generatedAt,
  counts: {
    topics: topicsOut.length,
    edges: edgesOut.length,
    questions: questionsOut.length,
  },
  questionKinds: { integerNumeric, choice, otherNumeric },
  nonCommercial: true,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
writeFileSync(join(outDir, 'topics.json'), JSON.stringify(topicsOut) + '\n');
writeFileSync(join(outDir, 'edges.json'), JSON.stringify(edgesOut) + '\n');
writeFileSync(join(outDir, 'questions.json'), JSON.stringify(questionsOut) + '\n');

const back = readJson(join(outDir, 'meta.json'));
if (back.counts.topics !== topicsOut.length || back.counts.edges !== edgesOut.length || back.counts.questions !== questionsOut.length) {
  fail('meta 计数和文件不一致');
}

console.log(JSON.stringify(back.counts));
console.log('questionKinds', JSON.stringify(meta.questionKinds));
console.log('wrote', outDir);
