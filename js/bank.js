// 按知识点抽题：先未做过的题库题（basic → standard → challenge），不够再用生成器，还不够就重复题库。

import { isSupported, toQuizQuestion } from './adapter.js';
import { canGenerate, generateForTopic } from './topic-gen.js';

const DIFF = { basic: 0, standard: 1, challenge: 2 };

export function assembleTopicQuiz(topic, bankQuestions, count, seenIds = []) {
  const seen = new Set(seenIds || []);
  const playable = (bankQuestions || []).filter(isSupported);
  const unused = playable
    .filter(q => !seen.has(q.id))
    .sort((a, b) => (DIFF[a.difficulty] ?? 9) - (DIFF[b.difficulty] ?? 9));
  const out = [];
  for (const q of unused) {
    if (out.length >= count) break;
    out.push(toQuizQuestion(q, { topicName: topic.name }));
  }
  if (out.length < count && canGenerate(topic.id)) {
    out.push(...generateForTopic(topic.id, count - out.length, {
      topicName: topic.name,
      avoid: out.map(q => q.questionId),
    }));
  }
  let i = 0;
  while (out.length < count && playable.length && i < playable.length * 4) {
    const q = playable[i % playable.length];
    out.push(toQuizQuestion(q, { topicName: topic.name }));
    i += 1;
  }
  return out.slice(0, count);
}
