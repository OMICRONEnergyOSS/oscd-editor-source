import { checkTypeReferences, checkTypes } from './nsd-validation-engine.js';
import { planNamespaces } from './nsd-planner.js';
import { buildNsdRegistry } from './nsd-registry.js';
import { resolveNsdSet } from './nsd-resolver.js';
import { locateElements } from '../dom-to-source-mapper.js';

import type { TemplateIssue } from './nsd-validation-engine.js';
import type {
  ValidationContext,
  ValidationOutcome,
} from '../run-validator.js';
import type { Finding } from '../Finding.js';

export const TEMPLATE_VALIDATOR_ID = 'template';

/**
 * Validates the DataTypeTemplates of the given text against the NSD files in
 * the host's `docs`, each LN's types against the NSD of its own namespace.
 */
export async function validateTemplate(
  text: string,
  { docs }: ValidationContext,
): Promise<ValidationOutcome> {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror') !== null) {
    return {
      status: 'failed',
      reason:
        'The text is not well-formed XML; fix it or run schema validation.',
    };
  }

  if (doc.querySelector('DataTypeTemplates') === null) {
    return { status: 'completed', findings: [] };
  }

  const registry = buildNsdRegistry(docs);
  const plan = planNamespaces(doc, registry);
  const notes = new Set<string>([...registry.notes, ...plan.notes]);
  const checked: { issue: TemplateIssue; source?: Finding['source'] }[] = [];

  plan.groups.forEach((group) => {
    const resolution = resolveNsdSet(registry, group.namespace);
    resolution.notes.forEach(note => notes.add(note));

    if (resolution.set === undefined) {
      return;
    }

    const source = {
      nsd: group.namespace,
      docName: resolution.set.chain[0].docName,
    };
    checkTypes(group, resolution.set).forEach(issue =>
      checked.push({ issue, source }),
    );
  });
  checkTypeReferences(doc).forEach(issue => checked.push({ issue }));

  const locations = locateElements(text, doc);
  const findings: Finding[] = checked.map(({ issue, source }) => {
    const location =
      locations.status === 'mapped'
        ? locations.locations.get(issue.element)
        : undefined;

    return {
      validatorId: TEMPLATE_VALIDATOR_ID,
      severity: 'error',
      message: `${issue.title} (${issue.detail})`,
      ...(location ? { location } : {}),
      ...(source ? { source } : {}),
      raw: { title: issue.title, detail: issue.detail },
    };
  });
  findings.sort(
    (a, b) =>
      (a.location?.line ?? 0) - (b.location?.line ?? 0) ||
      (a.location?.column ?? 0) - (b.location?.column ?? 0),
  );

  notes.forEach(note =>
    findings.push({
      validatorId: TEMPLATE_VALIDATOR_ID,
      severity: 'info',
      message: note,
    }),
  );

  return {
    status: 'completed',
    findings,
    ...(locations.status === 'unavailable'
      ? { mappingUnavailable: locations.reason }
      : {}),
  };
}
