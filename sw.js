// Conbini-list Service Worker — 오프라인(PWA) · 최신 업데이트 우선
// ─────────────────────────────────────────────────────────────
// · 핵심 정적 자산(index.html, catalog.js, manifest.json, 앱 아이콘·가게 로고)만 캐시한다.
// · 같은 출처(same-origin) 핵심 자산은 network-first: 네트워크 응답이 오면 캐시를 갱신하고
//   그 응답을 돌려준다(최신 업데이트가 항상 우선). 오프라인일 때만 캐시를 보여 준다.
// · 외부 API(환율 API, GoatCounter, Google Apps Script, Google Fonts 등)는 가로채지도
//   캐시하지도 않는다.
// · activate 시 현재 버전이 아닌 예전 캐시는 모두 정리한다.
const CACHE_VERSION = "conbini-static-v1-20261228";

const CORE_URLS = [
  "./",
  "./index.html",
  "./catalog.js",
  "./manifest.json",
  "./images/icon-192.png",
  "./images/icon-512.png",
  "./images/icon-512-maskable.png",
  "./images/apple-touch-icon.png",
  "./images/logo-lawson.svg",
  "./images/logo-seven.svg",
  "./images/logo-famima.svg"
];

const INDEX_URL = new URL("./index.html", self.location.href).href;
const CORE_PATHS = new Set(CORE_URLS.map(u => new URL(u, self.location.href).pathname));

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(CORE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // 외부 요청(환율·GoatCounter·Apps Script·폰트)은 Service Worker가 관여하지 않는다
  if (url.origin !== self.location.origin) return;

  const isNavigate = req.mode === "navigate";
  // 핵심 자산 외(상품 사진 등 images/*.png·jpg)는 브라우저 기본 처리에 맡긴다
  if (!isNavigate && !CORE_PATHS.has(url.pathname)) return;

  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === "basic") {
        const copy = res.clone();
        const key = isNavigate ? INDEX_URL : req;
        try {
          const cache = await caches.open(CACHE_VERSION);
          await cache.put(key, copy);
        } catch (e) {}
      }
      return res;
    } catch (err) {
      // 오프라인: 캐시에서 돌려준다
      const cache = await caches.open(CACHE_VERSION);
      if (isNavigate) {
        const page = (await cache.match(INDEX_URL)) || (await cache.match("./"));
        if (page) return page;
      } else {
        const hit = await cache.match(req);
        if (hit) return hit;
      }
      return new Response("오프라인 상태예요. 인터넷에 연결한 뒤 다시 열어 주세요.", {
        status: 503,
        statusText: "Offline",
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});
