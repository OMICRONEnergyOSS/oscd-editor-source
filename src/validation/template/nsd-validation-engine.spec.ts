import { expect } from '@open-wc/testing';

import { checkTypeReferences, checkTypes } from './nsd-validation-engine.js';
import { planNamespaces } from './nsd-planner.js';
import { buildNsdRegistry } from './nsd-registry.js';
import { resolveNsdSet } from './nsd-resolver.js';

function parse(xml: string): XMLDocument {
  return new DOMParser().parseFromString(xml, 'application/xml');
}

const header = (id: string, version: string, revision?: string) =>
  `id="${id}" version="${version}"${revision === undefined ? '' : ` revision="${revision}"`} release="1"`;

const nsd72 = `<NS ${header('IEC 61850-7-2', '2007', 'A')}/>`;

const nsd73 = `<NS ${header('IEC 61850-7-3', '2007', 'A')}>
  <DependsOn id="IEC 61850-7-2" version="2007" revision="A"/>
  <CDCs>
    <CDC name="ENS">
      <DataAttribute name="stVal" presCond="M"/>
      <DataAttribute name="q" presCond="M"/>
      <DataAttribute name="t" presCond="O"/>
    </CDC>
    <CDC name="SPC">
      <DataAttribute name="stVal" presCond="M"/>
      <DataAttribute name="ctlModel" presCond="M"/>
    </CDC>
    <CDC name="MV">
      <DataAttribute name="mag" type="AnalogueValue" presCond="M"/>
    </CDC>
  </CDCs>
  <ConstructedAttributes>
    <ConstructedAttribute name="AnalogueValue">
      <SubDataAttribute name="f" presCond="M"/>
      <SubDataAttribute name="i" presCond="O"/>
    </ConstructedAttribute>
  </ConstructedAttributes>
</NS>`;

const nsd74 = `<NS ${header('IEC 61850-7-4', '2007', 'A')}>
  <DependsOn id="IEC 61850-7-3" version="2007" revision="A"/>
  <AbstractLNClass name="DomainLN">
    <DataObject name="Beh" type="ENS" presCond="M"/>
  </AbstractLNClass>
  <LNClass name="LLN0" base="DomainLN"/>
  <LNClass name="MMXU" base="DomainLN">
    <DataObject name="TotW" type="MV" presCond="M"/>
    <DataObject name="Hz" type="MV" presCond="O"/>
  </LNClass>
  <LNClass name="CSWI" base="DomainLN">
    <DataObject name="Pos" type="SPC" presCond="M"/>
  </LNClass>
</NS>`;

const nsd81 = `<ServiceNS ${header('IEC 61850-8-1', '2003')}>
  <ServiceCDCs>
    <ServiceCDC cdc="SPC">
      <ServiceDataAttribute name="Oper" presCond="MOctrl"/>
      <ServiceDataAttribute name="SBO" presCond="MOsboNormal"/>
    </ServiceCDC>
  </ServiceCDCs>
  <ServiceConstructedAttributes>
    <ServiceConstructedAttribute name="Oper">
      <SubDataAttribute name="ctlVal" presCond="M"/>
      <SubDataAttribute name="origin" presCond="M"/>
      <SubDataAttribute name="ctlNum" presCond="O"/>
    </ServiceConstructedAttribute>
  </ServiceConstructedAttributes>
</ServiceNS>`;

// An LLN0 type that satisfies the NSD, so tests only vary what they check.
const base = `
  <LNodeType id="L0" lnClass="LLN0"><DO name="Beh" type="ENS1"/></LNodeType>
  <DOType id="ENS1" cdc="ENS"><DA name="stVal" bType="Enum" type="E"/><DA name="q" bType="Quality"/></DOType>
  <EnumType id="E"/>`;

function scl(templates: string, lns: string): XMLDocument {
  return parse(`<SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B">
  <IED name="A" originalSclVersion="2007" originalSclRevision="B">
    <AccessPoint name="P"><Server><LDevice inst="ld">
      <LN0 lnClass="LLN0" inst="" lnType="L0"/>${lns}
    </LDevice></Server></AccessPoint>
  </IED>
  <DataTypeTemplates>${base}${templates}</DataTypeTemplates>
</SCL>`);
}

