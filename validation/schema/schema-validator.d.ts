import type { ValidationContext, ValidationOutcome } from '../run-validator.js';
export declare const SCHEMA_VALIDATOR_ID = "schema";
export declare function validateSchema(xml: string, { docs }: ValidationContext): Promise<ValidationOutcome>;
