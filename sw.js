// 小火龙数学进化论 - 离线缓存 Service Worker
const CACHE = 'mathdragon-v35';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon.svg',
  './css/style.css',
  './js/main.js', './js/quiz.js', './js/questions.js', './js/explain.js', './js/levels.js',
  './js/dragon.js', './js/audio.js', './js/praise.js', './js/storage.js',
  './js/report.js', './js/learn.js', './js/pinyin.js', './js/english.js', './js/english-data.js',
  './js/split.js', './js/puzzle.js', './js/worksheet.js',
  './js/sync.js', './js/vendor/qrcode.js',
  './js/knowledge.js', './js/mastery.js', './js/adapter.js', './js/bank.js',
  './js/topic-gen.js', './js/today.js', './js/profile.js',
  './data/knowledge/meta.json', './data/knowledge/topics.json',
  './data/knowledge/edges.json', './data/knowledge/questions.json',
  './assets/audio/pinyin/a1.mp3', './assets/audio/pinyin/o1.mp3', './assets/audio/pinyin/e1.mp3',
  './assets/audio/pinyin/i1.mp3', './assets/audio/pinyin/u1.mp3', './assets/audio/pinyin/v1.mp3',
  './assets/audio/english/letter-a.mp3', './assets/audio/english/word-apple.mp3',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// 缓存优先，未命中回源并更新缓存
self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((hit) =>
      hit
        || fetch(e.request).then((res) => {
          if (res.ok && e.request.method === 'GET') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => hit)
    )
  );
});
