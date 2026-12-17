import type { Finding, MappingUnavailableReason } from './Finding.js';

/** What a validator may read besides the text: the host's documents, e.g. support files such as `2007B4/SCL.xsd`. */
export interface ValidationContext {
  docs: Record<string, XMLDocument>;
}

/** A run that could not complete is `failed`; it says nothing about the document. */
export type ValidationOutcome =
  | {
    status: 'completed';
    findings: Finding[];
    mappingUnavailable?: MappingUnavailableReason;
  }
  | { status: 'failed'; reason: string };

export type Validate = (
  text: string,
  context: ValidationContext,
) => Promise<ValidationOutcome>;

/** Runs one validator; a thrown error becomes a failed outcome, never a rejection. */
export async function runValidator(
  validate: Validate,
  text: string,
  context: ValidationContext,
): Promise<ValidationOutcome> {
  try {
    return await validate(text, context);
  } catch (error) {
    return {
      status: 'failed',
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Aggregate diagnostics without merging findings or losing validator failures. */
export async function runValidators(
  validators: readonly { id: string; run: Validate }[],
  text: string,
  context: ValidationContext,
): Promise<{
  findings: Finding[];
  failures: { validatorId: string; reason: string }[];
}> {
  const outcomes = await Promise.all(
    validators.map(async validator => ({
      validatorId: validator.id,
      outcome: await runValidator(validator.run, text, context),
    })),
  );
  const findings: Finding[] = [];
  const failures: { validatorId: string; reason: string }[] = [];
  const unavailable = new Set<MappingUnavailableReason>();
  outcomes.forEach(({ validatorId, outcome }) => {
    if (outcome.status === 'failed') {
      failures.push({ validatorId, reason: outcome.reason });
    } else {
      findings.push(...outcome.findings);
      if (outcome.mappingUnavailable !== undefined) {
        unavailable.add(outcome.mappingUnavailable);
      }
    }
  });
  if (unavailable.size > 0) {
    const reasons: string[] = [];
    if (unavailable.has('doctype')) {
      reasons.push('the document contains a DOCTYPE');
    }
    if (unavailable.has('mismatch')) {
      reasons.push('the source scan did not match the parsed document');
    }
    findings.push({
      validatorId: 'source-mapping',
      severity: 'info',
      message: `Shared source mapping is unavailable because ${reasons.join(' and ')}. Locations supplied independently by validators are unaffected.`,
    });
  }
  return { findings, failures };
}
