import { expect } from '@open-wc/testing';

import { validateTemplate } from './template-validator.js';

const scl = (templates: string, release = '4') => `<?xml version="1.0" encoding="UTF-8"?>
<SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B" release="${release}">
  <Header id="x"/>
  <DataTypeTemplates>
${templates}
  </DataTypeTemplates>
</SCL>`;

async function findings(text: string) {
  const outcome = await validateTemplate(text);
  if (outcome.status !== 'completed') {
    throw new Error(`failed: ${outcome.reason}`);
  }
  return outcome.findings;
}

describe('validateTemplate', () => {
  it('reports a missing mandatory data object at its LNodeType', async () => {
    const text = scl('    <LNodeType id="L" lnClass="LLN0"/>');

    const result = await findings(text);

    expect(result.length).to.be.greaterThan(0);
    expect(result[0].validatorId).to.equal('template');
    expect(result[0].message).to.contain('mandatory data object');
    expect(result[0].location).to.deep.equal({ line: 5, column: 5 });
  });

  it('points a dangling type reference at the offending DO', async () => {
    const text = scl(
      [
        '    <LNodeType id="L" lnClass="LLN0">',
        '      <DO name="Beh" type="missing"/>',
        '    </LNodeType>',
      ].join('\n'),
    );

    const result = await findings(text);
    const dangling = result.find(f =>
      f.message.includes('not referencing any DOType'),
    );

    expect(dangling?.location).to.deep.equal({ line: 6, column: 7 });
  });

  it('survives quotes in identifiers', async () => {
    const text = scl('    <DOType id=\'a"b\' cdc="SPS"/>');

    const result = await findings(text);

    expect(result.some(f => f.message.includes('mandatory data attribute')))
      .to.equal(true);
  });

  it('reports SCL release 3 (before Edition 2.1) as a failed run', async () => {
    const outcome = await validateTemplate(scl('', '3'));

    expect(outcome.status).to.equal('failed');
  });

  it('reports malformed XML as a failed run', async () => {
    const outcome = await validateTemplate('<SCL');

    expect(outcome.status).to.equal('failed');
  });

  it('finds nothing in a document without templates', async () => {
    const text = `<SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B" release="4"><Header id="x"/></SCL>`;

    expect(await findings(text)).to.deep.equal([]);
  });
});
