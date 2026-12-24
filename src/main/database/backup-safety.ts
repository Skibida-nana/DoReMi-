import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createDatabaseSnapshotBackup, verifyDatabaseIntegrity } from './integrity';

const DATABASE = 'library.db';
const MANIFEST = 'manifest.json';
const SUPPORTED_SCHEMAS = new Set([10, 11, 12, 13, 14]);
const MAX_FILES = 10_000;
const MAX_BYTES = 2 * 1024 ** 3;
const MAX_MANIFEST_BYTES = 4 * 1024 ** 2;
const EXCLUSIONS = ['connect-identity-and-permissions', 'music-and-sidecars', 'caches-and-logs', 'chromium-storage'];
const CONNECT_TABLES = [
  'connect_authorized_devices',
  'connect_remembered_hosts',
  'connect_shared_sources',
  'connect_host_config',
] as const;

interface BackupEntry {
  file: string;
  bytes: number;
  sha256: string;
}

interface BackupManifest {
  version: 1;
  appVersion: string;
  schema: number;
  createdAt: string;
  exclusions: string[];
  files: BackupEntry[];
}

type RestoreStep = 'staged' | 'quarantined' | 'installed';

function safeSegment(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9_-][a-z0-9_.-]{0,254}$/i.test(value) &&
    !value.endsWith('.') && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(value);
}

function assetPath(directory: string, file: unknown): string {
  if (!safeSegment(file)) throw new Error('Invalid backup asset reference');
  return `${directory}/${file}`;
}

function allowedPath(file: unknown): file is string {
  if (file === DATABASE) return true;
  if (typeof file !== 'string') return false;
  const segments = file.split('/');
  return safeSegment(segments.at(-1)) &&
    (segments.length === 2 && ['artwork-custom', 'playlist-media', 'profile-media'].includes(segments[0]) ||
      segments.length === 3 && segments[0] === 'profile-media' && segments[1] === 'fonts');
}

function checkedPath(directory: string, file: string, isDirectory = false): string {
  let cursor = directory;
  const segments = file.split('/');
  for (const [index, segment] of segments.entries()) {
    cursor = path.join(cursor, segment);
    const stat = fs.lstatSync(cursor);
    const expectDirectory = isDirectory || index < segments.length - 1;
    if ((expectDirectory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) ||
        fs.realpathSync(cursor) !== cursor) {
      throw new Error('Backup paths must be normal files and directories');
    }
  }
  return cursor;
}

