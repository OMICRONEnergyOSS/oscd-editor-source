import type { ValidationContext, ValidationOutcome } from '../run-validator.js';
export declare const TEMPLATE_VALIDATOR_ID = "template";
/**
 * Validates the DataTypeTemplates of the given text against the NSD files in
 * the host's `docs`, each LN's types against the NSD of its own namespace.
 */
export declare function validateTemplate(text: string, { docs }: ValidationContext): Promise<ValidationOutcome>;
