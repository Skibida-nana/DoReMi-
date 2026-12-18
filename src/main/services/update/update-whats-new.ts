import fs from 'node:fs';
import path from 'node:path';
import { findBundledReleaseNotes } from '../../../shared/release-notes/v1.2.0-notes';
import type {
  UpdateReleaseNotes,
  UpdateWhatsNewAnnouncement,
} from '../../../shared/types/update';
import {
  isNewerVersion,
  sanitizeReleaseNotesHtml,
  validateTrustedUpdateUrl,
} from './update-policy';

const ANNOUNCEMENTS_FILE = 'update-announcements.json';

interface PendingUpgradeRecord {
  fromVersion: string;
  toVersion: string;
  releaseDate: string | null;
  notesSnapshot: string | null;
  sourceUrl: string | null;
  recordedAt: string;
}

interface PersistedAnnouncementLedger {
  lastKnownRunningVersion: string | null;
  acknowledgedVersion: string | null;
  pendingUpgrade: PendingUpgradeRecord | null;
}

const DEFAULT_LEDGER: PersistedAnnouncementLedger = {
  lastKnownRunningVersion: null,
  acknowledgedVersion: null,
  pendingUpgrade: null,
};

function parseSnapshotBullets(rawText: string | null): {
  features: string[];
  improvements: string[];
  fixes: string[];
  fallbackText: string | null;
} {
  if (!rawText) {
    return { features: [], improvements: [], fixes: [], fallbackText: null };
  }
  const cleaned = sanitizeReleaseNotesHtml(rawText)
    .replace(/<[^>]+>/g, '')
    .trim();
  if (!cleaned) {
    return { features: [], improvements: [], fixes: [], fallbackText: null };
  }
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•]\s*/, '').trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  return {
    features: [],
    improvements: lines.slice(0, 8),
    fixes: [],
    fallbackText: lines.length === 0 ? cleaned : null,
  };
}

export class UpdateWhatsNewService {
  private readonly ledgerPath: string;
  private ledger: PersistedAnnouncementLedger;
  private activeAnnouncement: UpdateWhatsNewAnnouncement | null = null;

  constructor(private readonly userDataDir: string) {
    this.ledgerPath = path.join(userDataDir, ANNOUNCEMENTS_FILE);
    this.ledger = this.loadLedger();
  }

  private loadLedger(): PersistedAnnouncementLedger {
    try {
      if (!fs.existsSync(this.ledgerPath)) {
        return { ...DEFAULT_LEDGER };
      }
      const raw = JSON.parse(fs.readFileSync(this.ledgerPath, 'utf8')) as Partial<PersistedAnnouncementLedger>;
      return {
        lastKnownRunningVersion:
          typeof raw.lastKnownRunningVersion === 'string' ? raw.lastKnownRunningVersion : null,
        acknowledgedVersion:
          typeof raw.acknowledgedVersion === 'string' ? raw.acknowledgedVersion : null,
        pendingUpgrade: raw.pendingUpgrade ?? null,
      };
    } catch {
      return { ...DEFAULT_LEDGER };
    }
  }