function describe(directory: string, file: string, maxBytes = MAX_BYTES): BackupEntry {
  const fullPath = checkedPath(directory, file);
  const size = fs.statSync(fullPath).size;
  if (size <= 0 || size > maxBytes) throw new Error('Backup size limit exceeded');
  const fd = fs.openSync(fullPath, 'r');
  try {
    const hash = createHash('sha256');
    const buffer = Buffer.alloc(128 * 1024);
    let bytes = 0;
    let read: number;
    while ((read = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      bytes += read;
      if (bytes > size) throw new Error('Backup file changed during hashing');
      hash.update(buffer.subarray(0, read));
    }
    if (bytes !== size) throw new Error('Backup file changed during hashing');
    return { file, bytes, sha256: hash.digest('hex') };
  } finally {
    fs.closeSync(fd);
  }
}

function schemaVersion(db: Database.Database): number {
  const versions = db.prepare('SELECT version FROM schema_migrations ORDER BY version').pluck().all() as number[];
  if (
    !SUPPORTED_SCHEMAS.has(versions.length) ||
    !versions.every((version, index) => version === index + 1)
  ) {
    throw new Error('Unsupported backup schema');
  }
  return versions.length;
}

function readPreference(db: Database.Database, key: string): unknown {
  const value = db.prepare('SELECT value_json FROM app_preferences WHERE key = ?').pluck().get(key);
  return typeof value === 'string' ? JSON.parse(value) : null;
}

function assetReferences(db: Database.Database): Map<string, string> {
  const references = new Map<string, string>();
  const add = (directory: string, file: unknown, hash: unknown) => {
    if (typeof hash !== 'string' || !/^(?:[0-9a-f]{16}|[0-9a-f]{64})$/.test(hash)) {
      throw new Error('Invalid backup asset hash reference');
    }
    const relative = assetPath(directory, file);
    const existing = references.get(relative);
    if (existing && existing !== hash) throw new Error('Conflicting backup asset references');
    references.set(relative, hash);
  };
  const columns = [
    ['SELECT custom_file AS file, custom_hash AS hash FROM track_artwork WHERE custom_file IS NOT NULL', 'artwork-custom'],
    ['SELECT custom_artwork_file AS file, custom_artwork_hash AS hash FROM playlists WHERE custom_artwork_file IS NOT NULL', 'playlist-media'],
    ['SELECT avatar_file AS file, avatar_hash AS hash FROM user_profile WHERE avatar_file IS NOT NULL', 'profile-media'],
  ];
  for (const [query, directory] of columns) {
    for (const row of db.prepare(query).iterate() as Iterable<{ file: string; hash: string }>) {
      add(directory, row.file, row.hash);
    }
  }
  const background = readPreference(db, 'custom_background_meta') as { file?: unknown; hash?: unknown } | null;
  if (background !== null) add('profile-media', background.file, background.hash);
  const fonts = readPreference(db, 'editorial_fonts_meta') as Array<{ storedFile?: unknown; hash?: unknown }> | null;
  if (fonts !== null) {
    if (!Array.isArray(fonts)) throw new Error('Invalid backup font references');
    for (const font of fonts) add('profile-media/fonts', font.storedFile, font.hash);
  }
  return references;
}

function assertNoDatabaseSidecars(directory: string): void {
  if (fs.readdirSync(directory).some((name) => /^library\.db-(wal|shm|journal)$/i.test(name))) {
    throw new Error('Close and checkpoint the fixture database before restore');
  }
}

function verifyBundle(directory: string): BackupManifest {
  assertNoDatabaseSidecars(directory);
  const manifestPath = checkedPath(directory, MANIFEST);
  if (fs.statSync(manifestPath).size > MAX_MANIFEST_BYTES) throw new Error('Backup manifest is too large');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BackupManifest;
  if (manifest?.version !== 1 || !SUPPORTED_SCHEMAS.has(manifest.schema) || typeof manifest.appVersion !== 'string' ||
      !manifest.appVersion || typeof manifest.createdAt !== 'string' || !Number.isFinite(Date.parse(manifest.createdAt)) ||
      JSON.stringify(manifest.exclusions) !== JSON.stringify(EXCLUSIONS) ||
      !Array.isArray(manifest.files) || manifest.files.length > MAX_FILES) {
    throw new Error('Unsupported backup manifest');
  }

  const byFile = new Map<string, BackupEntry>();
  let remaining = MAX_BYTES;
  for (const entry of manifest.files) {
    if (!allowedPath(entry?.file) || byFile.has(entry.file.toLowerCase()) ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes <= 0 || entry.bytes > remaining ||
        typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256)) {
      throw new Error('Invalid backup manifest entry');
    }
    const actual = describe(directory, entry.file, entry.bytes);
    if (actual.bytes !== entry.bytes || actual.sha256 !== entry.sha256) throw new Error('Backup checksum mismatch');
    byFile.set(entry.file.toLowerCase(), entry);
    remaining -= entry.bytes;
  }
  if (!byFile.has(DATABASE)) throw new Error('Backup database is missing');

  const db = new Database(path.join(directory, DATABASE), { readonly: true, fileMustExist: true });
  try {
    db.pragma('trusted_schema = OFF');
    if (schemaVersion(db) !== manifest.schema || !verifyDatabaseIntegrity(db).ok) {
      throw new Error('Backup database integrity failed');
    }
    for (const table of CONNECT_TABLES) {
      if (db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get()) throw new Error('Backup contains Connect identity');
    }
    if (db.prepare("SELECT 1 FROM app_preferences WHERE key LIKE 'connect.%' LIMIT 1").get()) {
      throw new Error('Backup contains Connect preferences');
    }
    const references = assetReferences(db);
    for (const [file, hash] of references) {
      const entry = byFile.get(file.toLowerCase());
      if (entry?.file !== file || !entry.sha256.startsWith(hash)) throw new Error('Backup asset reference mismatch');
    }
    if (references.size + 1 !== byFile.size) throw new Error('Backup contains unreferenced files');
  } finally {
    db.close();
  }
  return manifest;
}

