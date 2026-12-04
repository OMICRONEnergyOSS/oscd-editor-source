# Source editor validation

**Status (2026-12-03):** Schema validation and the first template validation are implemented. Schema support files now come only from the shell's `docs` (`<prefix>/SCL.xsd`, nothing bundled; lint, `tsc --noEmit` and 62 tests green). The template validator still uses bundled NSDs and the wrong `release > 3` gate; its replacement is fully specified in **`NSD_VALIDATION_SPEC.md`** (the source of truth for NSD work: design, decisions, post-v1 tasks, implementation order). Not yet checked visually in the demo: the template slice. Reliable error navigation is a known limitation, not a requirement for this milestone.

Working agreement: git is read-only for the agent (the user stages and commits, and runs prettier). Verify with `npm run lint`, `npx tsc --noEmit`, `npm test`.

## Implemented

- `Finding` and `isProblem` live in `src/validation-report.ts`; `ValidationContext { docs }`, `ValidationOutcome` (completed | failed) and `Validate = (text, context)` in `src/validation/run-validator.ts`. The plugin passes `this.docs ?? {}`.
- `src/validation/schema/`: `scl-version.ts` (`sniffSclVersion` root-tag sniff; `schemaFileName` → `<prefix>/SCL.xsd`, a root without `version` → `2003`), `schema-validator.ts` (looks up `context.docs[name]`; missing → failed run naming the file; XSD serialized once per `XMLDocument` via a `WeakMap`; Blob worker, 15 s load / 20 s validate timeouts, worker terminated after each run).
- `src/validation/schema/generated/engine-assets.ts`: **a copy, not a dependency.** Engine JS and WASM base64 copied once from `xml-schema-validator` at `e2d808e`; embedded because `oscd build` copies no assets and string modules are cross-origin safe. Lazily imported, no generator, updated by hand. `xmlvalidate.js/dist` differs slightly (71917 vs 72289 bytes JS), not investigated.
- `src/validation/template/`: `template-validator.ts` (takes `{ docs }`; registry → planner → resolver → engine; issues become error findings tagged with their NSD, notes become info findings), `nsd-*.ts` (inference, registry, planner, resolver, engine), `xml-children.ts`, `source-index.ts` (start-tag scan → line/column per element of the validated text; if scan and parse disagree, findings keep no location).
- `src/validation-actions.ts`, `src/validation-report.ts`: toolbar section and report panel. `src/oscd-editor-source.ts`: orchestration (report opens on findings or failure, closes on clean; stale report kept and flagged; tick hidden when text changes). A "Checks" disclosure next to Validate selects Schema/Templates (default Schema only); findings are merged and tagged `[validatorId]`; failures are listed per validator beside findings; any failure makes the badge read "Validation failed". `src/validation/run-validator.ts` turns a throwing validator into a failed outcome.

## Support files from `docs` (decided; XSD side done 2026-12-01)

Distributions load support files into `docs`; plugins never bundle them and only read them. At runtime the name is **constructed** from the edited document, so unknown future versions work once a distribution provides the file.

- **XSD name:** `<prefix>/SCL.xsd`, prefix = the root's `version`+`revision`+`release`, verbatim, missing parts left out (`2007B/SCL.xsd`, `2007B4/SCL.xsd`); no `version` → `2003/SCL.xsd`. The directory prefix keeps IEC's own file names. **Exact match only**: a missing file is a failed run naming it; aliasing variants (`2007`, `2007A`, `2007B1`) is the distribution's job. Each file is **single and self-contained (flattened)**: the engine takes one in-memory schema (multi-file is later engine work). Owner of the convention: this plugin's README for now; propose it upstream later.
- **Accepted catch:** `oscd-menu-open` names a doc by `file.name` (no folder), so users cannot override a prefixed name through the Open menu; prefixed names come from a distribution's `docs`.
- **No bundled fallback**; the demo loads plain files from `demo/` into `docs`, specs use small fixture docs.
- **NSDs:** see `NSD_VALIDATION_SPEC.md`.
- **Demo resources:** `npm run demo:xsd` (`scripts/flatten-xsd.mjs <sourceDir> [targetDir=demo/support]`) turns CoMPAS-layout `SCL<prefix>/SCL.xsd` folders (not kept in the repo; fetch from `com-pas/compas-scl-xsd`) into `<prefix>/SCL.xsd`, inlining `xs:include`s in dependency order, copying IEC content verbatim; the merged root drops `finalDefault="extension"` and `SCL.xsd`'s own `SCL` element gets `final="extension"`. Verified with `xmllint` against the originals. NSDs in `demo/support` are the IEC files extracted unmodified.
- **Findings:** our old bundled 2007B XSD accepted `release="1"`; CoMPAS's 2007B does not, so `2007B1/SCL.xsd` needs its own file, not an alias.
- **Licence:** unclear whether a flattened XSD counts as a modification under the IEC CC-EULA; copyright text is kept. Clarify before publishing flattened files.

## Open items

