<?xml version="1.0" encoding="UTF-8"?>
<SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B" release="4">
  <Header id="mixed namespaces sample"/>
  <!-- Same LNs in every IED; only the namespace each IED declares or implies differs. -->
  <!-- Valid: Edition 2.1 IED, so IEC 61850-7-4:2007B (SPDC has no mandatory OpCnt there). -->
  <IED name="IED_Ed21" originalSclVersion="2007" originalSclRevision="B" originalSclRelease="4">
    <AccessPoint name="AP1">
      <Server>
        <Authentication/>
        <LDevice inst="LD0">
          <LN0 lnClass="LLN0" inst="" lnType="LLN0_1"></LN0>
          <LN lnClass="LPHD" inst="1" lnType="LPHD_1"/>
          <LN lnClass="SPDC" inst="1" lnType="SPDC_1"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <!-- Same LNs, Edition 2 IED, so IEC 61850-7-4:2007A: SPDC_1 lacks the OpCnt it requires. -->
  <IED name="IED_Ed2" originalSclVersion="2007" originalSclRevision="B">
    <AccessPoint name="AP1">
      <Server>
        <Authentication/>
        <LDevice inst="LD0">
          <LN0 lnClass="LLN0" inst="" lnType="LLN0_1"></LN0>
          <LN lnClass="LPHD" inst="1" lnType="LPHD_1"/>
          <LN lnClass="SPDC" inst="1" lnType="SPDC_1"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <!-- No 2003 NSD is loaded, so these LNs are not checked (a note says so). -->
  <IED name="IED_Ed1" originalSclVersion="2003" originalSclRevision="A">
    <AccessPoint name="AP1">
      <Server>
        <Authentication/>
        <LDevice inst="LD0">
          <LN0 lnClass="LLN0" inst="" lnType="LLN0_1"></LN0>
          <LN lnClass="LPHD" inst="1" lnType="LPHD_1"/>
          <LN lnClass="SPDC" inst="1" lnType="SPDC_1"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <!-- An LDevice namespace nobody has an NSD for: not checked. -->
  <IED name="IED_Fictional" originalSclVersion="2007" originalSclRevision="B" originalSclRelease="4">
    <AccessPoint name="AP1">
      <Server>
        <Authentication/>
        <LDevice inst="LD0">
          <LN0 lnClass="LLN0" inst="" lnType="LLN0_1">
            <DOI name="NamPlt">
              <DAI name="ldNs"><Val>urn:acme:61850:ns:2024</Val></DAI>
            </DOI>
          </LN0>
          <LN lnClass="LPHD" inst="1" lnType="LPHD_1"/>
          <LN lnClass="SPDC" inst="1" lnType="SPDC_1"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <!-- Edition 2.1 namespace, but its own types are defective. -->
  <IED name="IED_Defective" originalSclVersion="2007" originalSclRevision="B" originalSclRelease="4">
    <AccessPoint name="AP1">
      <Server>
        <Authentication/>
        <LDevice inst="LD0">
          <LN0 lnClass="LLN0" inst="" lnType="LLN0_Bad"></LN0>
          <LN lnClass="LPHD" inst="1" lnType="LPHD_2"/>
          <LN lnClass="SPDC" inst="1" lnType="SPDC_1"/>
        </LDevice>
      </Server>
    </AccessPoint>
  </IED>
  <DataTypeTemplates>
    <LNodeType id="LLN0_1" lnClass="LLN0">
      <DO name="Beh" type="ENS_Beh"/>
      <DO name="NamPlt" type="LPL_NamPlt"/>
    </LNodeType>
    <!-- Beh points at a DOType that does not exist. -->
    <LNodeType id="LLN0_Bad" lnClass="LLN0">
      <DO name="Beh" type="ENS_Missing"/>
    </LNodeType>
    <LNodeType id="LPHD_1" lnClass="LPHD">
      <DO name="PhyNam" type="DPL_Phy"/>
      <DO name="PhyHealth" type="ENS_Beh"/>
      <DO name="Proxy" type="SPS_Proxy"/>
    </LNodeType>
    <!-- PhyHealth is an ENS whose type lacks the mandatory "t". -->
    <LNodeType id="LPHD_2" lnClass="LPHD">
      <DO name="PhyNam" type="DPL_Phy"/>
      <DO name="PhyHealth" type="ENS_NoT"/>
      <DO name="Proxy" type="SPS_Proxy"/>
    </LNodeType>
    <!-- No OpCnt: fine in 7-4:2007B, mandatory in 7-4:2007A. -->
    <LNodeType id="SPDC_1" lnClass="SPDC">
      <DO name="Beh" type="ENS_Beh"/>
    </LNodeType>
    <DOType id="ENS_Beh" cdc="ENS">
      <DA name="stVal" fc="ST" bType="Enum" type="Beh"/>
      <DA name="q" fc="ST" bType="Quality"/>
      <DA name="t" fc="ST" bType="Timestamp"/>
    </DOType>
    <DOType id="ENS_NoT" cdc="ENS">
      <DA name="stVal" fc="ST" bType="Enum" type="Beh"/>
      <DA name="q" fc="ST" bType="Quality"/>
    </DOType>
    <DOType id="SPS_Proxy" cdc="SPS">
      <DA name="stVal" fc="ST" bType="BOOLEAN"/>
      <DA name="q" fc="ST" bType="Quality"/>
      <DA name="t" fc="ST" bType="Timestamp"/>
    </DOType>
    <DOType id="DPL_Phy" cdc="DPL">
      <DA name="vendor" fc="DC" bType="VisString255"/>
    </DOType>
    <DOType id="LPL_NamPlt" cdc="LPL">
      <DA name="vendor" fc="DC" bType="VisString255"/>
      <DA name="swRev" fc="DC" bType="VisString255"/>
      <DA name="ldNs" fc="EX" bType="VisString255"/>
    </DOType>
    <EnumType id="Beh">
      <EnumVal ord="1">on</EnumVal>
    </EnumType>
  </DataTypeTemplates>
</SCL>
