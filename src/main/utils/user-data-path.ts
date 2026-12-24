import fs from 'node:fs';
import path from 'node:path';

export const APP_DISPLAY_NAME = 'NỐT';
export const LEGACY_PACKAGED_USER_DATA_DIR = 'Lossless Player';
export const LEGACY_DEV_USER_DATA_DIR = 'lossless-player';
export const ECU_DEV_USER_DATA_DIR = 'NOT-ECU-Dev';
export const ECU_QA_USER_DATA_DIR = 'NOT-ECU-QA';
export const HOST_V2_UAT_USER_DATA_DIR = 'NOT-Host-v2-UAT';

export interface ResolveUserDataPathInput {
  isPackaged: boolean;
  appDataPath: string;
  currentUserDataPath: string;
}

export interface ResolveUserDataPathResult {
  targetUserDataPath: string;
  shouldOverride: boolean;
  reason: string;
}

export interface ResolveEcuUserDataInput {
  mode: 'dev' | 'qa' | 'host-v2-uat';
  appDataPath: string;
  explicitOverridePath?: string | null;
}

export interface ResolveEcuUserDataResult {
  targetUserDataPath: string;
  resolvedRealPath: string;
  mode: 'dev' | 'qa' | 'host-v2-uat';
  reason: string;
}

function normalizeForComparison(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function resolveExistingAncestorRealPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  const missingSegments: string[] = [];
  let cursor = resolved;
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return resolved;
    }
    missingSegments.unshift(path.basename(cursor));
    cursor = parent;
  }
  const realBase = fs.realpathSync(cursor);
  return path.join(realBase, ...missingSegments);
}

/**
 * Validates that a candidate userData path does not collide (case-insensitively,
 * via normalization, or via symlink/junction realpath) with protected Stable userData.
 * Fails closed by throwing an Error on any collision or invalid path.
 */
export function assertIsolatedFromStableUserData(
  candidatePath: string,
  appDataPath: string,
): string {
  if (!candidatePath || typeof candidatePath !== 'string' || !candidatePath.trim()) {
    throw new Error('ECU userData isolation failed: candidate path is empty.');
  }
  if (!path.isAbsolute(candidatePath)) {
    throw new Error(`ECU userData isolation failed: path must be absolute (${candidatePath}).`);
  }

  const normalizedCandidate = normalizeForComparison(candidatePath);
  const realCandidate = normalizeForComparison(resolveExistingAncestorRealPath(candidatePath));
  const stableDirs = [LEGACY_PACKAGED_USER_DATA_DIR, LEGACY_DEV_USER_DATA_DIR];
  for (const protectedName of stableDirs) {
    const protectedPath = path.join(appDataPath, protectedName);
    const normalizedProtected = normalizeForComparison(protectedPath);
    const protectedPrefix = normalizedProtected.endsWith(path.sep)
      ? normalizedProtected
      : `${normalizedProtected}${path.sep}`;
    if (
      normalizedCandidate === normalizedProtected ||
      normalizedCandidate.startsWith(protectedPrefix)
    ) {
      throw new Error(
        `ECU userData isolation failed: path "${candidatePath}" collides with or is inside protected "${protectedPath}".`,
      );
    }
    const realProtected = normalizeForComparison(resolveExistingAncestorRealPath(protectedPath));
    const realProtectedPrefix = realProtected.endsWith(path.sep)
      ? realProtected
      : `${realProtected}${path.sep}`;
    if (realCandidate === realProtected || realCandidate.startsWith(realProtectedPrefix)) {
      throw new Error(
        `ECU userData isolation failed: resolved realpath of "${candidatePath}" collides with or is inside protected "${protectedPath}".`,
      );
    }
  }

  const stat = fs.lstatSync(path.resolve(candidatePath), { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) {
    const realTarget = normalizeForComparison(fs.realpathSync(path.resolve(candidatePath)));
    const realStable = normalizeForComparison(
      resolveExistingAncestorRealPath(path.join(appDataPath, LEGACY_PACKAGED_USER_DATA_DIR)),
    );
    if (realTarget === realStable) {
      throw new Error('ECU userData isolation failed: symlink points to protected Stable userData.');
    }
  }

  return resolveExistingAncestorRealPath(candidatePath);
}

/**
 * Resolves an isolated userData directory for ECU development (`NOT-ECU-Dev`)
 * or ECU packaged QA (`NOT-ECU-QA`), or validates `NOT_ECU_USER_DATA` override.
 */
export function resolveEcuIsolatedUserDataPath(
  input: ResolveEcuUserDataInput,
): ResolveEcuUserDataResult {
  const defaultDir =
    input.mode === 'host-v2-uat'
      ? HOST_V2_UAT_USER_DATA_DIR
      : input.mode === 'qa'
        ? ECU_QA_USER_DATA_DIR
        : ECU_DEV_USER_DATA_DIR;
  const candidate =
    input.explicitOverridePath && input.explicitOverridePath.trim().length > 0
      ? path.resolve(input.explicitOverridePath.trim())
      : path.join(input.appDataPath, defaultDir);

  const resolvedRealPath = assertIsolatedFromStableUserData(candidate, input.appDataPath);
  return {
    targetUserDataPath: path.resolve(candidate),
    resolvedRealPath,
    mode: input.mode,
    reason: input.explicitOverridePath
      ? `Using validated NOT_ECU_USER_DATA override (${resolvedRealPath}).`
      : `Isolated ECU ${input.mode.toUpperCase()} profile (${defaultDir}).`,
  };
}

/**
 * Ensures renaming the packaged display/product name to "DoReMi" never changes
 * Electron's userData directory away from the existing SQLite database and
 * Chromium localStorage directory.
 *
 * - Development runs (`npm run dev`, isPackaged = false) keep their existing
 *   package-name directory (`%APPDATA%\lossless-player`).
 * - Packaged Windows builds (`isPackaged = true`) stay pinned to the legacy
 *   `%APPDATA%\Lossless Player` directory so library.db, playlists, favorites,
 *   queue, listening history, and settings remain intact without creating an
 *   empty `%APPDATA%\DoReMi` folder.
 */
export function resolveSafeUserDataPath(
  input: ResolveUserDataPathInput,
): ResolveUserDataPathResult {
  if (!input.isPackaged) {
    return {
      targetUserDataPath: input.currentUserDataPath,
      shouldOverride: false,
      reason: 'Development mode preserves existing package-name userData path.',
    };
  }

  const legacyPath = path.join(input.appDataPath, LEGACY_PACKAGED_USER_DATA_DIR);
  const normalizedCurrent = path.resolve(input.currentUserDataPath).toLowerCase();
  const normalizedLegacy = path.resolve(legacyPath).toLowerCase();

  if (normalizedCurrent === normalizedLegacy) {
    return {
      targetUserDataPath: legacyPath,
      shouldOverride: false,
      reason: 'Packaged userData already points to legacy Lossless Player directory.',
    };
  }

  return {
    targetUserDataPath: legacyPath,
    shouldOverride: true,
    reason:
      'Pinned packaged userData to legacy Lossless Player directory to preserve SQLite library and settings after rename to DoReMi.',
  };
}
