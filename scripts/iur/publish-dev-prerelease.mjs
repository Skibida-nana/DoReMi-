import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '../..');

const OWNER = 'Skibida-nana';
const REPO = 'DoReMi-';
const TARGET_COMMITISH = 'f44049f5934db19752ba7de41342bae0d27821a3';

function getGitHubToken() {
  const out = execSync('git credential fill', {
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('password=')) {
      return line.slice('password='.length).trim();
    }
  }
  throw new Error('No GitHub credential found in git credential manager');
}

function sha256Hex(filePath) {
  const h = createHash('sha256');
  h.update(fs.readFileSync(filePath));
  return h.digest('hex').toLowerCase();
}

async function apiJson(url, token, method = 'GET', body = null) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'NOT-IUR-Release-Tool',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (body) headers['Content-Type'] = 'application/json';
  const resp = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`GitHub API ${method} ${url} -> ${resp.status}: ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

async function uploadAsset(uploadUrlTemplate, filePath, token) {
  const fileName = path.basename(filePath);
  const uploadUrl = uploadUrlTemplate.replace(/\{[^}]+\}$/, '') + `?name=${encodeURIComponent(fileName)}`;
  const data = fs.readFileSync(filePath);
  const resp = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(data.length),
      'User-Agent': 'NOT-IUR-Release-Tool',
    },
    body: data,
  });
  if (!resp.ok) {
    throw new Error(`Upload ${fileName} failed (${resp.status}): ${await resp.text()}`);
  }
  return resp.json();
}

async function publishRelease({ version, dir }) {
  if (!version.includes('-dev.')) {
    throw new Error(`Safety guard: only -dev.* prereleases allowed here (got ${version})`);
  }
  const absDir = path.resolve(projectRoot, dir);
  const setupExe = path.join(absDir, `NOT-${version}-x64-setup.exe`);
  const blockmap = `${setupExe}.blockmap`;
  const devYml = path.join(absDir, 'dev.yml');
  const sumsPath = path.join(absDir, 'SHA256SUMS.txt');

  for (const f of [setupExe, blockmap, devYml]) {
    if (!fs.existsSync(f)) throw new Error(`Missing required artifact: ${f}`);
  }

  const lines = [setupExe, blockmap, devYml].map(
    (f) => `${sha256Hex(f)}  ${path.basename(f)}`,
  );
  fs.writeFileSync(sumsPath, lines.join('\n') + '\n', 'utf8');

  const token = getGitHubToken();
  const tag = `v${version}`;

  // Check if release already exists (never overwrite!)
  const existingResp = await fetch(
    `https://api.github.com/repos/${OWNER}/${REPO}/releases/tags/${tag}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'NOT-IUR-Release-Tool',
      },
    },
  );
  if (existingResp.ok) {
    const existing = await existingResp.json();
    console.log(`[PUBLISH] Release ${tag} already exists: ${existing.html_url}`);
    return existing;
  }

  console.log(`[PUBLISH] Creating Dev Pre-release ${tag}...`);
  const created = await apiJson(
    `https://api.github.com/repos/${OWNER}/${REPO}/releases`,
    token,
    'POST',
    {
      tag_name: tag,
      target_commitish: TARGET_COMMITISH,
      name: `NỐT ${tag} (Internal Dev UAT)`,
      body: `### NỐT ${tag} — Internal Dev Update UAT\n- Kênh: Dev/Internal\n- Hỗ trợ Differential Download (.blockmap + dev.yml)\n- Không phải bản Stable.`,
      draft: false,
      prerelease: true,
    },
  );

  for (const asset of [setupExe, blockmap, devYml, sumsPath]) {
    console.log(`[PUBLISH] Uploading ${path.basename(asset)}...`);
    await uploadAsset(created.upload_url, asset, token);
  }

  console.log(`[PUBLISH] Done: ${created.html_url}`);
  return created;
}

const [, , version, dir] = process.argv;
if (!version || !dir) {
  console.error('Usage: node publish-dev-prerelease.mjs <version> <dir>');
  process.exit(1);
}
publishRelease({ version, dir }).catch((err) => {
  console.error('[PUBLISH] FAILED:', err.message);
  process.exit(1);
});
