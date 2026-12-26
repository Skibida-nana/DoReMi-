export type CandidateFeatureGateId = 'remoteInternet' | 'googleDrive' | 'recap';

export interface CandidateFeatureGates {
  remoteInternet: boolean;
  googleDrive: boolean;
  recap: boolean;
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
  return {
    remoteInternet: !frozen,
    googleDrive: !frozen,
    recap: !frozen,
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
