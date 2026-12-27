import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m05-ecosystem-reference', 'windows', 'not-2-m05-ecosystem.exe');
const FIXTURES_DIR = path.join(projectRoot, 'qa', 'fixtures', 'not-2.0-m02-audio');
const OUT_JSON = path.join(projectRoot, 'docs', 'not-2.0', 'm05', 'evidence', 'm05-benchmark-audit.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();

function killPidTree(pid) {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true });
  } catch {}
}

function getProcessMetrics(pid) {
  const ps = `
$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue
if ($p) {
  [PSCustomObject]@{ Id=$p.Id; WorkingSet64=$p.WorkingSet64; PrivateMemorySize64=$p.PrivateMemorySize64; CPU=$p.CPU } | ConvertTo-Json -Compress
}
`;
  const raw = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8', windowsHide: true }).trim();
  return raw ? JSON.parse(raw) : null;
}

function httpsJson(url, method = 'GET', token = null, body = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = {};
    let payload = null;
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = https.request(
      { hostname: u.hostname, port: u.port, path: u.pathname + u.search, method, headers, rejectUnauthorized: false },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode, json: text ? JSON.parse(text) : null });
        });
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function httpsStreamBytes(url, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        rejectUnauthorized: false,
      },
      (res) => {
        let bytes = 0;
        res.on('data', (c) => { bytes += c.length; });
        res.on('end', () => resolve({ status: res.statusCode, bytes }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

async function main() {
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  // 1. Verify all 8 protected baseline hashes & Android HEAD
  const expected = {
    prodDb: {
      path: path.join(process.env.APPDATA || '', 'Lossless Player', 'library.db'),
      sha256: 'DEDD2B33B47588B57135AED932D2DAD3A68CF8DD7323182019B1000B9C26CC19',
    },
    m00Backup: {
      path: path.join(projectRoot, 'backups', 'm00-consistent-backup-20261226', 'library.db'),
      sha256: '93EEC309B4D6738273E7C71AB8D9C04D48AF92AC00D79B3A493ACA74919BB7E9',
    },
    stableInstaller: {
      path: path.join(projectRoot, 'release', 'v1.2.0', 'NOT-1.2.0-x64-setup.exe'),
      sha256: 'A5815CC8671E7C4C92A713240DE5AE54B78142C175E5069588239844A2492B10',
    },
    m03Exe: {
      path: path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m03-native-reference', 'not-2-m03-native.exe'),
      sha256: '87F0E010E819C429E3A233871201B6589324F1831E0D474775E1EBB908452903',
    },
    m04Exe: {
      path: path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m04-library-reference', 'not-2-m04-library.exe'),
      sha256: 'D224703ED5F80417C991827E52AEDB23A9CEF13B44334C8043E85F87512E305A',
    },
    m04Setup: {
      path: path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m04-library-reference', 'NOT-2.0-M04-Library-x64-setup.exe'),
      sha256: '144F1CDF1BA5BDA04F78907CEAC3A1A186C2F36EA6C60D0362E1CF2747A30908',
    },
    m04R20Exe: {
      path: path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m04-r20-stable-ui-reference', 'not-2-m04-r20-stable-ui.exe'),
      sha256: 'F6FEC828DF544097F60396F2BD13F0D8722AF3C71F6E4E140569738C58D5610B',
    },
  };
  const baselineCheck = {};
  for (const [k, v] of Object.entries(expected)) {
    const actual = sha256(v.path);
    assert.equal(actual, v.sha256, `Protected hash mismatch on ${k}`);
    baselineCheck[k] = { match: true, sha256: actual };
  }
  const androidHead = execFileSync('git', ['-C', 'G:\\NOT-Android-Phone', 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  assert.equal(androidHead, '637f740299bfe7c158b9f8958e4cd8f22403fc29');

  // 2. Isolation guard negative test (exit 91)
  const neg = spawnSync(EXE, [`--data-dir=${path.join(process.env.APPDATA || '', 'Lossless Player')}`], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15000,
  });
  assert.equal(neg.status, 91, `Expected exit 91 for production DB path, got ${neg.status}`);
  assert.equal(sha256(expected.prodDb.path), expected.prodDb.sha256, 'Production DB modified!');

  // 3. Start headless M05 Host for WAN freeze & throughput/RSS benchmark
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m05-bench-'));
  const statusFile = path.join(dataDir, 'host-status.json');
  const port = 48623;
  const proc = spawn(
    EXE,
    ['--headless-host', `--host-port=${port}`, `--data-dir=${dataDir}`, `--fixtures-dir=${FIXTURES_DIR}`, '--host-fixtures-only'],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  try {
    let status = null;
    for (let i = 0; i < 40; i++) {
      if (fs.existsSync(statusFile) && fs.statSync(statusFile).size > 20) {
        status = JSON.parse(fs.readFileSync(statusFile, 'utf8'));
        break;
      }
      await sleep(250);
    }
    assert.ok(status, 'Host failed to start for benchmark');
    const idleMetrics = getProcessMetrics(proc.pid);

    const base = `https://127.0.0.1:${port}`;
    const cap = await httpsJson(`${base}/api/v1/capabilities`);
    assert.equal(cap.json.features.remoteAccess, false);

    const enroll = await httpsJson(`${base}/api/v1/enrollment/requests`, 'POST', null, {
      inviteCode: status.activeInviteCode,
      deviceName: 'M05 Bench Client',
      platform: 'windows',
      clientNonce: 'bench-nonce-0001',
      clientInstallationId: 'bench-inst-0001',
    });
    const token = enroll.json.deviceToken;
    const prov = await httpsJson(`${base}/api/v1/remote/provision`, 'POST', token);
    assert.equal(prov.json.remoteEnabled, false);

    const tracks = await httpsJson(`${base}/api/v1/library/tracks?offset=0&limit=10`, 'GET', token);
    const validTrack = tracks.json.items.find((t) => !t.title.includes('corrupt'));
    const t0 = performance.now();
    let totalBytes = 0;
    for (let i = 0; i < 10; i++) {
      const s = await httpsStreamBytes(`${base}/api/v1/stream/${validTrack.trackId}`, token);
      assert.equal(s.status, 200);
      totalBytes += s.bytes;
    }
    const elapsedSec = (performance.now() - t0) / 1000;
    const activeMetrics = getProcessMetrics(proc.pid);
    const throughputMBs = Number(((totalBytes / (1024 * 1024)) / Math.max(elapsedSec, 0.001)).toFixed(2));

    const out = {
      auditedAt: new Date().toISOString(),
      isolationGuardExit91Pass: neg.status === 91,
      wanFreezeVerified: cap.json.features.remoteAccess === false && prov.json.remoteEnabled === false,
      androidHead,
      baselineHashes: baselineCheck,
      hostIdleRssMB: idleMetrics ? Number((idleMetrics.WorkingSet64 / (1024 * 1024)).toFixed(2)) : null,
      hostActiveRssMB: activeMetrics ? Number((activeMetrics.WorkingSet64 / (1024 * 1024)).toFixed(2)) : null,
      loopbackStreamBytes: totalBytes,
      loopbackStreamThroughputMBs: throughputMBs,
    };
    fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2));
    console.log('M05 BENCHMARK & AUDIT PASS:', JSON.stringify(out, null, 2));
  } finally {
    killPidTree(proc.pid);
  }
}

main().catch((err) => {
  console.error('M05 BENCHMARK FAILED:', err);
  process.exit(1);
});
