import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type Database from 'better-sqlite3';
import type {
  CloudAccountSummary,
  CloudAuthStatus,
  CloudOAuthClientConfig,
} from '../../../shared/contracts/cloud-drive';

export const GOOGLE_DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const GOOGLE_OAUTH_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_OAUTH_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

export interface SafeStorageAdapter {
  isEncryptionAvailable(): Promise<boolean>;
  encryptString(plainText: string): Promise<Buffer>;
  decryptString(encrypted: Buffer): Promise<string>;
}

const defaultElectronSafeStorage: SafeStorageAdapter = {
  async isEncryptionAvailable() {
    const { safeStorage } = await import('electron');
    return safeStorage.isEncryptionAvailable();
  },
  async encryptString(plainText: string) {
    const { safeStorage } = await import('electron');
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Windows safeStorage không khả dụng; từ chối lưu token dạng văn bản thuần.');
    }
    return safeStorage.encryptString(plainText);
  },
  async decryptString(encrypted: Buffer) {
    const { safeStorage } = await import('electron');
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Windows safeStorage không khả dụng để giải mã token.');
    }
    return safeStorage.decryptString(encrypted);
  },
};

export interface StoredOAuthTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAtMs: number;
  scope: string;
}

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = toBase64Url(crypto.randomBytes(32));
  const challenge = toBase64Url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function parseGoogleOAuthClientJson(rawJson: string): CloudOAuthClientConfig {
  const parsed = JSON.parse(rawJson) as {
    installed?: { client_id?: string; client_secret?: string; project_id?: string };
    web?: { client_id?: string; client_secret?: string; project_id?: string };
    client_id?: string;
    client_secret?: string;
    project_id?: string;
  };
  const node = parsed.installed ?? parsed.web ?? parsed;
  const clientId = typeof node.client_id === 'string' ? node.client_id.trim() : '';
  if (!clientId) {
    throw new Error('Tệp OAuth JSON không hợp lệ: thiếu client_id.');
  }
  return {
    clientId,
    clientSecret: typeof node.client_secret === 'string' ? node.client_secret.trim() : undefined,
    projectId: typeof node.project_id === 'string' ? node.project_id.trim() : undefined,
  };
}

export class CloudAuthService {
  private readonly db: Database.Database;
  private readonly secretsDir: string;
  private readonly storage: SafeStorageAdapter;
  private readonly fetchImpl: FetchLike;
  private readonly openExternal: (url: string) => Promise<void>;
  private readonly refreshInFlight = new Map<string, Promise<string>>();
  private activeAuthCancel: (() => void) | null = null;

  constructor(options: {
    db: Database.Database;
    userDataDir: string;
    storage?: SafeStorageAdapter;
    fetchImpl?: FetchLike;
    openExternal?: (url: string) => Promise<void>;
  }) {
    this.db = options.db;
    this.secretsDir = path.join(options.userDataDir, 'cloud-secrets');
    this.storage = options.storage ?? defaultElectronSafeStorage;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.openExternal =
      options.openExternal ??
      (async (url: string) => {
        const { shell } = await import('electron');
        await shell.openExternal(url);
      });
  }

  private getClientConfigPath(): string {
    return path.join(this.secretsDir, 'oauth-client.bin');
  }

