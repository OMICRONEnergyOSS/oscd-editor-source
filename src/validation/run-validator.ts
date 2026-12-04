import type { Finding } from '../validation-report.js';

/** What a validator may read besides the text: the host's documents, e.g. support files such as `2007B4/SCL.xsd`. */
export interface ValidationContext {
  docs: Record<string, XMLDocument>;
}

/** A run that could not complete is `failed`; it says nothing about the document. */
export type ValidationOutcome =
  | { status: 'completed'; findings: Finding[] }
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