- **T6 Main-thread work.** The template rules run on the main thread; `setTimeout(0)` in `handleValidate` allows one repaint first. After the NSD realignment, measure the rules alone, then choose a worker, batching, or accept.
- **T13 Missing orchestration test.** No `oscd-editor-source.spec.ts` case covers two validators with merged findings, or a failure beside findings (badge must read "Validation failed"). Write it against the new XSD/NSD inputs from `docs`.
- **Q7 Multi-version files.** An SCD can combine parts from different editions under one namespace URI, so one XSD chosen from the root is a simplification and can produce schema errors that are not real defects. Decide: documented limitation, or validate parts against their own edition (NSD side already does this per namespace).
- **Q8 Mapping manifest (parked).** A distribution-owned XML manifest in `docs` mapping constructed name → doc name, so one file serves several versions. Not needed now (the same `XMLDocument` can be stored under several names).
- **Q9 Sensible defaults.** Whether to offer default support files (separate optional package loaded by a distribution, or an opt-in loader). Decide after the NSD work.
- **Open checks:** the raw sources `demo/xsd/` and `demo/nsd/` were removed 2026-12-03 (so they no longer reach `dist/demo`); licence of publishing the flattened XSDs and IEC NSDs in `demo/support` still to clarify; real cross-origin host load of the bundled build (only same-origin verified); worker reuse and cancel; the badge reads "Errors: N" but counts warnings too; optional comparison with `oscd-menu-validate` in the demo.
- **Not done for the schema slice:** screenshot of badge/report in the demo, and the dev-server demo.

## Keep the validation logic portable

Validation is a standalone module inside this plugin (own folder, no Ace, Lit or OpenSCD imports) that takes XML text plus context and returns findings, not Ace annotations or OpenSCD events. Schema validation uses the string directly so reported lines match the editor; element-based validators parse that same text. A finding is small: validator ID, readable message, optional location with an explicit coordinate convention, original diagnostic data where available. Run failures are recorded separately from findings. The plugin owns settings, staleness, badges and presentation; only its navigation layer translates locations to Ace rows. Written so it can be extracted later; no shared package, shell store or cross-plugin bus.

- **Schema engine behaviour (probed):** valid → `valid: true`; violations → level 2 errors with `line`, `column: -1`; malformed XML → level 3 errors with line and column, final code `-1`; empty string → `valid: false`, no message (treat as a failed run). `xsi:schemaLocation` is ignored, so there is no "missing XSD" error to catch; editing `release` yields an ordinary fixed-value error, so the version is sniffed up front. Diagnostics may carry `column: -1` or a line at the end of a multiline start tag.
- **Template findings** must map to the **validated text**, not a fresh serialization or the current draft; never infer identity from a repeated value or assume IDs are unique.
- `oscd-menu-validate` is a reference only (we do not import its code): it runs schema validation as a promise and template validation in batches via `for await`.

## UI choices to review

- **Resize:** one horizontal divider; start with CSS Grid and a focusable separator (pointer + Up/Down keys, accessible name, value and bounds). CSS `resize` alone is not keyboard-operable. [split-grid](https://github.com/nathancahill/split/tree/master/packages/split-grid) is an option if the layout grows. See the [window splitter pattern](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/).
- **Debug:** normal view is the error list; if raw inspection proves useful, `oscd-editor-source-validator-debug` in localStorage exposes a read-only **Raw JSON** view in the same panel (stringify on demand only).

## After the NSD work

1. Decide whether to improve or replace the schema engine before enriching errors: the current wrapper uses the older [openscd/xmlvalidate.js](https://github.com/openscd/xmlvalidate.js) libxml2 WASM build. Candidates to evaluate, not selections: [xmllint-wasm](https://github.com/noppa/xmllint-wasm), [xml-xsd_validator-browser](https://github.com/ferdisap/xml-xsd_validator-browser).
2. Map trustworthy schema locations or template elements to the validated text for navigation; test repeated values, missing attributes, multiline tags; keep findings without a reliable target in the list.
3. Sorting/filtering, precise range underlines with tooltips; preserve Ace's XML syntax diagnostics; build the source index once per validated text.
4. Integrate the OCL validator through the same adapter/settings/report path.
5. Finish v1 with two short, clean docs linked from the README: how the schema validation works, and how the template (NSD) validation works (namespace → NSD → checks, with the LN → types tree from the spec).

## Resources and traps

- **Local checkouts** (references, not dependencies): schema `xml-schema-validator`, template `scl-template-validator`, OCL `ocl-validator`, under `~/code/stee-re/` on the original machine.
- **IOP files:** `~/code/sample-files/IOP-SCD` (26 SCDs, all SCL 2007B4). **Planner prototype and benchmark** (`plan.js`, `generate.py`, `bench.html`, `run.mjs`) live only in `~/.copilot/session-state/29a6ca5d-2668-42ab-a9ef-34f80a13a069/files/plan-bench/`; delete at wrap-up. Measured: about 5 µs per LN, a tenth of parse time (IOP 10 MB / 2265 LNs: plan 11–21 ms; synthetic 348 MB / 54300 LNs: 272–452 ms).
- **Test traps:** a failing `expect(domElement).to.equal(null)` makes chai serialize the element and web-test-runner hangs; assert counts or booleans. For single-file runs use a temporary wtr config. Stop async dev servers via their shell, not by name.
