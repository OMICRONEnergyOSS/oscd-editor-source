import { expect } from '@open-wc/testing';

import { resolveNsdSet } from './nsd-resolver.js';
import { buildNsdRegistry } from './nsd-registry.js';

function parse(xml: string): XMLDocument {
  return new DOMParser().parseFromString(xml, 'application/xml');
}

const nsd = (
  id: string,
  revision: string,
  release: string,
  dependsOn = '',
  root = 'NS',
) =>
  parse(
    `<${root} id="${id}" version="2007" revision="${revision}" release="${release}">${dependsOn}</${root}>`,
  );

const dependsOn = (id: string, revision: string, release?: string) =>
  `<DependsOn id="${id}" version="2007" revision="${revision}"${
    release === undefined ? '' : ` release="${release}"`
  }/>`;

const nsd81 = parse('<ServiceNS id="IEC 61850-8-1" version="2003"/>');

const names = (chain: { docName: string }[] | undefined) =>
  chain?.map(entry => entry.docName);

describe('resolveNsdSet', () => {
  const docs = {
    '72.nsd': nsd('IEC 61850-7-2', 'B', '5'),
    '73.nsd': nsd('IEC 61850-7-3', 'B', '5', dependsOn('IEC 61850-7-2', 'B')),
    '74.nsd': nsd('IEC 61850-7-4', 'B', '5', dependsOn('IEC 61850-7-3', 'B')),
    '81.snsd': nsd81,
  };

  it('chains the group NSD with its transitive dependencies, and adds 8-1', () => {
    const { set, notes } = resolveNsdSet(
      buildNsdRegistry(docs),
      'IEC 61850-7-4:2007B',
    );

    expect(names(set?.chain)).to.deep.equal(['74.nsd', '73.nsd', '72.nsd']);
    expect(set?.nsd81?.docName).to.equal('81.snsd');
    expect(notes).to.deep.equal([]);
  });

  it('honours a dependency release when loaded, else uses the latest', () => {
    const registry = buildNsdRegistry({
      '72r4.nsd': nsd('IEC 61850-7-2', 'B', '4'),
      '72r6.nsd': nsd('IEC 61850-7-2', 'B', '6'),
      '73a.nsd': nsd('IEC 61850-7-3', 'B', '5', dependsOn('IEC 61850-7-2', 'B', '4')),
      '73b.nsd': nsd('IEC 61850-7-3', 'B', '6', dependsOn('IEC 61850-7-2', 'B', '9')),
    });

    expect(names(resolveNsdSet(registry, 'IEC 61850-7-3:2007B').set?.chain)).to.deep.equal(
      ['73b.nsd', '72r6.nsd'],
    );
    expect(
      names(
        resolveNsdSet(
          buildNsdRegistry({
            '72r4.nsd': nsd('IEC 61850-7-2', 'B', '4'),
            '72r6.nsd': nsd('IEC 61850-7-2', 'B', '6'),
            '73a.nsd': nsd('IEC 61850-7-3', 'B', '5', dependsOn('IEC 61850-7-2', 'B', '4')),
          }),
          'IEC 61850-7-3:2007B',
        ).set?.chain,
      ),
    ).to.deep.equal(['73a.nsd', '72r4.nsd']);
  });

  it('works for a vendor NSD with no knowledge of 7-4 or 7-3', () => {
    const registry = buildNsdRegistry({
      'vendor.nsd': parse(
        '<NS id="Vendor-NS" version="1" revision="A"><DependsOn id="IEC 61850-7-4" version="2007" revision="B"/></NS>',
      ),
      ...docs,
    });

    const { set } = resolveNsdSet(registry, 'Vendor-NS:1A');

    expect(names(set?.chain)).to.deep.equal([
      'vendor.nsd',
      '74.nsd',
      '73.nsd',
      '72.nsd',
    ]);
  });

  it('cuts dependency cycles', () => {
    const registry = buildNsdRegistry({
      'a.nsd': nsd('A', 'A', '1', dependsOn('B', 'A')),
      'b.nsd': nsd('B', 'A', '1', dependsOn('A', 'A')),
    });

    expect(names(resolveNsdSet(registry, 'A:2007A').set?.chain)).to.deep.equal([
      'a.nsd',
      'b.nsd',
    ]);
  });

  it('gives no set and a note for an unresolved dependency', () => {
    const { set, notes } = resolveNsdSet(
      buildNsdRegistry({ '74.nsd': docs['74.nsd'] }),
      'IEC 61850-7-4:2007B',
    );

    expect(set).to.equal(undefined);
    expect(notes).to.have.length(1);
    expect(notes[0]).to.contain('IEC 61850-7-3:2007B');
  });

  it('gives no set and a note when the namespace has no NSD', () => {
    const { set, notes } = resolveNsdSet(buildNsdRegistry(docs), 'IEC 61850-7-4:2003');

    expect(set).to.equal(undefined);
    expect(notes[0]).to.contain('IEC 61850-7-4:2003');
  });

  it('keeps the set without nsd81 and notes it when no 8-1 is loaded', () => {
    const { set, notes } = resolveNsdSet(
      buildNsdRegistry({
        '72.nsd': docs['72.nsd'],
        '73.nsd': docs['73.nsd'],
        '74.nsd': docs['74.nsd'],
      }),
      'IEC 61850-7-4:2007B',
    );

    expect(names(set?.chain)).to.have.length(3);
    expect(set?.nsd81).to.equal(undefined);
    expect(notes).to.have.length(1);
    expect(notes[0]).to.contain('IEC 61850-8-1');
  });
});