function copyEntry(source: string, target: string, file: string): void {
  const dest = path.join(target, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(checkedPath(source, file), dest, fs.constants.COPYFILE_EXCL);
  const fd = fs.openSync(dest, 'r+');
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

/** Internal W11-B0 primitive. The caller owns an isolated fixture root and quiesces asset writers. */
export class ProfileBackupFixture {
  readonly profilePath: string;
  private readonly root: string;
  private readonly staged: string;
  private readonly rollback: string;
  private busy = false;

  constructor(workspace: string) {
    this.root = fs.realpathSync(workspace);
    this.profilePath = path.join(this.root, 'profile');
    this.staged = path.join(this.root, 'restore-staging');
    this.rollback = path.join(this.root, 'restore-rollback');
  }

  async snapshot(name: string, appVersion: string): Promise<string> {
    if (!safeSegment(name) || !name.startsWith('backup-') || !appVersion || this.busy ||
        fs.existsSync(this.staged) || fs.existsSync(this.rollback)) throw new Error('Invalid or busy backup fixture');
    const destination = path.join(this.root, name);
    if (fs.existsSync(destination)) throw new Error('Backup already exists');
    const source = checkedPath(this.root, 'profile', true);
    const databasePath = checkedPath(source, DATABASE);
    const staging = fs.mkdtempSync(path.join(this.root, 'snapshot-'));
    this.busy = true;
    try {
      const live = new Database(databasePath, { readonly: true, fileMustExist: true });
      try {
        await createDatabaseSnapshotBackup(live, path.join(staging, DATABASE));
      } finally {
        live.close();
      }

      const clean = new Database(path.join(staging, DATABASE), { fileMustExist: true });
      let schema: number;
      let references: Map<string, string>;
      try {
        schema = schemaVersion(clean);
        clean.pragma('journal_mode = DELETE');
        clean.pragma('secure_delete = ON');
        clean.transaction(() => {
          for (const table of CONNECT_TABLES) clean.exec(`DELETE FROM ${table}`);
          clean.exec("DELETE FROM app_preferences WHERE key LIKE 'connect.%'");
        })();
        clean.exec('VACUUM');
        references = assetReferences(clean);
      } finally {
        clean.close();
      }

      if (references.size >= MAX_FILES) throw new Error('Too many backup files');
      const dbEntry = describe(staging, DATABASE);
      const files = [dbEntry];
      let remaining = MAX_BYTES - dbEntry.bytes;
      for (const [file, originalHash] of references) {
        const entry = describe(source, file, remaining);
        if (!entry.sha256.startsWith(originalHash)) throw new Error('Referenced asset changed during backup');
        copyEntry(source, staging, file);
        files.push(entry);
        remaining -= entry.bytes;
      }
      const manifest: BackupManifest = {
        version: 1, appVersion, schema, createdAt: new Date().toISOString(),
        exclusions: EXCLUSIONS, files,
      };
      fs.writeFileSync(path.join(staging, MANIFEST), JSON.stringify(manifest), { flag: 'wx', flush: true });
      verifyBundle(staging);
      fs.renameSync(staging, destination);
      return destination;
    } finally {
      this.busy = false;
      fs.rmSync(staging, { recursive: true, force: true });
    }
  }

  restore(name: string, fault?: (step: RestoreStep) => void): string {
    if (!safeSegment(name) || !name.startsWith('backup-') || this.busy ||
        fs.existsSync(this.staged) || fs.existsSync(this.rollback)) throw new Error('Invalid or busy restore fixture');
    const source = checkedPath(this.root, name, true);
    const profile = checkedPath(this.root, 'profile', true);
    assertNoDatabaseSidecars(profile);
    const manifest = verifyBundle(source);
    fs.mkdirSync(this.staged);
    this.busy = true;
    try {
      for (const { file } of manifest.files) copyEntry(source, this.staged, file);
      copyEntry(source, this.staged, MANIFEST);
      verifyBundle(this.staged);
      fault?.('staged');
      fs.renameSync(profile, this.rollback);
      fault?.('quarantined');
      fs.renameSync(this.staged, profile);
      fault?.('installed');
      verifyBundle(profile);
      const recovery = path.join(this.root, `recovery-${randomUUID()}`);
      fs.renameSync(this.rollback, recovery);
      return recovery;
    } catch (error) {
      this.recover();
      throw error;
    } finally {
      this.busy = false;
    }
  }

  /** Roll back an interrupted restore before reopening the fixture. The rollback rename is the journal. */
  recover(): void {
    if (fs.existsSync(this.rollback)) {
      checkedPath(this.root, 'restore-rollback', true);
      if (fs.existsSync(this.profilePath)) {
        checkedPath(this.root, 'profile', true);
        fs.renameSync(this.profilePath, this.staged);
      }
      fs.renameSync(this.rollback, this.profilePath);
    }
    if (fs.existsSync(this.staged)) {
      checkedPath(this.root, 'restore-staging', true);
      fs.rmSync(this.staged, { recursive: true });
    }
  }
}
