import { expect } from '@open-wc/testing';
import { validateSchema } from './schema-validator.js';
const NS = 'xmlns="http://www.iec.ch/61850/2003/SCL"';
/** Minimal schema: `<SCL>` with one `<Header>`; `id` required unless `idOptional`. */
function fixtureSchema(idOptional = false) {
    const xsd = `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" ${NS} targetNamespace="http://www.iec.ch/61850/2003/SCL" elementFormDefault="qualified">
  <xs:element name="SCL">
    <xs:complexType>
      <xs:sequence>
        <xs:element name="Header">
          <xs:complexType>
            <xs:attribute name="id" type="xs:string" use="${idOptional ? 'optional' : 'required'}"/>
          </xs:complexType>
        </xs:element>
      </xs:sequence>
      <xs:anyAttribute processContents="skip"/>
    </xs:complexType>
  </xs:element>
</xs:schema>`;
    return new DOMParser().parseFromString(xsd, 'application/xml');
}
const docs = {
    '2007B4/SCL.xsd': fixtureSchema(),
    '2003/SCL.xsd': fixtureSchema(true),
};
const valid = `<?xml version="1.0" encoding="UTF-8"?>
<SCL ${NS} version="2007" revision="B" release="4">
  <Header id="valid"/>
</SCL>`;
describe('validateSchema', () => {
    it('completes without findings for a schema-valid document', async () => {
        expect(await validateSchema(valid, { docs })).to.deep.equal({
            status: 'completed',
            findings: [],
        });
    });
    it('reports schema violations with the engine position', async () => {
        const outcome = await validateSchema(valid.replace('<Header id="valid"/>', '<Header/>'), { docs });
        expect(outcome.status).to.equal('completed');
        if (outcome.status !== 'completed') {
            return;
        }
        expect(outcome.findings).to.not.be.empty;
        const [first] = outcome.findings;
        expect(first.validatorId).to.equal('schema');
        expect(first.severity).to.equal('error');
        expect(first.message).to.contain('id');
        expect(first.location?.line).to.equal(3);
    });
    it('reports malformed XML as findings, not as a failed run', async () => {
        const outcome = await validateSchema(valid.replace('</SCL>', ''), { docs });
        expect(outcome.status).to.equal('completed');
        if (outcome.status === 'completed') {
            expect(outcome.findings).to.not.be.empty;
        }
    });
    it('uses the schema named after the root attributes', async () => {
        // Only the 2003 fixture accepts a Header without id.
        const outcome = await validateSchema(`<SCL ${NS}><Header/></SCL>`, { docs });
        expect(outcome).to.deep.equal({ status: 'completed', findings: [] });
    });
    it('fails naming the schema it looked for when that is not loaded', async () => {
        const outcome = await validateSchema(valid.replace('release="4"', 'release="9"'), { docs });
        expect(outcome.status).to.equal('failed');
        if (outcome.status === 'failed') {
            expect(outcome.reason).to.contain("'2007B9/SCL.xsd'");
        }
    });
    it('fails instead of passing without an SCL root', async () => {
        for (const text of ['', '<Other/>']) {
            const outcome = await validateSchema(text, { docs });
            expect(outcome.status, text).to.equal('failed');
        }
    });
});
//# sourceMappingURL=schema-validator.spec.js.map