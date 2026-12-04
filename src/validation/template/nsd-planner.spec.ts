import { expect } from '@open-wc/testing';

import { planNamespaces } from './nsd-planner.js';
import { buildNsdRegistry } from './nsd-registry.js';

function parse(xml: string): XMLDocument {
  return new DOMParser().parseFromString(xml, 'application/xml');
}

function registryOf(...namespaces: [id: string, version: string, revision: string][]) {
  const docs: Record<string, XMLDocument> = {};

  namespaces.forEach(([id, version, revision], position) => {
    docs[`nsd${position}.nsd`] = parse(
      `<NS id="${id}" version="${version}" revision="${revision}"/>`,
    );
  });

  return buildNsdRegistry(docs);
}

const registry74 = registryOf(
  ['IEC 61850-7-4', '2007', 'A'],
  ['IEC 61850-7-4', '2007', 'B'],
);

const scl = (body: string, root = 'version="2007" revision="B"') =>
  parse(
    `<SCL xmlns="http://www.iec.ch/61850/2003/SCL" ${root}>${body}</SCL>`,
  );

const iedOf = (
  name: string,
  lDevices: string,
  original = 'originalSclVersion="2007" originalSclRevision="B"',
) =>
  `<IED name="${name}" ${original}><AccessPoint name="P"><Server>${lDevices}</Server></AccessPoint></IED>`;

const lDevice = (lns: string, lln0Extra = '') =>
  `<LDevice inst="ld"><LN0 lnClass="LLN0" inst="" lnType="L">${lln0Extra}</LN0>${lns}</LDevice>`;

const nsValue = (daName: string, value: string) =>
  `<DOI name="NamPlt"><DAI name="${daName}"><Val>${value}</Val></DAI></DOI>`;

const templates = `<DataTypeTemplates>
  <LNodeType id="L" lnClass="LLN0"><DO name="Beh" type="ENS"/></LNodeType>
  <LNodeType id="M" lnClass="MMXU"><DO name="Beh" type="ENS"/><DO name="TotW" type="MV"/></LNodeType>
  <DOType id="ENS" cdc="ENS"><DA name="stVal" type="E"/><SDO name="sub" type="SUB"/></DOType>
  <DOType id="SUB" cdc="SPS"/>
  <DOType id="MV" cdc="MV"><DA name="mag" type="AV"/></DOType>
  <DAType id="AV"><BDA name="f" type="NEST"/></DAType>
  <DAType id="NEST"/>
  <DAType id="UNUSED"/>
</DataTypeTemplates>`;

const mmxu = '<LN lnClass="MMXU" inst="1" lnType="M"/>';

