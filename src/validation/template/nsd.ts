export interface Nsd {
  nsd73: XMLDocument;
  nsd74: XMLDocument;
  nsd81: XMLDocument;
}

export type NsdSources = Record<keyof Nsd, string>;

function parseNsd(name: string, source: string): XMLDocument {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror') !== null) {
    throw new Error(`The bundled NSD file ${name} could not be parsed.`);
  }
  return doc;
}

/** Loads and parses once; a failed load is not kept, so the next call retries. */
export function createNsdLoader(
  importSources: () => Promise<NsdSources>,
): () => Promise<Nsd> {
  let cached: Promise<Nsd> | undefined;
  return () => {
    cached ??= importSources()
      .then(sources => ({
        nsd73: parseNsd('nsd73', sources.nsd73),
        nsd74: parseNsd('nsd74', sources.nsd74),
        nsd81: parseNsd('nsd81', sources.nsd81),
      }))
      .catch((error: unknown) => {
        cached = undefined;
        throw error;
      });
    return cached;
  };
}

/**
 * Page-wide on purpose: the parsed NSDs are read-only and large, so every
 * editor instance shares one copy instead of parsing its own.
 */
export const loadNsd = createNsdLoader(() =>
  import('./generated/nsd-assets.js').then(({ nsdAssets }) => nsdAssets),
);