  private saveLedger(): void {
    try {
      fs.mkdirSync(this.userDataDir, { recursive: true });
      const tmp = `${this.ledgerPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.ledger, null, 2), 'utf8');
      fs.renameSync(tmp, this.ledgerPath);
    } catch {
      // Non-fatal
    }
  }

  private buildAnnouncement(
    version: string,
    previousVersion: string | null,
    options: {
      releaseDate?: string | null;
      notesSnapshot?: string | null;
      sourceUrl?: string | null;
      manualOpen: boolean;
    },
  ): UpdateWhatsNewAnnouncement {
    const bundled = findBundledReleaseNotes(version);
    const safeUrlRaw = options.sourceUrl ?? bundled?.releasePageUrl ?? null;
    const safeUrlCheck = safeUrlRaw ? validateTrustedUpdateUrl(safeUrlRaw) : null;
    const releasePageUrl = safeUrlCheck?.ok ? safeUrlCheck.url.toString() : null;

    if (bundled) {
      return {
        version,
        previousVersion,
        releaseDate: options.releaseDate ?? bundled.releaseDate,
        title: `NỐT v${version} — Có gì mới`,
        groups: {
          features: [...bundled.groups.features],
          improvements: [...bundled.groups.improvements],
          fixes: [...bundled.groups.fixes],
        },
        fallbackText: null,
        releasePageUrl,
        manualOpen: options.manualOpen,
      };
    }

    const parsed = parseSnapshotBullets(options.notesSnapshot ?? null);
    const hasBullets =
      parsed.features.length > 0 ||
      parsed.improvements.length > 0 ||
      parsed.fixes.length > 0;

    return {
      version,
      previousVersion,
      releaseDate: options.releaseDate ?? null,
      title: `NỐT v${version} — Có gì mới`,
      groups: {
        features: parsed.features,
        improvements: parsed.improvements,
        fixes: parsed.fixes,
      },
      fallbackText: hasBullets
        ? null
        : parsed.fallbackText ?? `NỐT đã được cập nhật thành công lên phiên bản v${version}.`,
      releasePageUrl,
      manualOpen: options.manualOpen,
    };
  }

  public recordPendingUpgrade(
    fromVersion: string,
    toVersion: string,
    releaseNotes: UpdateReleaseNotes | null,
  ): void {
    this.ledger.pendingUpgrade = {
      fromVersion,
      toVersion,
      releaseDate: releaseNotes?.releaseDate ?? null,
      notesSnapshot: releaseNotes?.markdown ?? null,
      sourceUrl: releaseNotes?.sourceUrl ?? null,
      recordedAt: new Date().toISOString(),
    };
    this.saveLedger();
  }

  public evaluateOnStartup(
    currentVersion: string,
    options?: { skipAnnouncement?: boolean },
  ): UpdateWhatsNewAnnouncement | null {
    if (options?.skipAnnouncement) {
      return null;
    }

    const pending = this.ledger.pendingUpgrade;
    const prevKnown = this.ledger.lastKnownRunningVersion;

    // 1. Fresh install with no prior version history: initialize ledger silently
    if (prevKnown == null && pending == null) {
      this.ledger.lastKnownRunningVersion = currentVersion;
      this.saveLedger();
      this.activeAnnouncement = null;
      return null;
    }

    // 2. Pending in-app upgrade completed successfully
    if (pending && pending.toVersion === currentVersion) {
      const upgraded = isNewerVersion(currentVersion, pending.fromVersion);
      this.ledger.pendingUpgrade = null;
      this.ledger.lastKnownRunningVersion = currentVersion;
      if (upgraded && this.ledger.acknowledgedVersion !== currentVersion) {
        this.activeAnnouncement = this.buildAnnouncement(currentVersion, pending.fromVersion, {
          releaseDate: pending.releaseDate,
          notesSnapshot: pending.notesSnapshot,
          sourceUrl: pending.sourceUrl,
          manualOpen: false,
        });
      } else {
        this.activeAnnouncement = null;
      }
      this.saveLedger();
      return this.activeAnnouncement;
    }

    // 3. Pending upgrade failed, cancelled, or rolled back
    if (pending) {
      this.ledger.pendingUpgrade = null;
      this.ledger.lastKnownRunningVersion = currentVersion;
      this.saveLedger();
      this.activeAnnouncement = null;
      return null;
    }

    // 4. Manual NSIS upgrade (no pending record, but running version > lastKnownRunningVersion)
    if (prevKnown != null && isNewerVersion(currentVersion, prevKnown)) {
      this.ledger.lastKnownRunningVersion = currentVersion;
      if (this.ledger.acknowledgedVersion !== currentVersion) {
        this.activeAnnouncement = this.buildAnnouncement(currentVersion, prevKnown, {
          manualOpen: false,
        });
      } else {
        this.activeAnnouncement = null;
      }
      this.saveLedger();
      return this.activeAnnouncement;
    }

    // 5. Same version or downgrade/rollback: never announce
    if (prevKnown !== currentVersion) {
      this.ledger.lastKnownRunningVersion = currentVersion;
      this.saveLedger();
    }
    this.activeAnnouncement = null;
    return null;
  }

  public getActive(): UpdateWhatsNewAnnouncement | null {
    return this.activeAnnouncement;
  }

  public acknowledge(version?: string): void {
    const target = version ?? this.activeAnnouncement?.version ?? this.ledger.lastKnownRunningVersion;
    if (target) {
      this.ledger.acknowledgedVersion = target;
    }
    this.activeAnnouncement = null;
    this.saveLedger();
  }

  public openManual(currentVersion: string): UpdateWhatsNewAnnouncement {
    this.activeAnnouncement = this.buildAnnouncement(currentVersion, null, {
      manualOpen: true,
    });
    return this.activeAnnouncement;
  }
}