function titles(
  templates: string,
  lns: string,
  { with81 = true }: { with81?: boolean } = {},
): string[] {
  const docs: Record<string, XMLDocument> = {
    '72.nsd': parse(nsd72),
    '73.nsd': parse(nsd73),
    '74.nsd': parse(nsd74),
  };

  if (with81) {
    docs['81.snsd'] = parse(nsd81);
  }

  const registry = buildNsdRegistry(docs);
  const { groups } = planNamespaces(scl(templates, lns), registry);

  expect(groups).to.have.length(1);

  const { set } = resolveNsdSet(registry, groups[0].namespace);

  return checkTypes(groups[0], set!).map(issue => `${issue.title} | ${issue.detail}`);
}

const mmxu = '<LN lnClass="MMXU" inst="1" lnType="M"/>';
const cswi = '<LN lnClass="CSWI" inst="1" lnType="C"/>';

const mvType = `<DOType id="MV1" cdc="MV"><DA name="mag" bType="Struct" type="AV"/></DOType>
  <DAType id="AV"><BDA name="f" bType="FLOAT32"/></DAType>`;

describe('checkTypes', () => {
  it('reports nothing for a template that satisfies the NSD', () => {
    const result = titles(
      `<LNodeType id="M" lnClass="MMXU"><DO name="Beh" type="ENS1"/><DO name="TotW" type="MV1"/></LNodeType>${mvType}`,
      mmxu,
    );

    expect(result).to.deep.equal([]);
  });

  describe('LNodeType', () => {
    it('reports a missing lnClass', () => {
      const result = titles(
        '<LNodeType id="X"/>',
        '<LN lnClass="MMXU" inst="1" lnType="X"/>',
      );

      expect(result).to.deep.equal(['Missing mandatory attribute lnClass | X()']);
    });

    it('reports mandatory data objects of the class and its base classes', () => {
      const result = titles(
        '<LNodeType id="M" lnClass="MMXU"/>',
        mmxu,
      );

      expect(result).to.have.members([
        'The mandatory data object TotW is missing | M(MMXU) > TotW',
        'The mandatory data object Beh is missing | M(MMXU) > Beh',
      ]);
    });

    it('does not require optional data objects', () => {
      const result = titles(
        `<LNodeType id="M" lnClass="MMXU"><DO name="Beh" type="ENS1"/><DO name="TotW" type="MV1"/></LNodeType>${mvType}`,
        mmxu,
      );

      expect(result.join()).to.not.contain('Hz');
    });
  });

  describe('DOType', () => {
    it('reports a missing cdc', () => {
      const result = titles(
        `<LNodeType id="M" lnClass="MMXU"><DO name="Beh" type="ENS1"/><DO name="TotW" type="MV1"/></LNodeType>
         <DOType id="MV1"/>`,
        mmxu,
      );

      expect(result).to.deep.equal(['Missing mandatory attribute cdc | MV1']);
    });

    it('reports mandatory data attributes missing from the CDC, found through the chain', () => {
      const result = titles(
        `<LNodeType id="M" lnClass="MMXU"><DO name="Beh" type="ENS2"/><DO name="TotW" type="MV1"/></LNodeType>${mvType}
         <DOType id="ENS2" cdc="ENS"><DA name="stVal" bType="Enum" type="E"/></DOType>`,
        mmxu,
      );

      expect(result).to.deep.equal([
        'Missing mandatory data attribute q | ENS2(ENS)',
      ]);
    });

    it('requires the 8-1 control attributes the ctlModel asks for', () => {
      const types = (ctlModel: string, extra = '') => `
        <LNodeType id="C" lnClass="CSWI"><DO name="Beh" type="ENS1"/><DO name="Pos" type="SPC1"/></LNodeType>
        <DOType id="SPC1" cdc="SPC">
          <DA name="stVal" bType="BOOLEAN"/>
          <DA name="ctlModel" bType="Enum" type="E"><Val>${ctlModel}</Val></DA>${extra}
        </DOType>`;

      expect(titles(types('direct-with-normal-security'), cswi)).to.deep.equal([
        'Missing mandatory data attribute Oper | SPC1(SPC)',
      ]);
      expect(
        titles(
          types('direct-with-normal-security', '<DA name="Oper" bType="Struct" type="OP"/>') +
            '<DAType id="OP"><BDA name="ctlVal"/><BDA name="origin"/></DAType>',
          cswi,
        ),
      ).to.deep.equal([]);
      expect(titles(types('status-only'), cswi)).to.deep.equal([]);
    });

    it('skips control attributes when no 8-1 NSD is loaded', () => {
      const result = titles(
        `<LNodeType id="C" lnClass="CSWI"><DO name="Beh" type="ENS1"/><DO name="Pos" type="SPC1"/></LNodeType>
         <DOType id="SPC1" cdc="SPC"><DA name="stVal" bType="BOOLEAN"/><DA name="ctlModel" bType="Enum" type="E"><Val>direct-with-normal-security</Val></DA></DOType>`,
        cswi,
        { with81: false },
      );

      expect(result).to.deep.equal([]);
    });

    it('reports a CDC that differs from the one the LN class gives the data object', () => {
      const result = titles(
        `<LNodeType id="M" lnClass="MMXU"><DO name="Beh" type="ENS1"/><DO name="TotW" type="ENS1"/></LNodeType>`,
        mmxu,
      );

      expect(result).to.deep.equal([
        'Incorrect common data class. Expected is MV | ENS1(ENS)',
      ]);
    });
  });

  describe('DAType', () => {
    it('reports mandatory sub-attributes of a constructed attribute', () => {
      const result = titles(
        `<LNodeType id="M" lnClass="MMXU"><DO name="Beh" type="ENS1"/><DO name="TotW" type="MV1"/></LNodeType>
         <DOType id="MV1" cdc="MV"><DA name="mag" bType="Struct" type="AV"/></DOType>
         <DAType id="AV"><BDA name="i" bType="INT32"/></DAType>`,
        mmxu,
      );

      expect(result).to.deep.equal([
        'Missing mandatory child data attribute f | AV',
      ]);
    });

    it('takes the mandatory sub-attributes of Oper from 8-1', () => {
      const result = titles(
        `<LNodeType id="C" lnClass="CSWI"><DO name="Beh" type="ENS1"/><DO name="Pos" type="SPC1"/></LNodeType>
         <DOType id="SPC1" cdc="SPC">
           <DA name="stVal" bType="BOOLEAN"/>
           <DA name="ctlModel" bType="Enum" type="E"><Val>status-only</Val></DA>
           <DA name="Oper" bType="Struct" type="OP"/>
         </DOType>
         <DAType id="OP"><BDA name="ctlVal"/></DAType>`,
        cswi,
      );

      expect(result).to.deep.equal([
        'Missing mandatory child data attribute origin | OP',
      ]);
    });
  });
});

