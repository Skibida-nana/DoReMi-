export type CandidateFeatureGateId = 'remoteInternet' | 'googleDrive' | 'recap';
export type ExperimentalFeatureGateId = 'momentsMvp' | 'adaptiveLibraryMvp';

export interface CandidateFeatureGates {
  remoteInternet: boolean;
  googleDrive: boolean;
  recap: boolean;
  momentsMvp: boolean;
  adaptiveLibraryMvp: boolean;
}

export interface ExperimentalFeatureGates {
  momentsMvp: boolean;
  adaptiveLibraryMvp: boolean;
}

const UAT_EXPERIMENTAL_STORAGE_KEY = 'not_uat_experimental_gates_v1';
let inMemoryUatOverrides: Partial<ExperimentalFeatureGates> | null = null;

function readBrowserUatOverrides(): Partial<ExperimentalFeatureGates> {
  if (inMemoryUatOverrides) {
    return inMemoryUatOverrides;
  }
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(UAT_EXPERIMENTAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ExperimentalFeatureGates>;
        return {
          momentsMvp: parsed.momentsMvp === true,
          adaptiveLibraryMvp: parsed.adaptiveLibraryMvp === true,
        };
      }
    } catch {
      // Ignore storage errors
    }
  }
  return {};
}

export function setExperimentalUatGateOverride(
  patch: Partial<ExperimentalFeatureGates> | null,
): ExperimentalFeatureGates {
  if (patch === null) {
    inMemoryUatOverrides = null;
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.removeItem(UAT_EXPERIMENTAL_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
  } else {
    const cur = getExperimentalFeatureGates();
    const next: ExperimentalFeatureGates = {
      momentsMvp: patch.momentsMvp ?? cur.momentsMvp,
      adaptiveLibraryMvp: patch.adaptiveLibraryMvp ?? cur.adaptiveLibraryMvp,
    };
    inMemoryUatOverrides = next;
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.setItem(UAT_EXPERIMENTAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }
  }
  return getExperimentalFeatureGates();
}

export function getExperimentalFeatureGates(
  env: Record<string, string | undefined> = typeof process !== 'undefined' && process.env ? process.env : {},
): ExperimentalFeatureGates {
  const overrides = readBrowserUatOverrides();
  const momentsMvp =
    overrides.momentsMvp ?? env.NOT_ENABLE_MOMENTS_MVP === '1';
  const adaptiveLibraryMvp =
    overrides.adaptiveLibraryMvp ?? env.NOT_ENABLE_ADAPTIVE_LIBRARY_MVP === '1';
  return {
    momentsMvp: Boolean(momentsMvp),
    adaptiveLibraryMvp: Boolean(adaptiveLibraryMvp),
  };
}

export function assertExperimentalFeatureEnabled(
  feature: ExperimentalFeatureGateId,
  env: Record<string, string | undefined> = typeof process !== 'undefined' && process.env ? process.env : {},
): void {
  const gates = getExperimentalFeatureGates(env);
  if (!gates[feature]) {
    throw new Error(`FEATURE_DISABLED: ${feature}`);
  }
}

export function isCandidateFeatureFreezeEnabled(
  env: Record<string, string | undefined> = typeof process !== 'undefined' && process.env ? process.env : {},
): boolean {
  return env.NOT_CANDIDATE_FEATURE_FREEZE === '1';
}

export function getCandidateFeatureGates(
  env: Record<string, string | undefined> = typeof process !== 'undefined' && process.env ? process.env : {},
): CandidateFeatureGates {
  const frozen = isCandidateFeatureFreezeEnabled(env);
  const exp = getExperimentalFeatureGates(env);
  return {
    remoteInternet: !frozen,
    googleDrive: !frozen,
    recap: !frozen,
    momentsMvp: exp.momentsMvp,
    adaptiveLibraryMvp: exp.adaptiveLibraryMvp,
  };
}

export function assertCandidateFeatureEnabled(
  feature: CandidateFeatureGateId,
  env: Record<string, string | undefined> = typeof process !== 'undefined' && process.env ? process.env : {},
): void {
  const gates = getCandidateFeatureGates(env);
  if (!gates[feature]) {
    throw new Error(`FEATURE_GATED_IN_CANDIDATE: ${feature}`);
  }
}
