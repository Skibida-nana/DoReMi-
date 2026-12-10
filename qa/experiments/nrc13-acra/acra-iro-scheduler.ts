import fs from 'node:fs/promises';
import path from 'node:path';
import type { IroResourceCoordinator, ScheduledJobHandle } from '../../../src/main/services/resource/iro-resource-coordinator';
import type { PriorityTier } from '../../../src/shared/types/iro-resource';

export interface AcraOfflineJobSpec {
  jobId: string;
  kind: 'convert' | 'analyze';
  speculative?: boolean;
  inputPath: string;
  outputPath?: string;
  authorizedRoots: string[];
  execute: (signal: AbortSignal) => Promise<void>;
}

export interface AcraValidatedPaths {
  realInputPath: string;
  realOutputPath?: string;
}

export async function validateAcraOfflinePaths(
  inputPath: string,
  outputPath: string | undefined,
  authorizedRoots: string[],
): Promise<AcraValidatedPaths> {
  if (/^(https?|lossless-media):/i.test(inputPath)) {
    throw new Error('ACRA_REMOTE_STREAM_UNSUPPORTED: Offline tools accept authorized local files only.');
  }
  const realInputPath = await fs.realpath(path.resolve(inputPath));
  const resolvedRoots = await Promise.all(authorizedRoots.map((root) => fs.realpath(path.resolve(root))));
  const inputAuthorized = resolvedRoots.some((root) => {
    const rel = path.relative(root, realInputPath);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });
  if (!inputAuthorized) {
    throw new Error(`ACRA_UNAUTHORIZED_INPUT: ${inputPath} is outside authorized local roots.`);
  }

  if (!outputPath) {
    return { realInputPath };
  }

  const resolvedOutput = path.resolve(outputPath);
  const outputParentReal = await fs.realpath(path.dirname(resolvedOutput));
  const outputInRoot = resolvedRoots.some((root) => {
    const rel = path.relative(root, outputParentReal);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });
  if (!outputInRoot) {
    throw new Error(`ACRA_UNAUTHORIZED_OUTPUT: ${outputPath} is outside authorized local roots.`);
  }

  const realOutputCandidate = path.join(outputParentReal, path.basename(resolvedOutput));
  if (realOutputCandidate.toLowerCase() === realInputPath.toLowerCase()) {
    throw new Error('ACRA_SAME_FILE_FORBIDDEN: Output path resolves to the same file as input.');
  }
  return { realInputPath, realOutputPath: realOutputCandidate };
}

export function scheduleAcraOfflineJob(
  coordinator: IroResourceCoordinator,
  spec: AcraOfflineJobSpec,
  allowSpeculativeWork = true,
): { accepted: boolean; reason?: string; handle?: ScheduledJobHandle } {
  const priority: PriorityTier = spec.speculative ? 4 : 3;
  if (spec.speculative && !allowSpeculativeWork) {
    return { accepted: false, reason: 'IRO_ADPO_SPECULATIVE_DEFERRED' };
  }
  const handle = coordinator.scheduleBackgroundJob(
    `acra:${spec.kind}:${spec.jobId}`,
    priority,
    async (signal) => {
      await validateAcraOfflinePaths(spec.inputPath, spec.outputPath, spec.authorizedRoots);
      signal.throwIfAborted();
      await spec.execute(signal);
    },
  );
  return { accepted: true, handle };
}