describe('checkTypeReferences', () => {
  const issues = (templates: string) =>
    checkTypeReferences(
      parse(
        `<SCL xmlns="http://www.iec.ch/61850/2003/SCL"><DataTypeTemplates>${templates}</DataTypeTemplates></SCL>`,
      ),
    ).map(issue => `${issue.title} | ${issue.detail}`);

  it('reports a missing type on DO, SDO and Struct/Enum DA and BDA', () => {
    expect(
      issues(`
        <LNodeType id="L" lnClass="MMXU"><DO name="TotW"/></LNodeType>
        <DOType id="D" cdc="MV"><SDO name="s"/><DA name="e" bType="Enum"/><DA name="plain" bType="FLOAT32"/></DOType>
        <DAType id="A"><BDA name="b" bType="Struct"/></DAType>`),
    ).to.deep.equal([
      'Missing mandatory attribute type | L>TotW',
      'Missing mandatory attribute type | D>s',
      'Missing mandatory attribute type | D>e',
      'Missing mandatory attribute type | A>b',
    ]);
  });

  it('reports a type that references nothing', () => {
    expect(
      issues(`
        <LNodeType id="L" lnClass="MMXU"><DO name="TotW" type="nope"/></LNodeType>
        <DOType id="D" cdc="MV"><DA name="s" bType="Struct" type="nope"/><DA name="e" bType="Enum" type="nope"/></DOType>`),
    ).to.deep.equal([
      'Type attribute is not referencing any DOType | L>TotW',
      'Type attribute is not referencing any DAType or EnumType | D>s',
      'Type attribute is not referencing any DAType or EnumType | D>e',
    ]);
  });

  it('accepts references that resolve', () => {
    expect(
      issues(`
        <LNodeType id="L" lnClass="MMXU"><DO name="TotW" type="D"/></LNodeType>
        <DOType id="D" cdc="MV"><DA name="s" bType="Struct" type="A"/><DA name="e" bType="Enum" type="E"/></DOType>
        <DAType id="A"/><EnumType id="E"/>`),
    ).to.deep.equal([]);
  });
});
