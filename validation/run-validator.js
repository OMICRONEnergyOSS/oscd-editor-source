/** Runs one validator; a thrown error becomes a failed outcome, never a rejection. */
export async function runValidator(validate, text, context) {
    try {
        return await validate(text, context);
    }
    catch (error) {
        return {
            status: 'failed',
            reason: error instanceof Error ? error.message : String(error),
        };
    }
}
//# sourceMappingURL=run-validator.js.map