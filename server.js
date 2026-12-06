'use strict';
/**
 * GitHub Trending Widget — 零依赖 Node 后端
 * 主源：抓取 github.com/trending（拿到「今日/本周/本月」新增 Star，真正的“爆火”信号）
 * 兜底：trending 失败/为空时，用 GitHub Search API（近期新建 + 高星 的“上升新星”）
 */
const http = require('http');
const https = require('https');
const tls = require('tls');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const CACHE_TTL = 5 * 60 * 1000; // 5 分钟服务端缓存

/**
 * 额外信任的根证书：解决「本地加速工具 / 公司代理做 TLS 中间人」导致的
 * UNABLE_TO_VERIFY_LEAF_SIGNATURE。
 * 优先级：环境变量 GH_WIDGET_EXTRA_CA -> 项目内 certs/local-ca.pem
 * 只做「追加信任」，不关闭证书校验。
 */
const EXTRA_CA_CANDIDATES = [
  process.env.GH_WIDGET_EXTRA_CA,
  path.join(__dirname, 'certs', 'local-ca.pem'),
].filter(Boolean);

function buildHttpsAgent() {
  const files = EXTRA_CA_CANDIDATES.filter((f) => {
    try { return fs.statSync(f).isFile(); } catch (e) { return false; }
  });
  if (files.length === 0) return null;
  const ca = [...tls.rootCertificates];
  for (const f of files) {
    try {
      ca.push(fs.readFileSync(f));
      console.log('[ca] 追加信任根证书: ' + f);
    } catch (e) {
      console.warn('[ca] 读取失败，已跳过: ' + f + ' (' + e.message + ')');
    }
  }
  return new https.Agent({ ca, keepAlive: true });
}

const HTTPS_AGENT = buildHttpsAgent();

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';

const SLUG_NAME = { 'javascript':'JavaScript','typescript':'TypeScript','python':'Python','go':'Go','rust':'Rust','java':'Java','c++':'C++','c':'C','c#':'C#','php':'PHP','ruby':'Ruby','swift':'Swift','kotlin':'Kotlin','dart':'Dart','shell':'Shell','html':'HTML','css':'CSS','vue':'Vue','jupyter-notebook':'Jupyter Notebook' };

const cache = new Map(); // key -> {ts, data}

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

function describeErr(e) {
  if (!e) return 'unknown';
  const code = e.code || '';
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS/i.test(code)) {
    return code + ' (证书校验失败：本机可能有加速工具/代理在做中间人；请把它的根证书导出到 certs/local-ca.pem，或设置 GH_WIDGET_EXTRA_CA)';
  }
  return (code ? code + ' ' : '') + (e.message || String(e));
}

function fetchText(url, headers = {}, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const opts = { headers: { 'User-Agent': UA, 'Accept': 'text/html,application/json', 'Accept-Language': 'en-US,en;q=0.9', ...headers } };
    if (HTTPS_AGENT) opts.agent = HTTPS_AGENT;
    const req = https.get(url, opts, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        fetchText(res.headers.location, headers, timeoutMs).then(resolve, reject);
        res.resume();
        return;
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout after ' + timeoutMs + 'ms')));
  });
}

async function fetchTextRetry(url, headers, timeoutMs, attempts) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try { return await fetchText(url, headers, timeoutMs); }
    catch (e) { lastErr = e; if (i < attempts - 1) await sleep(800); }
  }
  throw lastErr;
}

function decodeEntities(s) {
  if (!s) return '';
  return s
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/').replace(/&nbsp;/g, ' ');
}
function stripTags(s) { return decodeEntities((s || '').replace(/<[^>]+>/g, '')).trim(); }

function numInAnchor(block, hrefPart) {
  const re = new RegExp('href="[^"]*' + hrefPart + '"[^>]*>([\\s\\S]*?)<\\/a>');
  const m = block.match(re);
  return m ? (stripTags(m[1]) || null) : null;
}

