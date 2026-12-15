const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3456;
const ROOT = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json'
};

const PERUVIAN_STORES = [
  { name: 'Plaza Vea', origin: 'https://www.plazavea.com.pe' },
  { name: 'Metro', origin: 'https://www.metro.pe' },
  { name: 'Wong', origin: 'https://www.wong.pe' }
];

function cleanStoreQuery(str) {
  return String(str || '')
    .replace(/[/?#%()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function queryVtexStore(store, term) {
  if (!term) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const url = `${store.origin}/api/catalog_system/pub/products/search/${encodeURIComponent(term)}?_from=0&_to=7`;
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (!res.ok && res.status !== 206) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data
      .map((p) => {
        const img = p.items?.[0]?.images?.[0]?.imageUrl || '';
        if (!/^https?:\/\//i.test(img)) return null;
        return {
          url: img,
          title: String(p.productName || term).trim(),
          quantity: '',
          source: store.name
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function handleStoreImageSearch(reqUrl, res) {
  const urlObj = new URL(reqUrl, `http://127.0.0.1:${PORT}`);
  const q = cleanStoreQuery(urlObj.searchParams.get('q'));
  const compact = cleanStoreQuery(urlObj.searchParams.get('compact'));
  const core = cleanStoreQuery(urlObj.searchParams.get('core'));

  const primaryTerm = compact || q || core;
  if (!primaryTerm) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ items: [] }));
    return;
  }

  const perStoreResults = await Promise.allSettled(
    PERUVIAN_STORES.map(async (store) => {
      let hits = await queryVtexStore(store, primaryTerm);
      if (hits.length === 0 && core && core.toLowerCase() !== primaryTerm.toLowerCase()) {
        hits = await queryVtexStore(store, core);
      }
      return hits;
    })
  );

  const items = [];
  const seen = new Set();
  for (const r of perStoreResults) {
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
    for (const item of r.value) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      items.push(item);
    }
  }

  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify({ items }));
}

const server = http.createServer((req, res) => {
  const reqUrl = req.url || '/';
  const urlPath = reqUrl.split('?')[0];

  if (urlPath === '/api/store-images' && req.method === 'GET') {
    handleStoreImageSearch(reqUrl, res).catch(() => {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ items: [] }));
    });
    return;
  }

  const safePath = path.normalize(urlPath === '/' ? '/index.html' : urlPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(ROOT, safePath);

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err.code === 'ENOENT' ? 'Archivo no encontrado' : 'Error interno');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const isImage = ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.svg';
    const cacheControl = isImage
      ? 'public, max-age=3600'
      : 'no-cache, no-store, must-revalidate';

    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': cacheControl
    });
    res.end(content);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Tienda Rosario lista en http://127.0.0.1:${PORT}`);
});
