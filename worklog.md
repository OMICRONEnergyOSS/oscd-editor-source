# Source editor validation

**Status:** Schema and template slices implemented; review fixes done (lint, `tsc --noEmit`, 59 tests green in Chromium, Firefox and WebKit). Open: T6 and T13, both after the support-file realignment, which is planned but not started (blocked on Q2, Q3, Q5, Q6; see Support files from `docs`). Template slice not yet checked visually in the demo. Reliable error navigation is a known limitation, not a requirement for this milestone.

## Open questions

1. **Which SCL releases do the bundled NSDs apply to?** The template gate requires 2007B release > 3 (Edition 2.1 / SCL 2007B4 and later), matching upstream `scl-template-validator.ts:12` and its README ("only for Edition 2.1 and higher as only for those version NSD files exist"). The bundled NSDs are named `IEC_61850-7-3_2007B3`, `-7-4_2007B3` and `-8-1_2003A2`; we read "2007B3" as the namespace version, not the SCL `release`. Not confirmed against the IEC text. If release 3 (Edition 2) documents should also be validated, the gate and the spec in `template-validator.spec.ts` must change, and Edition 2 NSDs may be needed. With support files from `docs` (see below) this becomes a naming question: which NSD names a release-3 document asks for.
2. **Naming convention for support files.** Who owns it, and where is it written down so plugins and distributions agree? Christian Dinkel (30/11/2026): any form is fine "so long as they're well-known and deterministically dynamically constructible"; IEC reuses the same file names (and the 2003 namespace URI) across revisions, so "we're on our own there". Candidates:
   - `SCL_2007B4.xsd` / `SCL.2007B4.xsd`: flat, one file per version; only works with flattened XSDs (Q3).
   - `SCL.xsd#2007B4`: no longer ends in `.xsd`, so extension checks break (our worker's `endsWith('.xsd')`); `#` reads as a URL fragment if names are ever treated as URLs.
   - `2007B4/SCL.xsd`, `2007B1/SCL.xsd` (directory prefix): keeps IEC's own file names, so a multi-file schema keeps working (`2007B4/SCL_BaseTypes.xsd` next to `2007B4/SCL.xsd`, includes resolved within the prefix). Christian: nicer for the CoMPAS-style distributed schema case. **Leading candidate**, because it also answers Q3. Not yet checked: whether `/` in `docs` keys causes trouble in the shell (rename/close) or in save/download plugins.
   - NSDs: official NSD names already carry their own version (`IEC_61850-7-4_2007B3.nsd`), and that version is not the SCL release (Q1), so NSDs should **not** live under an SCL-release prefix.
3. **Single-file or multi-file XSDs?** The bundled XSDs are single flattened files (no `xs:include`). The official IEC SCL schema is several files (`SCL.xsd` including `SCL_*.xsd`). Either distributions supply flattened files under the well-known name, or the engine must resolve includes from other `docs` entries (natural with the directory-prefix naming in Q2). Not yet checked whether `xmlvalidate.js` can load several schema files.
4. **How to pick NSDs from the document.** The SCL root carries the SCL release, not the NSD release. Candidates: build names from the namespace declared in the document (`ldNs`/`lnNs`-style values, e.g. "IEC 61850-7-4:2007B"), then pick the highest loaded release with that prefix. I can't be sure of the exact namespace attributes and value formats per Edition; confirm against the standard (`iec-61850`) before designing. Ties to Q1.
5. **Exact match or fallback?** Today `scl-version.ts` maps several releases to one XSD (`2007`, `2007A`, `2007B1` → 2007B). With constructed names, either the document's exact name must be present (the distribution adds aliases), or the plugin falls back to the nearest lower release with the same version and revision. Exact match is simplest and matches "construct names you don't know about"; fallback is friendlier but hides mismatches.
6. **Transition.** Christian: plugins should not bundle defaults; distributions load them. Do we drop the bundled XSD/NSD modules in one step, or keep them as a temporary fallback until a distribution (and our demo) loads the files?
7. **Multi-version files.** Christian: "SCL demands that we correctly handle multi-version files, and at the same time makes it actively impossible to do so in line with the XML standard." An SCD can combine parts from different editions (e.g. an Edition 1 ICD's IED in an Edition 2 SCD) under the same namespace URI. Picking one XSD from the root's `version`/`revision`/`release` is therefore a simplification: mixed-edition parts can produce schema errors that are not real defects. Decide whether this is an accepted, documented limitation for now, or whether some parts should be validated against their own edition. For templates, choosing NSDs per declared namespace (Q4) already points that way.

**Implemented (where):**

- `src/validation/types.ts` — `Finding`, `ValidationOutcome` (completed | failed).
- `src/validation/schema/` — `scl-version.ts` (root-tag sniff → bundled XSD), `schema-validator.ts` (Blob worker, 15s load / 20s validate timeouts, worker terminated after each run).
- `src/validation/schema/generated/{xsd-assets,engine-assets}.ts` — **a copy, not a dependency:** nothing imports `xml-schema-validator` or `xmlvalidate.js` at build or run time. Generated once from `xml-schema-validator` at `e2d808e` (XSDs from `testfiles/schemas`, engine JS and WASM base64 from `xmlvalidate/`). Embedded because `oscd build` (tsc) copies no assets and the wrapper loads its worker/WASM by URL; string modules need no URLs and are cross-origin safe. Lazily imported. No generator script is kept in the repo, so updates are manual until the engine decision (see After the first iteration) is made. The XSD text differs slightly from `oscd-menu-validate/schema/schemas.ts` (unexplained, probably escaping); `xmlvalidate.js/dist` differs slightly from this copy (71917 vs 72289 bytes JS), not investigated.
- `src/validation-actions.ts`, `src/validation-report.ts` — toolbar section and report panel, with sibling specs.
- `src/oscd-editor-source.ts` — orchestration: report opens on findings or failure, closes on clean; stale report kept and flagged; tick hidden when text changes.

**Template validation slice (implemented):**

- `src/validation/template/` — `template-validator.ts` (`validateTemplate(text)`), `rules.ts` (sync port of `scl-template-validator` @ `d8f09ec`, issues carry the offending/owning element), `nsd.ts` (`createNsdLoader`: parse once, retry after a failed load; page-wide `loadNsd` on purpose), `source-index.ts` (start-tag scan → line/column per element of the **validated text**; if the scan and parse disagree, findings keep no location), `generated/nsd-assets.ts` (NSD 7-3, 7-4, 8-1 as strings).
- Regenerate NSDs with `node scripts/generate-nsd-assets.mjs [path-to-scl-template-validator]` (local checkout, not a dependency).
- Run is **failed** (not clean) for malformed text or SCL other than 2007B release > 3 (Edition 2.1+, matches upstream `release > 3`; see Q1). Selectors escape quotes in ids. Fixed upstream bug: "Expected is [object]" now names the expected CDC.
- UI: a "Checks" disclosure next to Validate selects Schema/Templates (default Schema only). Findings from all selected validators are merged, tagged `[validatorId]`; failures are listed per validator alongside findings, not instead of them. Any failure makes the badge read "Validation failed" (the count stays in the report header). `src/validation/run-validator.ts` turns a throwing validator into a failed outcome, so one broken check cannot block the run.
- Test trap: a failing `expect(domElement).to.equal(null)` makes chai serialize the element and the runner hangs ("did not finish", 0 tests). Assert counts or booleans instead.

**Open review issues** (part of the template validation job; both wait for the realignment):

- **T6 — Main-thread work.** The ~840 KB NSD parse and the rules run on the main thread; `setTimeout(0)` in `handleValidate` only allows one repaint first. After the realignment the NSD parse goes away; judge the rules' cost alone and choose a worker, batching (as upstream's `for await`), or accepting it with a measured cost.
- **T13 — Missing orchestration test.** No `oscd-editor-source.spec.ts` case covers two validators with merged findings, or a failure shown alongside findings (badge must read "Validation failed"). Write it against the new XSD/NSD inputs from `docs`.

## Support files from `docs` (realignment, 2026-11-30, not yet started)

**Source:** Christian Dinkel, 30/11/2026: give each XSD/NSD (and NSDoc etc.) a well-known filename that encodes version/revision; distributions load them into the shell's `docs` (the "bundle defaults in the plugin" part was withdrawn); plugins look them up by name. At runtime, always **construct** the filename from the edited document, so a plugin built for Edition 2.1 can validate an Edition 3.0 file once the distribution provides the matching schema.

**What this changes in our design:**

- **Data vs. code.** XSD and NSD files are data, supplied by the distribution through `docs`. The validation engine (`engine-assets.ts`: xmlvalidate JS + WASM) is code and stays bundled.
- **Validators take resources as input.** The portable module keeps no OpenSCD imports: `validateSchema(xml, xsd)` and `validateTemplate(text, nsd)` receive resolved resources. A small pure resolver (`docs: Record<string, XMLDocument>` + edited text → file names → documents) sits beside them; the plugin passes its `docs` property. A missing file is a **failed** run naming the file it looked for (e.g. "No `SCL_2007B4.xsd` loaded; the distribution must provide it").
- **Replace lookup tables with name construction.** `scl-version.ts` `versionToSchema` and the `release > 3` gate become "build the name, look it up". Unknown future editions work if the file is present (Q5 decides exact vs. fallback).
- **The shell already supports this.** `oscd-shell` keeps any name in `docs`, but only `editable` extensions (`cid icd iid scd sed ssd`) are listed as documents, so `.xsd`/`.nsd` entries stay out of the document picker. Distributions add them via `oscd-open` or by setting `docs`. Plugins only read; they never dispatch `oscd-open` for support files.
- **Cost.** NSDs arrive already parsed (`XMLDocument`), so the ~840 KB parse disappears from our path. The XSD must be serialized for the worker; cache the string by document identity (a `WeakMap`), not module-wide.
- **Coupling.** Cross-plugin and distribution coupling moves from code to a naming convention (Q2). Users can override a schema by opening a file with the same name; acceptable, maybe desirable.

**Impact on open items:**

- The page-wide `loadNsd` cache in `nsd.ts` goes away once NSDs come from `docs` (the `WeakMap` replaces it).
- T6: the NSD parse cost goes; the rules still run on the main thread, so T6 shrinks to "rules only".
- The NSD generator script and `generated/nsd-assets.ts` (and `generated/xsd-assets.ts`) are removed once the transition (Q6) completes.
- Demo: `demo/index.html` must load the support files into `docs` next to `sample.scd`. Specs need small fixture XSD/NSD docs instead of the bundled ones.

**Proposed order (to review; blocked on Q2, Q3, Q5, Q6):**

1. Refactor: validators accept the resolved XSD/NSD; still fed from the bundled modules. Behavior unchanged.
2. Add the name builder and `docs` resolver with specs (exact match, unknown future version, missing file → failed run).
3. Wire the plugin's `docs` into the resolver; load the support files in the demo.
4. Per Q6, remove the bundled XSD/NSD modules and the generator script.

**Open checks:** real cross-origin host load of the bundled build (only same-origin verified); worker reuse and cancel; "Errors: N" currently counts warnings too; optional comparison with `oscd-menu-validate` in the demo; one WebKit flake seen once in the "disables Apply after undo" test.

**Local validator checkouts** (references, not plugin dependencies):

- Schema: `/home/steren00/code/stee-re/xml-schema-validator`
- Template: `/home/steren00/code/stee-re/scl-template-validator`
- OCL: `/home/steren00/code/stee-re/ocl-validator`

## First usable iteration (implemented, see Status)

1. **Toolbar action, immediately before Apply.** Schema only at first; add the settings button when more checks exist.
   - **Trigger:** only a Validate click starts a run, never Apply, load or edits. It validates exactly the text the editor shows: the applied document when clean, the unapplied draft when dirty. Malformed XML needs no special handling: the engine reports it itself (see Schema below).
   - **Running:** the button shows a busy indicator and is disabled. Cancelling a run is a later exploration.
   - **Result:** clean shows a green tick and closes the report; findings show a red `Errors: N` and open the report. `Errors: N` can also toggle it. A run that could not complete (worker failure, unsupported schema) is shown as failed, not as clean.
   - **Stale results:** keep the report until the next Validate. Edits and Apply do not clear it, so users can fix errors one at a time. Hide the green tick once the document changes, since it no longer holds. Navigation may point at the wrong place after edits; accepted for now, revisit later (e.g. position tracking).
2. **Report below the editor.** Display the titles and messages the schema validator returns. Findings with a structured `line` are clickable (keyboard-operable button) and move the Ace cursor to that line; findings without a location stay plain. Do not infer positions from display strings. Navigation may be off for stale reports or multi-line start tags. Make the top edge draggable and keyboard-resizable; keep both panes usable and check that Ace redraws after resizing.
3. **Verify end to end without changing the validator.** Run a known schema-valid document, one with a known XSD violation, and malformed and empty text through Validate → schema worker → badge/report. Check multiple findings, worker failure, stale runs and cross-origin bundled worker/WASM loading as well as the dev server.

## Keep the validation logic portable

Validation is a standalone module inside this plugin (own folder, no Ace, Lit or OpenSCD imports) that the editor drives and reads state from. It takes the XML text plus a document name and returns findings, not Ace annotations or OpenSCD events. Schema validation uses the string directly, so reported lines match the editor; element-based validators (template) parse that same text. Keep the result small: validator ID, readable message, optional location with an explicit coordinate convention, and original diagnostic data where available. Record run failures separately from document findings, even if another validator succeeds. The plugin owns settings, staleness, badges and presentation; only its navigation layer translates locations to Ace rows. Keep this in the repo for now, written so it can be extracted later; no shared package, shell store or cross-plugin bus is needed.

**What oscd-menu-validate teaches (reference only):** we build our own module and do not import its code or UI. It shows today's behavior: `../oscd-menu-validate/oscd-menu-validate.ts` runs schema validation as a promise and consumes template findings in batches via `for await (… of validate(doc))`. Its menu may optionally be added to the demo for comparison.

- **Schema:** `../oscd-menu-validate/schema/validateSchema.ts` takes an `XMLDocument`, serializes it, selects a bundled XSD by version/revision/release, loads it into a Blob worker, validates, and terminates the worker even after timeout. Ours takes the string, with no serialization or parse. It sniffs `version`/`revision`/`release` from the root start tag with a regex, on every run (cheap, nothing to cache); no match or no bundled XSD is a failed run ("can't determine SCL version"), never findings.
  - **Probed (Node, bundled 2007B4 XSD, repo test files):** valid → `valid: true`. Schema violations → level 2 errors with `line`, `column: -1`, positive final code. Malformed XML → level 3 errors with line and column, final code `-1`, so the engine reports it itself. Empty string → `valid: false`, code `-1`, no message: treat as a failed run. `xsi:schemaLocation` is ignored (removing it is still valid), so there is no "missing XSD" error to catch. Editing `release` yields an ordinary fixed-value error, so retry-on-error to detect a changed version is not viable; the up-front sniff is. Preserve cross-origin asset loading. Both this adapter and the published wrapper flatten diagnostics to display strings. Even the underlying worker can return `column: -1` or a line at the end of a multiline start tag.
- **Template:** the validator works on XML elements, not source offsets. Preserve the actual offending element (or the existing owner for a missing child) when enriching the validator. Map it to the **validated text**, not a fresh serialization or the current draft. Do not infer identity from a repeated value or assume IDs are unique in an invalid document.

## UI choices to review

- **Resize:** For one horizontal divider, start with CSS Grid and a focusable separator controlling one row height (pointer + Up/Down keys, accessible name, value and bounds). CSS `resize` alone does not give the report a keyboard-operable top divider. [split-grid](https://github.com/nathancahill/split/tree/master/packages/split-grid) is a zero-dependency alternative with draggable gutters and per-row limits; keyboard/ARIA behavior still belongs to us. Use it if the layout grows beyond one divider. See the [window splitter pattern](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/).
- **Debug:** Keep the normal view as the error list. If raw inspection proves useful, let `oscd-editor-source-validator-debug` in localStorage expose a **Raw JSON** view in the same panel. Prefer selectable, read-only preformatted JSON first; a lazy read-only Ace JSON view adds highlighting at the cost of a second editor instance. Pretty-printed console output is a cheaper development-only alternative. Only stringify on demand; no unconditional logging of document diagnostics.

## After the first iteration

1. **Before enriching schema errors, decide whether to improve or replace the engine.** The current wrapper uses the older [openscd/xmlvalidate.js](https://github.com/openscd/xmlvalidate.js) build of libxml2 via WASM. When reliable locations become the goal, compare updating that stack with adopting a maintained browser XSD library. Candidates to evaluate, not selections: [xmllint-wasm](https://github.com/noppa/xmllint-wasm) and [xml-xsd_validator-browser](https://github.com/ferdisap/xml-xsd_validator-browser). Use representative SCL/XSDs to check diagnostic quality and browser deployment before changing engines.
2. Wire template validation into the same report and add validator selection. For navigation, map trustworthy schema locations or template elements to the **validated text**. Test repeated values, missing attributes, multiline tags and ambiguous locations; keep findings without a reliable target in the list.
3. Add sorting/filtering to the list and precise range underlines with explanatory tooltips where supported. Preserve Ace's existing XML syntax diagnostics. If source indexing is needed, build it once per validated text, not once per finding.
4. Integrate the OCL validator through the same adapter/settings/report path.