  private getAccountTokenPath(accountId: string): string {
    const safeId = accountId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.secretsDir, `token-${safeId}.bin`);
  }

  private async writeEncryptedJson(filePath: string, payload: unknown): Promise<void> {
    if (!(await this.storage.isEncryptionAvailable())) {
      throw new Error('Hệ thống mã hóa OS (safeStorage) không khả dụng; từ chối lưu thông tin xác thực.');
    }
    await fs.promises.mkdir(this.secretsDir, { recursive: true });
    const encrypted = await this.storage.encryptString(JSON.stringify(payload));
    const tmp = `${filePath}.tmp`;
    await fs.promises.writeFile(tmp, encrypted);
    await fs.promises.rename(tmp, filePath);
  }

  private async readEncryptedJson<T>(filePath: string): Promise<T | null> {
    if (!fs.existsSync(filePath)) return null;
    if (!(await this.storage.isEncryptionAvailable())) {
      throw new Error('Hệ thống mã hóa OS (safeStorage) không khả dụng.');
    }
    const raw = await fs.promises.readFile(filePath);
    const plain = await this.storage.decryptString(raw);
    return JSON.parse(plain) as T;
  }

  async importClientConfig(rawJson: string): Promise<{ configured: boolean; clientIdPreview: string }> {
    const cfg = parseGoogleOAuthClientJson(rawJson);
    await this.writeEncryptedJson(this.getClientConfigPath(), cfg);
    return {
      configured: true,
      clientIdPreview: `${cfg.clientId.slice(0, 12)}...`,
    };
  }

  async getClientConfig(): Promise<CloudOAuthClientConfig | null> {
    try {
      const custom = await this.readEncryptedJson<CloudOAuthClientConfig>(this.getClientConfigPath());
      if (custom?.clientId) {
        return custom;
      }
    } catch {
      // Fallback to optional build/env-provided app-level public Desktop OAuth client
    }
    const envClientId = process.env.NOT_GOOGLE_OAUTH_CLIENT_ID?.trim();
    if (envClientId) {
      return {
        clientId: envClientId,
        clientSecret: process.env.NOT_GOOGLE_OAUTH_CLIENT_SECRET?.trim() || undefined,
      };
    }
    return null;
  }

  listAccounts(): CloudAccountSummary[] {
    const rows = this.db
      .prepare('SELECT account_id, provider, email, display_name, status, last_error, updated_at FROM cloud_accounts ORDER BY updated_at DESC')
      .all() as Array<{
      account_id: string;
      provider: 'gdrive';
      email: string | null;
      display_name: string | null;
      status: CloudAuthStatus;
      last_error: string | null;
      updated_at: string;
    }>;

    return rows.map((r) => ({
      accountId: r.account_id,
      provider: r.provider,
      email: r.email,
      displayName: r.display_name,
      status: r.status,
      lastError: r.last_error,
      updatedAt: r.updated_at,
    }));
  }

  upsertAccountRecord(input: {
    accountId: string;
    email?: string | null;
    displayName?: string | null;
    status: CloudAuthStatus;
    lastError?: string | null;
  }): CloudAccountSummary {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO cloud_accounts (account_id, provider, email, display_name, status, last_error, created_at, updated_at)
         VALUES (?, 'gdrive', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET
           email = COALESCE(excluded.email, cloud_accounts.email),
           display_name = COALESCE(excluded.display_name, cloud_accounts.display_name),
           status = excluded.status,
           last_error = excluded.last_error,
           updated_at = excluded.updated_at`,
      )
      .run(
        input.accountId,
        input.email ?? null,
        input.displayName ?? null,
        input.status,
        input.lastError ?? null,
        now,
        now,
      );

    return {
      accountId: input.accountId,
      provider: 'gdrive',
      email: input.email ?? null,
      displayName: input.displayName ?? null,
      status: input.status,
      lastError: input.lastError ?? null,
      updatedAt: now,
    };
  }

  async storeTokens(accountId: string, tokens: StoredOAuthTokens): Promise<void> {
    await this.writeEncryptedJson(this.getAccountTokenPath(accountId), tokens);
  }

  async loadTokens(accountId: string): Promise<StoredOAuthTokens | null> {
    return this.readEncryptedJson<StoredOAuthTokens>(this.getAccountTokenPath(accountId));
  }

  cancelOngoingAuthorization(): void {
    if (this.activeAuthCancel) {
      this.activeAuthCancel();
      this.activeAuthCancel = null;
    }
  }

  async startLoopbackAuthorization(options?: { timeoutMs?: number }): Promise<CloudAccountSummary> {
    if (this.activeAuthCancel) {
      throw new Error('Đang có một phiên đăng nhập Google Drive khác đang chờ hoàn tất.');
    }
    const clientCfg = await this.getClientConfig();
    if (!clientCfg) {
      throw new Error('Chưa nhập tệp cấu hình OAuth Client JSON của Google Drive.');
    }

    const { verifier, challenge } = createPkcePair();
    const expectedState = toBase64Url(crypto.randomBytes(24));
    const timeoutMs = options?.timeoutMs ?? 180_000;

    let server: http.Server | null = null;
    let settled = false;

    const codePromise = new Promise<{ code: string; redirectUri: string }>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        this.activeAuthCancel = null;
        if (server) {
          server.close();
          server = null;
        }
      };

      this.activeAuthCancel = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Người dùng đã hủy xác thực Google Drive.'));
      };

      server = http.createServer((req, res) => {
        if (settled) {
          res.writeHead(409, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Phiên xác thực đã hoàn tất trước đó.');
          return;
        }
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        if (url.pathname !== '/oauth2callback') {
          res.writeHead(404);
          res.end();
          return;
        }

        const errParam = url.searchParams.get('error');
        const stateParam = url.searchParams.get('state');
        const codeParam = url.searchParams.get('code');

        if (errParam) {
          settled = true;
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h3>Xác thực bị từ chối. Bạn có thể đóng tab này.</h3>');
          cleanup();
          reject(new Error(`Google OAuth từ chối quyền: ${errParam}`));
          return;
        }
        if (!stateParam || stateParam !== expectedState || !codeParam) {
          settled = true;
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h3>Lỗi kiểm tra state OAuth không khớp.</h3>');
          cleanup();
          reject(new Error('State OAuth không khớp hoặc thiếu mã xác thực.'));
          return;
        }

        const addr = server?.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        settled = true;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h3>Đã kết nối Google Drive cho NỐT thành công. Bạn có thể đóng tab trình duyệt này.</h3>');
        cleanup();
        resolve({ code: codeParam, redirectUri: `http://127.0.0.1:${port}/oauth2callback` });
      });

      server.listen(0, '127.0.0.1', () => {
        const addr = server?.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
        const authUrl = new URL(GOOGLE_OAUTH_AUTH_URL);
        authUrl.searchParams.set('client_id', clientCfg.clientId);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('response_type', 'code');
        authUrl.searchParams.set('scope', `${GOOGLE_DRIVE_READONLY_SCOPE} email profile`);
        authUrl.searchParams.set('state', expectedState);
        authUrl.searchParams.set('code_challenge', challenge);
        authUrl.searchParams.set('code_challenge_method', 'S256');
        authUrl.searchParams.set('access_type', 'offline');
        authUrl.searchParams.set('prompt', 'consent');
        void this.openExternal(authUrl.toString()).catch((err) => {
          if (!settled) {
            settled = true;
            cleanup();
            reject(err);
          }
        });
      });

      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Hết thời gian chờ xác thực Google Drive.'));
      }, timeoutMs);
    });

    const { code, redirectUri } = await codePromise;
    return this.exchangeAuthorizationCode({ code, codeVerifier: verifier, redirectUri });
  }

  async exchangeAuthorizationCode(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<CloudAccountSummary> {
    const clientCfg = await this.getClientConfig();
    if (!clientCfg) {
      throw new Error('Chưa nhập cấu hình OAuth Client.');
    }

    const body = new URLSearchParams({
      code: input.code,
      client_id: clientCfg.clientId,
      redirect_uri: input.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: input.codeVerifier,
    });
    if (clientCfg.clientSecret) {
      body.set('client_secret', clientCfg.clientSecret);
    }

    const resp = await this.fetchImpl(GOOGLE_OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!resp.ok) {
      throw new Error(`Đổi mã xác thực Google thất bại (HTTP ${resp.status}).`);
    }

    const tokenJson = (await resp.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };

    const userInfoResp = await this.fetchImpl('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName,permissionId)', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    let accountId = `gdrive-${crypto.randomUUID().slice(0, 8)}`;
    let email: string | null = null;
    let displayName: string | null = null;
    if (userInfoResp.ok) {
      const about = (await userInfoResp.json()) as {
        user?: { permissionId?: string; emailAddress?: string; displayName?: string };
      };
      if (about.user?.permissionId) accountId = about.user.permissionId;
      email = about.user?.emailAddress ?? null;
      displayName = about.user?.displayName ?? null;
    }

    await this.storeTokens(accountId, {
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token ?? null,
      expiresAtMs: Date.now() + (tokenJson.expires_in ?? 3600) * 1000,
      scope: tokenJson.scope ?? GOOGLE_DRIVE_READONLY_SCOPE,
    });

    return this.upsertAccountRecord({
      accountId,
      email,
      displayName,
      status: 'connected',
      lastError: null,
    });
  }

  /**
   * Single-flight access token resolver: prevents concurrent refresh storms
   * and transitions cleanly to `reauth_required` when refresh token is revoked/expired.
   */
  async getValidAccessToken(accountId: string, forceRefresh = false): Promise<string> {
    const account = this.listAccounts().find((a) => a.accountId === accountId);
    if (!account || account.status === 'disconnected') {
      throw new Error('Tài khoản Google Drive đã ngắt kết nối.');
    }

    const stored = await this.loadTokens(accountId);
    if (!stored) {
      this.upsertAccountRecord({
        accountId,
        status: 'reauth_required',
        lastError: 'Không tìm thấy token đã lưu.',
      });
      throw new Error('Cần đăng nhập lại Google Drive.');
    }

    if (!forceRefresh && stored.accessToken && stored.expiresAtMs - Date.now() > 60_000) {
      return stored.accessToken;
    }

    const existing = this.refreshInFlight.get(accountId);
    if (existing) {
      return existing;
    }

    const refreshPromise = (async () => {
      try {
        if (!stored.refreshToken) {
          this.upsertAccountRecord({
            accountId,
            status: 'reauth_required',
            lastError: 'Thiếu refresh token; cần xác thực lại.',
          });
          throw new Error('Thiếu refresh token; cần đăng nhập lại Google Drive.');
        }

        const clientCfg = await this.getClientConfig();
        if (!clientCfg) {
          throw new Error('Thiếu cấu hình OAuth Client.');
        }

        const body = new URLSearchParams({
          client_id: clientCfg.clientId,
          refresh_token: stored.refreshToken,
          grant_type: 'refresh_token',
        });
        if (clientCfg.clientSecret) {
          body.set('client_secret', clientCfg.clientSecret);
        }

        const resp = await this.fetchImpl(GOOGLE_OAUTH_TOKEN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        });

        if (!resp.ok) {
          if (resp.status === 400 || resp.status === 401) {
            this.upsertAccountRecord({
              accountId,
              status: 'reauth_required',
              lastError: `Token làm mới hết hạn hoặc bị thu hồi (HTTP ${resp.status}).`,
            });
          } else {
            this.upsertAccountRecord({
              accountId,
              status: 'network_unavailable',
              lastError: `Không thể làm mới token (HTTP ${resp.status}).`,
            });
          }
          throw new Error(`Làm mới token thất bại (HTTP ${resp.status}).`);
        }

        const refreshed = (await resp.json()) as {
          access_token: string;
          expires_in?: number;
          scope?: string;
        };

        await this.storeTokens(accountId, {
          accessToken: refreshed.access_token,
          refreshToken: stored.refreshToken,
          expiresAtMs: Date.now() + (refreshed.expires_in ?? 3600) * 1000,
          scope: refreshed.scope ?? stored.scope,
        });

        this.upsertAccountRecord({
          accountId,
          status: 'connected',
          lastError: null,
        });

        return refreshed.access_token;
      } finally {
        this.refreshInFlight.delete(accountId);
      }
    })();

    this.refreshInFlight.set(accountId, refreshPromise);
    return refreshPromise;
  }

  async disconnectAccount(accountId: string, revokeRemote = true): Promise<void> {
    const stored = await this.loadTokens(accountId).catch(() => null);
    if (revokeRemote && stored?.refreshToken) {
      await this.fetchImpl(
        `${GOOGLE_OAUTH_REVOKE_URL}?token=${encodeURIComponent(stored.refreshToken)}`,
        { method: 'POST' },
      ).catch(() => {});
    }
    const tokenPath = this.getAccountTokenPath(accountId);
    if (fs.existsSync(tokenPath)) {
      await fs.promises.unlink(tokenPath).catch(() => {});
    }
    this.upsertAccountRecord({
      accountId,
      status: 'disconnected',
      lastError: null,
    });
  }
}
