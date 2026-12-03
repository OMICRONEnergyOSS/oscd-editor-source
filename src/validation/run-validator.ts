import type { ValidationContext, ValidationOutcome } from './types.js';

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
