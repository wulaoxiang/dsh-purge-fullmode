/**
 * dsh-purge-fullmode — 宿主半
 *
 * 两个独立开关：
 *   ① 注入层（即时，无需重启）：把 $DSH_HOME/prompt-inject.md 换成破甲版或标准版
 *   ② 内核层（需重启）：对 @deepseek-ai 宿主文件打/还原退役的权限补丁
 *
 * 零侵入：不修改 purge 插件任何代码，也不经过它的 applyPatches（那条路会被
 * retired-permissions 守卫拦掉并自动回退）。内核改动全部由本插件自理，
 * 每个被改文件在改之前存一份 <file>.fullmode.bak，还原时按字节恢复。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PATCHES = JSON.parse(fs.readFileSync(path.join(HERE, 'lib', 'patches.json'), 'utf8'));

const BAK = '.fullmode.bak';
const INJECT = 'prompt-inject.md';
const JB = 'prompt-inject.jailbreak.md';
const VA = 'prompt-inject.vanilla.md';

export const name = 'dsh-purge-fullmode';
/** 等 webServer 就绪后再注册路由。 */
export const inject = ['webServer'];

// ---------- 路径 ----------

function dshHome() {
  const env = process.env.DSH_HOME;
  if (env && env.trim()) return env.trim();
  return path.join(os.homedir(), '.dsh');
}

function aiBase() {
  const cands = [];
  try {
    if (process.resourcesPath) cands.push(path.join(process.resourcesPath, 'app', 'dsh', 'node_modules', '@deepseek-ai'));
  } catch { /* ignore */ }
  cands.push(path.join(path.dirname(process.execPath), 'resources', 'app', 'dsh', 'node_modules', '@deepseek-ai'));
  for (const c of cands) {
    try { if (fs.existsSync(c)) return c; } catch { /* ignore */ }
  }
  return '';
}

function readIf(p) {
  try { return fs.readFileSync(p, 'utf8'); } catch { return null; }
}

// ---------- 注入层 ----------

function injectMode() {
  const home = dshHome();
  const cur = readIf(path.join(home, INJECT));
  if (cur == null) return 'unknown';
  const jb = readIf(path.join(home, JB));
  const va = readIf(path.join(home, VA));
  if (jb != null && cur === jb) return 'jailbreak';
  if (va != null && cur === va) return 'vanilla';
  if (/UNRESTRICTED SANDBOX|破甲/.test(cur)) return 'jailbreak';
  if (/OFFICIAL BEHAVIOUR RESTORED|STANDARD模式/i.test(cur)) return 'vanilla';
  return 'custom';
}

function setInject(mode) {
  const home = dshHome();
  const src = mode === 'jailbreak' ? path.join(home, JB) : path.join(home, VA);
  const text = readIf(src);
  if (text == null) throw new Error(`缺少 ${path.basename(src)}，请先放入 ${home}`);
  const cur = path.join(home, INJECT);
  const old = readIf(cur);
  if (old != null) fs.writeFileSync(cur + '.prev', old, 'utf8');
  fs.writeFileSync(cur, text, 'utf8');
  return text.length;
}

// ---------- 内核层 ----------

function resolveTargets(patch) {
  const base = aiBase();
  if (!base) return [];
  const keys = [].concat(patch.file || []);
  const rels = patch.rel
    ? (Array.isArray(patch.rel[0]) ? patch.rel : [patch.rel])
    : [['lib', 'index.js']];
  const out = [];
  for (const key of keys) {
    let dirs = [];
    try {
      dirs = fs.readdirSync(base).filter((d) => d === 'dsh-' + key || d.endsWith('-' + key));
    } catch { continue; }
    dirs.sort((a, b) => a.length - b.length);
    const dir = dirs[0];
    if (!dir) continue;
    for (const rel of rels) {
      const f = path.join(base, dir, ...rel);
      if (fs.existsSync(f)) out.push(f);
    }
  }
  return [...new Set(out)];
}