function parseTrending(html, since) {
  const parts = html.split('<article class="Box-row"').slice(1);
  const gainedLabel = since === 'weekly' ? '本周' : since === 'monthly' ? '本月' : '今日';
  const repos = [];
  let rank = 0;
  for (const a of parts) {
    let repo = null;
    const m = a.match(/<h2[^>]*>[\s\S]*?<a[^>]*href="\/([^"?]+)"/);
    if (m) repo = m[1].trim();
    if (!repo) continue;
    const desc = stripTags((a.match(/<p class="[^"]*col-9[^"]*"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '');
    const lang = ((a.match(/itemprop="programmingLanguage">([^<]+)</) || [])[1] || '').trim();
    const stars = numInAnchor(a, '/stargazers');
    const forks = numInAnchor(a, '/forks');
    const gained = (a.match(/([\d,]+)\s+stars\s+(today|this week|this month)/i) || [])[1] || '';
    const avatar = (a.match(/<img[^>]*class="[^"]*avatar[^"]*"[^>]*src="([^"]+)"/) || a.match(/<img[^>]*src="(https:\/\/avatars[^"]+)"/) || [])[1] || '';
    rank++;
    const [owner, name] = repo.split('/');
    repos.push({ rank, repo, owner: owner || '', name: name || repo, url: 'https://github.com/' + repo,
      desc, lang, stars: stars || '', forks: forks || '', gained: gained || '', gainedLabel, avatar });
  }
  return repos;
}

async function fetchSearchFallback(since, lang) {
  const sinceDate = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const langName = SLUG_NAME[lang] || lang;
  const q = `stars:>200 created:>${sinceDate}` + (langName ? ` language:"${langName}"` : '');
  const sres = await fetchTextRetry('https://api.github.com/search/repositories?q=' + encodeURIComponent(q) + '&sort=stars&order=desc&per_page=25', { 'Accept': 'application/vnd.github+json' }, 20000, 2);
  const j = JSON.parse(sres.body);
  const gainedLabel = since === 'weekly' ? '本周' : since === 'monthly' ? '本月' : '今日';
  return (j.items || []).map((it, i) => ({
    rank: i + 1, repo: it.full_name, owner: it.owner && it.owner.login, name: it.name,
    url: it.html_url, desc: it.description || '', lang: it.language || '',
    stars: String(it.stargazers_count || ''), forks: String(it.forks_count || ''),
    gained: '', gainedLabel, avatar: it.owner && it.owner.avatar_url,
  }));
}

async function fetchTrending(since, lang) {
  const key = since + '|' + lang;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.data;

  const safeLang = /^[a-z0-9+#.\- ]+$/i.test(lang) ? lang : '';
  const langPath = safeLang ? '/' + safeLang : '';
  const url = `https://github.com/trending${langPath}?since=${since}`;

  let repos = [];
  let source = 'trending';
  const diag = []; // 记录每个数据源失败的真实原因，便于排查
  try {
    const res = await fetchTextRetry(url, { 'Accept': 'text/html,application/xhtml+xml' }, 30000, 2);
    if (res.status === 200) repos = parseTrending(res.body, since);
    else diag.push('trending HTTP ' + res.status);
  } catch (e) {
    diag.push('trending ' + describeErr(e));
  }

  if (repos.length === 0) {
    try {
      repos = await fetchSearchFallback(since, lang);
      source = 'search-fallback';
    } catch (e) {
      diag.push('search ' + describeErr(e));
      source = 'failed';
    }
  }

  if (repos.length === 0) {
    const err = new Error('all sources failed: ' + diag.join(' | '));
    err.reasons = diag;
    throw err;
  }

  const data = { source, since, lang: lang || '', fetchedAt: new Date().toISOString(), count: repos.length, repos };
  cache.set(key, { ts: Date.now(), data });
  return data;
}

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

const MIME = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.webmanifest':'application/manifest+json; charset=utf-8', '.png':'image/png', '.svg':'image/svg+xml', '.ico':'image/x-icon' };

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/api/trending') {
      const since = ['daily', 'weekly', 'monthly'].includes(u.searchParams.get('since')) ? u.searchParams.get('since') : 'daily';
      const lang = (u.searchParams.get('lang') || '').trim();
      try { return sendJson(res, 200, await fetchTrending(since, lang)); }
      catch (e) { return sendJson(res, 502, { error: 'fetch_failed', message: String(e && e.message || e), reasons: (e && e.reasons) || [] }); }
    }
    if (u.pathname === '/api/health') return sendJson(res, 200, { ok: true, ts: Date.now() });

    let p = u.pathname === '/' ? '/index.html' : u.pathname;
    p = path.normalize(p).replace(/^(\.\.[/\\])+/, '');
    const file = path.join(PUBLIC_DIR, p);
    if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found');
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    sendJson(res, 500, { error: 'server_error', message: String(e && e.message || e) });
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`GitHub Trending Widget running at http://0.0.0.0:${PORT}`));
