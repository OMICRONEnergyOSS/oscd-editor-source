<?xml version="1.0" encoding="UTF-8"?>
<SCL xmlns="http://www.iec.ch/61850/2003/SCL" xmlns:esld="https://transpower.co.nz/SCL/SSD/SLD/v0" version="2007" revision="B" release="4">
  <Header id="development sample"/>
  <Substation name="S1" esld:w="50" esld:h="25">
    <VoltageLevel name="V1" esld:x="1" esld:y="1" esld:lx="1" esld:ly="1" esld:w="48" esld:h="22">
      <Bay name="B2" esld:x="14" esld:y="2" esld:lx="14" esld:ly="2" esld:w="12" esld:h="20"/><Bay name="B1" esld:x="2" esld:y="2" esld:lx="2" esld:ly="2" esld:w="11" esld:h="20"/>
    </VoltageLevel>
  </Substation>
  <DataTypeTemplates>
    <LNodeType id="LLN0_1" lnClass="LLN0">
      <DO name="Mod" type="ENC_Missing"/>
      <DO name="Beh" type="ENS_Beh"/>
      <DO name="Health" type="ENS_Beh"/>
      <DO name="NamPlt" type="LPL_NamPlt"/>
    </LNodeType>
    <DOType id="ENS_Beh" cdc="ENS">
      <DA name="stVal" fc="ST" bType="Enum" type="Beh"/>
      <DA name="q" fc="ST" bType="Quality"/>
    </DOType>
    <DOType id="LPL_NamPlt" cdc="LPL">
      <DA name="vendor" fc="DC" bType="VisString255"/>
      <DA name="swRev" fc="DC" bType="VisString255"/>
      <DA name="d" fc="DC" bType="VisString255"/>
      <DA name="configRev" fc="DC" bType="VisString255"/>
      <DA name="ldNs" fc="EX" bType="VisString255"/>
    </DOType>
    <EnumType id="Beh">
      <EnumVal ord="1">on</EnumVal>
    </EnumType>
  </DataTypeTemplates>
</SCL>
