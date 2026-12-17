export interface FindingLocation {
  line: number;
  column?: number;
}

export interface Finding {
  validatorId: string;
  /** `info` is a note about what was not checked; it is not a defect. */
  severity: 'error' | 'warning' | 'info';
  message: string;
  /** Position reported by the validator; not guaranteed to point at the cause. */
  location?: FindingLocation;
  /** The support file the finding was checked against, e.g. an NSD. */
  source?: { nsd: string; docName: string };
  /** Original diagnostic, kept for later enrichment and debugging. */
  raw?: unknown;
}

export type MappingUnavailableReason = 'doctype' | 'mismatch';
