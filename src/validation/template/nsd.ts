export interface Nsd {
  nsd73: XMLDocument;
  nsd74: XMLDocument;
  nsd81: XMLDocument;
}

let cached: Promise<Nsd> | undefined;

/** The NSD files are large, so they are loaded and parsed on first use only. */
export function loadNsd(): Promise<Nsd> {
  cached ??= import('./generated/nsd-assets.js').then(({ nsdAssets }) => {
    const parse = (source: string): XMLDocument =>
      new DOMParser().parseFromString(source, 'application/xml');
    return {
      nsd73: parse(nsdAssets.nsd73),
      nsd74: parse(nsdAssets.nsd74),
      nsd81: parse(nsdAssets.nsd81),
    };
  });
  return cached;
}
