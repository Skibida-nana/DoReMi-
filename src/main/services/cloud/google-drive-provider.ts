import crypto from 'node:crypto';
import type {
  CloudDriveChangesPage,
  CloudDriveFileItem,
  CloudProviderAdapter,
} from '../../../shared/contracts/cloud-drive';
import type { CloudAuthService, FetchLike } from './cloud-auth-service';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';

export class RealGoogleDriveProvider implements CloudProviderAdapter {
  private readonly auth: CloudAuthService;
  private readonly fetchImpl: FetchLike;

  constructor(options: { auth: CloudAuthService; fetchImpl?: FetchLike }) {
    this.auth = options.auth;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async authorizedFetch(
    accountId: string,
    url: string,
    init?: RequestInit,
  ): Promise<Response> {
    let token = await this.auth.getValidAccessToken(accountId, false);
    let resp = await this.fetchImpl(url, {
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (resp.status === 401) {
      token = await this.auth.getValidAccessToken(accountId, true);
      resp = await this.fetchImpl(url, {
        ...init,
        headers: {
          ...(init?.headers ?? {}),
          Authorization: `Bearer ${token}`,
        },
      });
    }
    return resp;
  }

  async listFolderChildren(
    accountId: string,
    folderId: string,
    pageToken?: string,
  ): Promise<{ files: CloudDriveFileItem[]; nextPageToken?: string }> {
    const safeFolder = folderId.replace(/'/g, "\\'");
    const url = new URL(`${DRIVE_API_BASE}/files`);
    url.searchParams.set('q', `'${safeFolder}' in parents and trashed = false`);
    url.searchParams.set(
      'fields',
      'nextPageToken,files(id,name,mimeType,parents,size,md5Checksum,headRevisionId,trashed,shortcutDetails(targetId,targetMimeType))',
    );
    url.searchParams.set('pageSize', '200');
    url.searchParams.set('supportsAllDrives', 'false');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const resp = await this.authorizedFetch(accountId, url.toString());
    if (!resp.ok) {
      throw new Error(`Google Drive files.list thất bại (HTTP ${resp.status}).`);
    }
    const data = (await resp.json()) as {
      nextPageToken?: string;
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        parents?: string[];
        size?: string;
        md5Checksum?: string;
        headRevisionId?: string;
        trashed?: boolean;
        shortcutDetails?: { targetId?: string; targetMimeType?: string };
      }>;
    };

    return {
      nextPageToken: data.nextPageToken,
      files: (data.files ?? []).map((f) => ({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        parents: f.parents,
        sizeBytes: f.size ? Number(f.size) : null,
        md5Checksum: f.md5Checksum ?? null,
        headRevisionId: f.headRevisionId ?? null,
        trashed: Boolean(f.trashed),
        shortcutTargetId: f.shortcutDetails?.targetId ?? null,
        shortcutTargetMimeType: f.shortcutDetails?.targetMimeType ?? null,
      })),
    };
  }

  async getFileMetadata(accountId: string, fileId: string): Promise<CloudDriveFileItem> {
    const url = new URL(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`);
    url.searchParams.set(
      'fields',
      'id,name,mimeType,parents,size,md5Checksum,headRevisionId,trashed,shortcutDetails(targetId,targetMimeType)',
    );
    const resp = await this.authorizedFetch(accountId, url.toString());
    if (!resp.ok) {
      throw new Error(`Google Drive files.get thất bại (HTTP ${resp.status}).`);
    }
    const f = (await resp.json()) as {
      id: string;
      name: string;
      mimeType: string;
      parents?: string[];
      size?: string;
      md5Checksum?: string;
      headRevisionId?: string;
      trashed?: boolean;
      shortcutDetails?: { targetId?: string; targetMimeType?: string };
    };
    return {
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      parents: f.parents,
      sizeBytes: f.size ? Number(f.size) : null,
      md5Checksum: f.md5Checksum ?? null,
      headRevisionId: f.headRevisionId ?? null,
      trashed: Boolean(f.trashed),
      shortcutTargetId: f.shortcutDetails?.targetId ?? null,
      shortcutTargetMimeType: f.shortcutDetails?.targetMimeType ?? null,
    };
  }

  async getChangesStartPageToken(accountId: string): Promise<string> {
    const resp = await this.authorizedFetch(
      accountId,
      `${DRIVE_API_BASE}/changes/startPageToken`,
    );
    if (!resp.ok) {
      throw new Error(`Google Drive changes.getStartPageToken thất bại (HTTP ${resp.status}).`);
    }
    const data = (await resp.json()) as { startPageToken: string };
    return data.startPageToken;
  }

  async listChanges(accountId: string, pageToken: string): Promise<CloudDriveChangesPage> {
    const url = new URL(`${DRIVE_API_BASE}/changes`);
    url.searchParams.set('pageToken', pageToken);
    url.searchParams.set(
      'fields',
      'nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,mimeType,parents,size,md5Checksum,headRevisionId,trashed))',
    );
    const resp = await this.authorizedFetch(accountId, url.toString());
    if (!resp.ok) {
      const err = new Error(`Google Drive changes.list thất bại (HTTP ${resp.status}).`) as Error & {
        status?: number;
      };
      err.status = resp.status;
      throw err;
    }
    const data = (await resp.json()) as {
      nextPageToken?: string;
      newStartPageToken?: string;
      changes?: Array<{
        fileId: string;
        removed?: boolean;
        file?: {
          id: string;
          name: string;
          mimeType: string;
          parents?: string[];
          size?: string;
          md5Checksum?: string;
          headRevisionId?: string;
          trashed?: boolean;
        };
      }>;
    };
    return {
      nextPageToken: data.nextPageToken,
      newStartPageToken: data.newStartPageToken,
      changes: (data.changes ?? []).map((c) => ({
        fileId: c.fileId,
        removed: Boolean(c.removed),
        file: c.file
          ? {
              id: c.file.id,
              name: c.file.name,
              mimeType: c.file.mimeType,
              parents: c.file.parents,
              sizeBytes: c.file.size ? Number(c.file.size) : null,
              md5Checksum: c.file.md5Checksum ?? null,
              headRevisionId: c.file.headRevisionId ?? null,
              trashed: Boolean(c.file.trashed),
            }
          : null,
      })),
    };
  }

  async fetchMediaRange(
    accountId: string,
    fileId: string,
    rangeHeader?: string,
    signal?: AbortSignal,
  ): Promise<{
    status: number;
    headers: Record<string, string>;
    body: ReadableStream<Uint8Array> | Buffer;
  }> {
    const url = `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`;
    const headers: Record<string, string> = {};
    if (rangeHeader) {
      headers.Range = rangeHeader;
    }
    const resp = await this.authorizedFetch(accountId, url, { headers, signal });
    const outHeaders: Record<string, string> = {};
    resp.headers.forEach((v, k) => {
      outHeaders[k.toLowerCase()] = v;
    });
    if (!resp.body) {
      const buf = Buffer.from(await resp.arrayBuffer());
      return { status: resp.status, headers: outHeaders, body: buf };
    }
    return { status: resp.status, headers: outHeaders, body: resp.body };
  }
}

/**
 * Isolated deterministic Mock Google Drive Provider (`MOCK_PROVIDER_VERIFIED`)
 * for offline automated testing and packaged cloud smoke checks.
 */
export class MockGoogleDriveProvider implements CloudProviderAdapter {
  private readonly folders = new Map<string, CloudDriveFileItem[]>();
  private readonly files = new Map<string, { meta: CloudDriveFileItem; data: Buffer }>();
  private changeTokenCounter = 1;
  private pendingChanges: CloudDriveChangesPage['changes'] = [];

  seedFolder(folderId: string, children: CloudDriveFileItem[]): void {
    this.folders.set(folderId, children);
  }

  seedAudioFile(input: {
    id: string;
    name: string;
    mimeType: string;
    parents: string[];
    bytes: Buffer;
    revisionId?: string;
  }): void {
    const md5 = crypto.createHash('md5').update(input.bytes).digest('hex');
    const meta: CloudDriveFileItem = {
      id: input.id,
      name: input.name,
      mimeType: input.mimeType,
      parents: input.parents,
      sizeBytes: input.bytes.length,
      md5Checksum: md5,
      headRevisionId: input.revisionId ?? 'rev-1',
      trashed: false,
    };
    this.files.set(input.id, { meta, data: input.bytes });
    for (const parent of input.parents) {
      const list = this.folders.get(parent) ?? [];
      const idx = list.findIndex((item) => item.id === input.id);
      if (idx >= 0) list[idx] = meta;
      else list.push(meta);
      this.folders.set(parent, list);
    }
  }

  pushChange(change: CloudDriveChangesPage['changes'][number]): void {
    this.pendingChanges.push(change);
  }

  async listFolderChildren(_accountId: string, folderId: string): Promise<{ files: CloudDriveFileItem[] }> {
    return { files: this.folders.get(folderId) ?? [] };
  }

  async getFileMetadata(_accountId: string, fileId: string): Promise<CloudDriveFileItem> {
    const entry = this.files.get(fileId);
    if (!entry) throw new Error(`Mock file not found: ${fileId}`);
    return entry.meta;
  }

  async getChangesStartPageToken(): Promise<string> {
    return String(this.changeTokenCounter);
  }

  async listChanges(): Promise<CloudDriveChangesPage> {
    const changes = [...this.pendingChanges];
    this.pendingChanges = [];
    this.changeTokenCounter += 1;
    return {
      changes,
      newStartPageToken: String(this.changeTokenCounter),
    };
  }

  async fetchMediaRange(
    _accountId: string,
    fileId: string,
    rangeHeader?: string,
  ): Promise<{ status: number; headers: Record<string, string>; body: Buffer }> {
    const entry = this.files.get(fileId);
    if (!entry) {
      return { status: 404, headers: {}, body: Buffer.alloc(0) };
    }
    const total = entry.data.length;
    if (!rangeHeader) {
      return {
        status: 200,
        headers: {
          'content-type': entry.meta.mimeType,
          'content-length': String(total),
          'accept-ranges': 'bytes',
        },
        body: entry.data,
      };
    }

    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      return {
        status: 416,
        headers: { 'content-range': `bytes */${total}` },
        body: Buffer.alloc(0),
      };
    }
    let start = match[1] ? Number(match[1]) : 0;
    let end = match[2] ? Number(match[2]) : total - 1;
    if (!match[1] && match[2]) {
      const suffix = Number(match[2]);
      start = Math.max(0, total - suffix);
      end = total - 1;
    }
    if (start >= total || end < start) {
      return {
        status: 416,
        headers: { 'content-range': `bytes */${total}` },
        body: Buffer.alloc(0),
      };
    }
    end = Math.min(end, total - 1);
    const slice = entry.data.subarray(start, end + 1);
    return {
      status: 206,
      headers: {
        'content-type': entry.meta.mimeType,
        'content-length': String(slice.length),
        'content-range': `bytes ${start}-${end}/${total}`,
        'accept-ranges': 'bytes',
      },
      body: slice,
    };
  }
}