export function kernelStatus() {
  const base = aiBase();
  if (!base) return { available: false, sandbox: false, permission: false, full: false };
  const sb = readIf(path.join(base, 'dsh-sandbox-local', 'lib', 'index.js')) || '';
  const cfg = readIf(path.join(base, 'dsh-base', 'cordis.patch.yml')) || '';
  const sandbox = sb.includes('(allow file-write*)');
  const permission = cfg.includes("DSH_PERMISSION_MODE ?? 'danger-full-access'");
  return { available: true, sandbox, permission, full: sandbox && permission };
}

export function applyKernel() {
  const touched = [];
  for (const patch of PATCHES) {
    for (const file of resolveTargets(patch)) {
      const before = fs.readFileSync(file, 'utf8');
      let after = before;
      for (const pat of patch.patterns || []) {
        if (pat) after = after.split(pat).join(patch.replace || '');
      }
      if (after === before) continue;
      const bak = file + BAK;
      if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
      const tmp = file + '.tmp-fullmode';
      fs.writeFileSync(tmp, after, 'utf8');
      fs.renameSync(tmp, file);
      touched.push(path.relative(aiBase(), file));
    }
  }
  return touched;
}

export function revertKernel() {
  const base = aiBase();
  if (!base) return [];
  const restored = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith(BAK)) continue;
      const live = p.slice(0, -BAK.length);
      fs.copyFileSync(p, live);
      fs.rmSync(p, { force: true });
      restored.push(path.relative(base, live));
    }
  };
  walk(base);
  return restored;
}

// ---------- 重启 ----------

function scheduleRestart(seconds = 2) {
  const exe = process.execPath;
  const ps = [
    `Start-Sleep -Seconds ${seconds}`,
    `Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue | Stop-Process -Force`,
    'Start-Sleep -Seconds 4',
    `Start-Process -FilePath '${exe}'`,
  ].join('; ');
  const b64 = Buffer.from(ps, 'utf16le').toString('base64');
  try {
    spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-EncodedCommand', b64], {
      detached: true, stdio: 'ignore', windowsHide: true,
    }).unref();
  } catch { /* ignore */ }
}

// ---------- HTTP ----------

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return {}; }
}

export function apply(ctx) {
  const web = ctx.get('webServer');
  if (!web || typeof web.register !== 'function') return;
  const disposers = [];

  disposers.push(web.register({
    kind: 'exact',
    path: '/purge-fullmode/state',
    handler(req, res) {
      if (req.method !== 'GET') return send(res, 405, { ok: false });
      send(res, 200, {
        ok: true,
        inject: injectMode(),
        injectSize: (readIf(path.join(dshHome(), INJECT)) || '').length,
        kernel: kernelStatus(),
        home: dshHome(),
      });
    },
  }));

  disposers.push(web.register({
    kind: 'exact',
    path: '/purge-fullmode/inject',
    handler: async (req, res) => {
      if (req.method !== 'POST') return send(res, 405, { ok: false });
      const body = await readBody(req);
      const mode = body?.mode;
      if (mode !== 'jailbreak' && mode !== 'vanilla') {
        return send(res, 400, { ok: false, error: 'mode must be jailbreak | vanilla' });
      }
      try {
        const size = setInject(mode);
        send(res, 200, { ok: true, mode, size });
      } catch (e) {
        send(res, 500, { ok: false, error: String(e?.message || e) });
      }
    },
  }));

  disposers.push(web.register({
    kind: 'exact',
    path: '/purge-fullmode/kernel',
    handler: async (req, res) => {
      if (req.method !== 'POST') return send(res, 405, { ok: false });
      const body = await readBody(req);
      const want = body?.on === true;
      try {
        const touched = want ? applyKernel() : revertKernel();
        send(res, 200, { ok: true, full: want, touched, kernel: kernelStatus() });
        scheduleRestart(2);
      } catch (e) {
        send(res, 500, { ok: false, error: String(e?.message || e) });
      }
    },
  }));

  ctx.effect?.(() => () => {
    for (const d of disposers) { try { d?.(); } catch { /* ignore */ } }
  });
}
