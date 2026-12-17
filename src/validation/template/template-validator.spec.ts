import { expect } from '@open-wc/testing';

import { validateTemplate } from './template-validator.js';

function parse(xml: string): XMLDocument {
  return new DOMParser().parseFromString(xml, 'application/xml');
}

const nsd72 =
  '<NS id="IEC 61850-7-2" version="2007" revision="A" release="1"/>';

const nsd74 = `<NS id="IEC 61850-7-4" version="2007" revision="A" release="1">
  <DependsOn id="IEC 61850-7-2" version="2007" revision="A"/>
  <LNClass name="LLN0"><DataObject name="Beh" type="ENS" presCond="M"/></LNClass>
</NS>`;

const docs = { '72.nsd': parse(nsd72), '74.nsd': parse(nsd74) };

const scl = (templates: string, version = 'version="2007" revision="B"') => `<?xml version="1.0" encoding="UTF-8"?>
<SCL xmlns="http://www.iec.ch/61850/2003/SCL" ${version}>
  <IED name="A" originalSclVersion="2007" originalSclRevision="B"><AccessPoint name="P"><Server><LDevice inst="ld">
    <LN0 lnClass="LLN0" inst="" lnType="L"/>
  </LDevice></Server></AccessPoint></IED>
  <DataTypeTemplates>
${templates}
  </DataTypeTemplates>
</SCL>`;

async function findings(
  text: string,
  context: { docs: Record<string, XMLDocument> } = { docs },
) {
  const outcome = await validateTemplate(text, context);
  if (outcome.status !== 'completed') {
    throw new Error(`failed: ${outcome.reason}`);
  }
  return outcome.findings;
}

describe('validateTemplate', () => {
  it('reports a missing mandatory data object at its LNodeType, tagged with its NSD', async () => {
    const result = await findings(scl('    <LNodeType id="L" lnClass="LLN0"/>'));

    expect(result[0].message).to.contain('mandatory data object');
    expect(result[0].severity).to.equal('error');
    expect(result[0].location).to.deep.equal({ line: 7, column: 5 });
    expect(result[0].source?.docName).to.equal('74.nsd');
  });

  it('points a dangling type reference at the offending DO', async () => {
    const result = await findings(
      scl(
        [
          '    <LNodeType id="L" lnClass="LLN0">',
          '      <DO name="Beh" type="missing"/>',
          '    </LNodeType>',
        ].join('\n'),
      ),
    );
    const dangling = result.find(f =>
      f.message.includes('not referencing any DOType'),
    );

    expect(dangling?.location).to.deep.equal({ line: 8, column: 7 });
  });

  it('retains errors without locations and returns DOCTYPE status separately', async () => {
    const text = scl(
      '    <LNodeType id="L" lnClass="LLN0"><DO name="X" type="missing"/></LNodeType>',
    ).replace('?>', '?>\n<!DOCTYPE SCL>');
    const outcome = await validateTemplate(text, { docs });
    if (outcome.status !== 'completed') {
      throw new Error(outcome.reason);
    }

    expect(outcome.mappingUnavailable).to.equal('doctype');
    expect(outcome.findings.filter(f => f.severity === 'error')).to.have.length(2);
    expect(outcome.findings.every(f => f.location === undefined)).to.equal(true);
    expect(outcome.findings.some(f => f.message.includes('DOCTYPE'))).to.equal(false);
  });

  it('survives quotes in identifiers', async () => {
    const result = await findings(scl('    <DOType id=\'a"b\' cdc="SPS"/>'));

    expect(result.every(f => f.severity !== 'error')).to.equal(true);
  });

  it('notes, rather than errors, a namespace with no loaded NSD', async () => {
    const result = await findings(
      scl('    <LNodeType id="L" lnClass="LLN0"/>'),
      { docs: {} },
    );

    expect(result.some(f => f.severity === 'error')).to.equal(false);
    expect(result.some(f => f.severity === 'info')).to.equal(true);
  });

  it('reports malformed XML as a failed run', async () => {
    const outcome = await validateTemplate('<SCL', { docs });

    expect(outcome.status).to.equal('failed');
  });

  it('finds nothing in a document without templates', async () => {
    const text = `<SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B"><Header id="x"/></SCL>`;

    expect(await findings(text)).to.deep.equal([]);
  });
});
