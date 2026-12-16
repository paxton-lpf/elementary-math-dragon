// 小学 1–3 年级精简知识包：加载、索引、先修查询。纯数据，不改页面。

let INDEX = null;
let loading = null;

function chapterSortKey(chapter, minIndex) {
  return minIndex.get(chapter) ?? 1e9;
}

export function buildIndex(pack) {
  const topics = pack.topics || [];
  const edges = pack.edges || [];
  const questions = pack.questions || [];
  topics.forEach((t, i) => { t._i = i; });

  const minIndex = new Map();
  for (const t of topics) {
    const prev = minIndex.get(t.chapter);
    if (prev === undefined || t._i < prev) minIndex.set(t.chapter, t._i);
  }

  const byId = new Map(topics.map(t => [t.id, t]));
  const byGradeSemester = new Map();
  for (const t of topics) {
    const key = `${t.grade}|${t.semester}`;
    if (!byGradeSemester.has(key)) byGradeSemester.set(key, []);
    byGradeSemester.get(key).push(t);
  }
  for (const list of byGradeSemester.values()) {
    list.sort((a, b) => chapterSortKey(a.chapter, minIndex) - chapterSortKey(b.chapter, minIndex) || a._i - b._i);
  }

  const hardPrereq = new Map();
  const softPrereq = new Map();
  for (const e of edges) {
    const bucket = e.strength === 'hard' ? hardPrereq : softPrereq;
    if (!bucket.has(e.topicId)) bucket.set(e.topicId, []);
    bucket.get(e.topicId).push(e.prerequisiteId);
  }

  const questionsByTopic = new Map();
  for (const q of questions) {
    if (!questionsByTopic.has(q.topicId)) questionsByTopic.set(q.topicId, []);
    questionsByTopic.get(q.topicId).push(q);
  }

  return {
    meta: pack.meta || {},
    topics,
    edges,
    questions,
    byId,
    byGradeSemester,
    hardPrereq,
    softPrereq,
    questionsByTopic,
    chaptersOf(grade, semester) {
      const list = byGradeSemester.get(`${grade}|${semester}`) || [];
      const groups = [];
      const seen = new Map();
      for (const t of list) {
        if (!seen.has(t.chapter)) {
          const group = { chapter: t.chapter, topics: [] };
          seen.set(t.chapter, group);
          groups.push(group);
        }
        seen.get(t.chapter).topics.push(t);
      }
      return groups;
    },
  };
}

export function hardPrereqsOf(index, topicId) {
  return [...(index.hardPrereq.get(topicId) || [])];
}

export function softPrereqsOf(index, topicId) {
  return [...(index.softPrereq.get(topicId) || [])];
}

export function topicsFor(index, grade, semester) {
  return [...(index.byGradeSemester.get(`${grade}|${semester}`) || [])];
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('知识包加载失败 ' + url);
  return res.json();
}

export async function ensureLoaded() {
  if (INDEX) return INDEX;
  if (loading) return loading;
  loading = (async () => {
    try {
      const base = new URL('../data/knowledge/', import.meta.url);
      const [meta, topics, edges, questions] = await Promise.all([
        fetchJson(new URL('meta.json', base)),
        fetchJson(new URL('topics.json', base)),
        fetchJson(new URL('edges.json', base)),
        fetchJson(new URL('questions.json', base)),
      ]);
      INDEX = buildIndex({ meta, topics, edges, questions });
      return INDEX;
    } catch (err) {
      loading = null;
      throw err;
    }
  })();
  return loading;
}

export function getIndex() {
  return INDEX;
}

export function getHardPrereqs(topicId) {
  return INDEX ? hardPrereqsOf(INDEX, topicId) : [];
}

export function getSoftPrereqs(topicId) {
  return INDEX ? softPrereqsOf(INDEX, topicId) : [];
}