describe('planNamespaces', () => {
  it('infers the namespace of an IED with no declarations from its SCL version', () => {
    const doc = scl(`${iedOf('A', lDevice(mmxu))}${templates}`);

    const { groups } = planNamespaces(doc, registry74);

    expect(groups.map(group => group.namespace)).to.deep.equal([
      'IEC 61850-7-4:2007A',
    ]);
    expect(groups[0].ieds).to.deep.equal(['A']);
  });

  it('prefers lnNs over ldNs over the IED version, in instance then type values', () => {
    const doc = scl(
      `${iedOf(
        'A',
        lDevice(
          `<LN lnClass="MMXU" inst="1" lnType="L">${nsValue('lnNs', 'IEC 61850-7-4:2007B')}</LN>` +
            `<LN lnClass="MMXU" inst="2" lnType="M"/>`,
          nsValue('ldNs', 'IEC 61850-7-4:2007A'),
        ),
        'originalSclVersion="2003" originalSclRevision="A"',
      )}${templates}`,
    );

    const { groups, notes } = planNamespaces(doc, registry74);
    const byNamespace = new Map(groups.map(group => [group.namespace, group]));

    expect(byNamespace.get('IEC 61850-7-4:2007B')?.lNodeTypes).to.have.length(1);
    expect(byNamespace.get('IEC 61850-7-4:2007A')?.lNodeTypes).to.have.length(2);
    expect(notes.join('\n')).to.not.contain('2003');
  });

  it('reads the declared namespace from the type default when there is no instance value', () => {
    const doc = scl(
      `${iedOf('A', lDevice(mmxu))}
<DataTypeTemplates>
  <LNodeType id="L" lnClass="LLN0"><DO name="NamPlt" type="LPL"/></LNodeType>
  <LNodeType id="M" lnClass="MMXU"><DO name="NamPlt" type="LPL"/></LNodeType>
  <DOType id="LPL" cdc="LPL"><DA name="lnNs" type="NS"><Val>IEC 61850-7-4:2007B</Val></DA></DOType>
</DataTypeTemplates>`,
    );

    const { groups } = planNamespaces(doc, registry74);

    expect(groups.map(group => group.namespace)).to.deep.equal([
      'IEC 61850-7-4:2007B',
    ]);
  });

  it('groups the reachable types with their users', () => {
    const doc = scl(`${iedOf('A', lDevice(mmxu))}${templates}`);

    const [group] = planNamespaces(doc, registry74).groups;
    const doTypes = new Map(
      [...group.doTypes].map(([type, uses]) => [type.getAttribute('id'), uses]),
    );
    const daTypes = new Map(
      [...group.daTypes].map(([type, uses]) => [type.getAttribute('id'), uses]),
    );

    expect(group.lNodeTypes.map(type => type.getAttribute('id'))).to.have.members([
      'L',
      'M',
    ]);
    expect([...doTypes.keys()]).to.have.members(['ENS', 'SUB', 'MV']);
    expect(
      doTypes.get('ENS')?.map(use => `${use.parent.getAttribute('id')}.${use.name}`),
    ).to.have.members(['L.Beh', 'M.Beh']);
    expect(doTypes.get('SUB')).to.deep.equal([]);
    expect([...daTypes.keys()]).to.have.members(['AV', 'NEST']);
    expect(
      daTypes.get('AV')?.map(use => `${use.parent.getAttribute('id')}.${use.name}`),
    ).to.deep.equal(['MV.mag']);
    expect(daTypes.get('NEST')).to.deep.equal([]);
  });

  it('keeps a type used in two namespaces in both groups', () => {
    const doc = scl(
      `${iedOf('A', lDevice(mmxu))}${iedOf(
        'B',
        lDevice(mmxu),
        'originalSclVersion="2007" originalSclRevision="B" originalSclRelease="4"',
      )}${templates}`,
    );

    const { groups } = planNamespaces(doc, registry74);

    expect(groups.map(group => group.namespace)).to.have.members([
      'IEC 61850-7-4:2007A',
      'IEC 61850-7-4:2007B',
    ]);
    expect(groups.every(group => group.doTypes.size === 3)).to.equal(true);
  });

  it('notes a namespace with no loaded NSD, naming the IEDs, and plans no group for it', () => {
    const doc = scl(
      `${iedOf('Old', lDevice(mmxu), 'originalSclVersion="2003"')}${templates}`,
    );

    const { groups, notes } = planNamespaces(doc, registry74);

    expect(groups).to.deep.equal([]);
    expect(notes.some(note => note.includes('IEC 61850-7-4:2003') && note.includes('Old'))).to.equal(true);
  });

  it('notes an IED whose version gives no namespace', () => {
    const doc = scl(
      `${iedOf('X', lDevice(mmxu), 'originalSclVersion="2099"')}${templates}`,
    );

    const { groups, notes } = planNamespaces(doc, registry74);

    expect(groups).to.deep.equal([]);
    expect(notes.some(note => note.includes('2099') && note.includes('X'))).to.equal(true);
  });

  it('notes an IED with no version when the schema has no default (2007B)', () => {
    const doc = scl(`${iedOf('N', lDevice(mmxu), '')}${templates}`);

    const { groups, notes } = planNamespaces(doc, registry74);

    expect(groups).to.deep.equal([]);
    expect(notes.some(note => note.includes('(none)') && note.includes('N'))).to.equal(true);
  });

  it('counts types no LN uses', () => {
    const doc = scl(`${iedOf('A', lDevice(mmxu))}${templates}`);

    const { notes } = planNamespaces(doc, registry74);

    expect(notes).to.include('1 type not used by any LN; not checked.');
  });

  it('does not count types used only by LNs of an unchecked namespace', () => {
    const doc = scl(
      `${iedOf('Old', lDevice(mmxu), 'originalSclVersion="2003"')}${templates}`,
    );

    const { notes } = planNamespaces(doc, registry74);

    expect(notes).to.include('1 type not used by any LN; not checked.');
  });

  it('ignores LNs with a dangling lnType without failing', () => {
    const doc = scl(
      `${iedOf('A', lDevice('<LN lnClass="MMXU" inst="9" lnType="nope"/>'))}${templates}`,
    );

    const { groups } = planNamespaces(doc, registry74);

    expect(groups[0].lNodeTypes.map(type => type.getAttribute('id'))).to.deep.equal(['L']);
  });

  it('plans nothing for a file with no IEDs', () => {
    const { groups, notes } = planNamespaces(scl(templates), registry74);

    expect(groups).to.deep.equal([]);
    expect(notes).to.deep.equal(['8 types not used by any LN; not checked.']);
  });
});
