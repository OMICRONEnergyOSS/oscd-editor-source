# NSD template validation — specification

Status: draft for review. Supersedes the NSD parts of `worklog.md`.

---

# Taxonomy

| Term            | Meaning                                                                                                                                                                | Where it lives                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **SCL version** | The SCL language version the file is written in: `version` + `revision` + `release`, e.g. `2007B4`. Selects the XSD.                                                   | `<SCL>` root attributes                                                                     |
| **IED version** | The SCL version an IED was originally created in. Missing attributes take the defaults of the file's schema, where it declares any (table in `nsd-namespace-inference.ts`).                                                      | `IED@originalSclVersion/Revision/Release`                                                   |
| **Namespace**   | The data model a part of the file follows: `<id>:<version><revision>`, e.g. `IEC 61850-7-4:2007B`. Never has a release. Selects the NSD.                               | LD: `ldNs`; LN: `lnNs`; data object: `dataNs`, `cdcNs` (as `DAI`s, or defaults in the type) |
| **NSD**         | A machine-readable definition of one namespace: its LN classes, data objects, CDCs. Identified by its header (`id`, `version`, optional `revision`, optional `release`). | A `.nsd` or `.snsd` entry in `docs`                                                         |
| **NSD release** | Which release of a namespace's NSD is loaded, e.g. `5` in `2007B` release 5. Not visible in the document.                                                              | `<NS release>`                                                                              |
| **Edition**     | Informal label (1, 2, 2.1, 3) for a generation of the standard. Prose and UI only, always next to the precise value; never in code logic.                              | —                                                                                           |

Trap: the SCL release (`4` in `2007B4`) and the NSD release are unrelated numbers.

---

# What this validator does, and why

## Purpose

Check that the `DataTypeTemplates` section conforms to the standard's data model: every logical node type contains the mandatory data objects of its class, every data object type has the mandatory attributes of its CDC, and so on. The standard's data model is published as NSD files.

## Why it must go through the IEDs

`DataTypeTemplates` carries no namespace of its own. A type is only "a 7-4:2007B logical node" because an IED's LN says so (`lnNs`, or `ldNs` on its LDevice). So we cannot validate templates in isolation; we start from the IEDs, find which namespace each LN follows, and validate the types that LN uses against that namespace's NSD.

## One file, many namespaces

A single SCD can mix namespaces at every level:

- IEDs from different editions (an old ICD merged into a newer SCD), so different default namespaces.
- LDevices with different `ldNs`; an LN may override with its own `lnNs`.
- Vendor or other-standard LNs (`GE Vernova 61850:2025`, 90-x, 61869-9) beside standard ones.
- Data objects inside a standard LN may declare their own `dataNs`/`cdcNs`.
- Many LNs, often in different IEDs, can point at the same type in `DataTypeTemplates`. If those LNs follow different namespaces, the type can be valid for one and invalid for another, so a type passing for one LN says nothing about the others.

Real files (IOP survey, 26 SCDs) split into 14–18 namespaces, mostly vendor or other standards. Validating everything against one fixed NSD would give false errors; so each LN is validated against the NSD of its own namespace.

## How it works

1. **Register.** Every `.nsd` and `.snsd` entry in the shell's `docs` property is read and registered by its header (root `NS` for data models, `ServiceNS` for the 8-1 service mapping); nothing is bundled and no file names are parsed. The registry is rebuilt on each run, so a user adding, replacing or removing an NSD takes effect on the next Validate.
2. **Plan.** Validation is planned IED by IED: find every LN in the IED and work out which namespace it follows. A namespace can be set at three levels, and the most specific wins:
   - **LN:** its own `lnNs`.
   - **LD:** the `ldNs` of its LDevice.
   - **IED:** nothing declared. A fallback we infer from the IED's original SCL version (`originalScl*`; missing attributes take the per-schema defaults table, never the SCL root's version) via the inference table. A convention, not defined by the standard.

   LNs with the same namespace, across all IEDs, form a group. Each group collects the types its LNs use (`LNodeType` → `DOType` → `DAType`) and which LN or data object uses which type.

3. **Resolve.** For each group, find the NSD for its namespace (latest loaded release), follow its `DependsOn` chain, and add the 8-1 NSD (control attributes).
4. **Check.** Validate the group's types against its NSD set, using the group's own usage context (e.g. the expected CDC of a data object comes from the LN that uses it in that group).
5. **Report.** Errors name the NSD used and the `docs` file it came from. Anything that could not be checked is reported as an info note, never as an error and never silently.

## Requirements and assumptions

- **No false errors from missing support files.** A namespace with no loaded NSD is "not checked" (info), including Edition 1, vendor and non-standard values (`7-4:2010`, bare `7-4:2007`); no guessing or normalising.
- **Latest loaded NSD release wins**. Loading a duplicate nsd (same id/version/revision/release, but different file name) wins over an existing NSD of the same version, revision & release, so a user-supplied file overrides distro supplied NSDs.
- **Inferred namespaces.** An SCL version (`version`/`revision`/`release`) does not point directly to a namespace, and no official mapping is known. When an LN declares no namespace, we infer one from the IED's SCL version using the inference table (see `nsd-namespace-inference.ts` below). The mapping is an inference from observed files, not from the IEC text, and is subject to change. A version not in the table has no default: undeclared parts are not checked, with a note.
- **Data-object namespaces.** A data object may declare its own namespace (`dataNs`, `cdcNs`). This is not supported initially: the data object is assumed to follow its LN's namespace. The only expected false errors are name clashes between a vendor data object and a standard one in the same LN, so this isn't considered a big limitation.

---

# Resolution rules (summary)

| Question               | Rule                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| LN's namespace         | `lnNs` → LDevice `ldNs` → IED version (`originalScl*`, per-schema defaults if missing) → inferred via the inference table. No table entry, or no loaded NSD for the result → not checked, note |
| Which NSD              | header match on `id` + `version` + `revision`; latest release; last duplicate wins                                                                                                         |
| Dependencies           | the group NSD's `DependsOn` chain; each release if loaded, else latest                                                                                                                     |
| 8-1 NSD                | latest loaded 8-1 across versions (version, then revision, then release); none → control-attribute checks skipped, note                                                                    |
| No NSD for a namespace | not checked, one note per namespace naming the IEDs                                                                                                                                        |
| Types no IED reaches   | not checked, one note with the count                                                                                                                                                       |

Details follow in the implementation sections.

---

# Part 1 — Template validation module

Pure TypeScript under `src/validation/`; no Ace, Lit or OpenSCD imports. Validates `DataTypeTemplates` against NSD files supplied in `docs`. Nothing is bundled.

## Pipeline

`validateTemplate(text, { docs })` in `template/template-validator.ts`:

1. Parse `text`. Not well-formed → outcome `failed`.
2. `buildNsdRegistry(docs)`.
3. `planNamespaces(doc, registry)` → groups + notes.
4. Per group: `resolveNsdSet(registry, namespace)`, then `checkTypes(...)`.
5. Map issues to `Finding`s (error, with `source`), notes to `Finding`s (info), locate elements in `text` using the shared `dom-to-source-mapper.ts`.
6. Outcome `completed`. Any exception → `failed` with its message.

No SCL-version gate. A document without `DataTypeTemplates` completes with no findings. Missing support files are never `failed`; they become notes.

## Files

```
src/validation/template/nsd-namespace-inference.ts
src/validation/template/nsd-registry.ts
src/validation/template/nsd-planner.ts
src/validation/template/nsd-resolver.ts
src/validation/template/nsd-validation-engine.ts   (from rules.ts)
src/validation/template/template-validator.ts      (orchestrates)
src/validation/dom-to-source-mapper.ts              (shared mapper)
```

Each has a sibling `*.spec.ts`.

## `nsd-namespace-inference.ts` — SCL version → namespace

Two const tables; everything else reads them. Basis and confidence as comments.

**1. IED defaults.** What an IED's missing `originalScl*` attributes mean depends on the schema of the file's SCL root version (`version`+`revision`+`release`, verbatim, missing parts left out). The values are copied from the XSDs, not read at run time. The XSD is not consulted.

| SCL root version | `originalSclVersion/Revision/Release` when missing | Basis (XSD)                                                    |
| ---------------- | -------------------------------------------------- | -------------------------------------------------------------- |
| `2003`           | not declared; IED has no version → no default      | attributes absent                                              |
| `2007B`          | none declared → no default                         | `use="optional"`, no `default`; no release attribute           |
| `2007B4`         | `2003` / `A` (release: never defaulted)            | `use="optional" default="…"`                                   |
| `2007C5`         | `2003` / `A` (release: never defaulted)            | `use="optional" default="…"` (checked in the XSD)              |
| other            | none (the unknown-key rule)                        | not verified                                                   |

The XSDs also default the release to `1`; we leave it out on purpose. A missing release means the release-less edition (`2007B` → Edition 2), not a guessed one.

An IED without a usable version has no default namespace: undeclared parts are not checked, with a note (same as an unknown key below). A new SCL edition needs a row here, after checking its XSD.

**2. SCL version → namespace.** Maps an SCL version string (an IED's `originalScl*`, after the defaults above) to its inferred 7-4 namespace (see "Inferred namespaces" above). Exact match only; each row lists the keys it covers.

| Edition | SCL version keys          | Inferred 7-4 namespace |
| ------- | ------------------------- | ---------------------- |
| 1       | `2003`, `2003A`, `2003A1` | `IEC 61850-7-4:2003`   |
| 2       | `2007B`                   | `IEC 61850-7-4:2007A`  |
| 2.1     | `2007B4`                  | `IEC 61850-7-4:2007B`  |
| 3       | —                         | unknown, not guessed   |

Unknown key → no default (see notes). `Edition` appears only in comments and UI text, always beside the precise value.

## `nsd-registry.ts` — what is loaded

`buildNsdRegistry(docs): NsdRegistry`, rebuilt on every run (root reads only).

- Candidates: every `docs` entry whose name ends in `.nsd` or `.snsd`. Root other than `NS` or `ServiceNS` → ignored, note.
- Identity from the header: `id`, `version`, optional `revision`, optional `release` (the 8-1 `2003` NSD has neither revision nor release). File names are never parsed. Other extensions are unsupported.
- Header reads cached per `XMLDocument` in a `WeakMap`. Safe because `docs` itself is re-read on every run (the shell may add, rename or delete entries, sometimes in place), and an NSD `XMLDocument` is never edited in place (only editable documents are); a re-added file is a newly parsed document.
- Identical id/version/revision/release: **the last entry in `docs` order wins**, silently.
- Each entry is registered under its **namespace string**, built once from the header: `<id>:<version><revision>`, e.g. `IEC 61850-7-4:2007A`, or `IEC 61850-8-1:2003` when there is no revision. Callers pass a namespace string; nothing is parsed or split afterwards.
- Entry: `{ id, version, revision?, release?, docName, doc }` (`docName` = the `docs` key). Two indexes: namespace → entries ordered by release then `docs` order; `id` → entries.
- `find(namespace, release?)`: that exact release if loaded, else the latest loaded release of the namespace. `latest(id)`: the latest entry of any version of `id`, ordered by version, then revision (none is lowest), then release (none is lowest). Used for 8-1.

"Latest" compares releases numerically; a missing release is lowest.

## `nsd-planner.ts` — which types are checked against which namespace

`planNamespaces(doc, registry): { groups, notes }`. Pure, one top-down walk (about 5 µs per LN).

**Effective namespace of an LN** (first that exists):

1. its `lnNs` (instance `DAI` in `DOI NamPlt`, else the default `Val` of its type),
2. its LDevice's `ldNs` (same lookup on `LLN0`),
3. the IED's original SCL version via `inferNamespace` in `nsd-namespace-inference.ts` (per-schema defaults for missing attributes),
4. none (unknown version) → not checked, note.

The chain is one function, `effectiveNamespace(ln)`. The SCL root's version is not a step in v1 (post-v1: unbound types and files without IEDs).

Walk every `IED > AccessPoint > (Server > LDevice > LN0|LN | LN)`.

**Groups:** LNs grouped by effective namespace string. A group holds the reachable types: `LNodeType` of its LNs, then `DOType` via `DO`/`SDO`, then `DAType` via `DA`/`BDA`. Reachability is memoised per type id; a type may sit in several groups.

**Context per group** (replaces "first referencing element"):

- per `DOType`: the `(LNodeType, DO name)` users in the group (gives the expected CDC),
- per `DAType`: the `(DOType, DA name)` users in the group.

The group key is `namespace` today and must be able to grow into `(namespace, DO set)` without reshaping the callers.

**Not checked in v1:** types no IED reaches; data objects with their own `dataNs`/`cdcNs` (validated in the LN's group); namespaces without a loaded NSD (this includes Edition 1, vendor and non-standard values such as `7-4:2010`; no normalising).

## `nsd-resolver.ts` — NSD set for a group

`resolveNsdSet(registry, namespace): { set?: { chain, nsd81? }, notes }`.

- Namespace → `registry.find(namespace)`: the group's NSD. No match → no set, note.
- **Chain:** the group's NSD followed by its transitive `DependsOn` NSDs (a standard group: 7-4 → 7-3 → 7-2). For each `DependsOn` the resolver builds the namespace string by concatenating its `id`, `version` and `revision`, and calls `registry.find(namespace, release)` (the release is honoured if loaded, else the latest). A dependency that can't be resolved → no set, note. Cycles are cut.
- 8-1: `registry.latest('IEC 61850-8-1')`. Absent → set without `nsd81`; control-attribute checks are skipped, note.

Nothing in the resolver names 7-4 or 7-3: any NSD found by namespace, vendor included, is used the same way.

## `nsd-validation-engine.ts` — the checks

`checkTypes(group, set): TemplateIssue[]` (issue = `{ title, detail, element }`). Logic ported from `scl-template-validator` (`rules.ts` today); only missing items and wrong CDCs are reported, only `presCond="M"`, no `EnumType` checks. Every lookup (LN class, base class, CDC, constructed attribute) searches `set.chain` in order and takes the first hit; this replaces the fixed `nsd74`/`nsd73` lookups.

- **Type references** (no NSD): `DO`/`SDO`, Enum/Struct `DA`/`BDA` without `type`; `type` pointing at nothing. Run once per type across groups.
- **LNodeType:** `lnClass` present; mandatory data objects of the LN class and its base classes exist.
- **DOType:** `cdc` present; mandatory CDC attributes exist, plus the 8-1 control attributes chosen by the default `ctlModel` (skipped without `nsd81`). **CDC match:** for each `(LNodeType, DO name)` user in the group, the DO's CDC in the LN class equals the DOType's `cdc`.
- **DAType:** for each `(DOType, DA name)` user in the group, mandatory sub-attributes from 8-1 (`Oper`/`SBOw`/`SBO`/`Cancel`, skipped without `nsd81`) or from the CDC's constructed attribute.

Findings from one type reached in several groups are tagged per group.

## Notes (info findings, no location)

One per cause, naming what was skipped and who is affected:

- NSD entry with an unsupported root (neither `NS` nor `ServiceNS`; ignored).
- Namespace without a loaded NSD: `IEC 61850-7-4:2003: no NSD loaded; 3 IEDs not checked (A, B, C)`.
- No default namespace for SCL version `X`; undeclared parts not checked (IEDs).
- A `DependsOn` of a group's NSD not resolved (names the NSD and the missing dependency).
- No 8-1 loaded; control-attribute checks skipped.
- `N` types not referenced by any IED, not checked.

## Findings

Severity `error`, message `title (detail)` as today, plus `source: { nsd, docName }`: the group's NSD as `IEC 61850-7-4:2007B (NSD release 5)` and its `docs` entry name. Notes are `info`. `source` names only the group's NSD, not the dependency or 8-1 files used (expand if the need arises).

## Out of scope for v1 (post-v1 tasks)

- Flag data objects with their own `dataNs`/`cdcNs` as possibly inaccurate.
- Pick the 8-1 that matches the group (the standard links them: each 8-1's `ApplicableServiceNS.AppNS` lists the 7-3 releases it applies to). v1 takes the latest 8-1; this is safe because 8-1 `2003A4` is the more lenient one: its `Cancel` is mandatory only for SBO control models (`MOsbo`), where `2003` requires it for every control model (`MOctrl`), and the AppNS of `2003A4` lists 7-3 `2007A` releases 2–3 and `2007B` releases 3–6 as applicable.
- Preferred behaviour when a user loads an earlier release of an NSD a later one already covers.
- Types reached only by unchecked LNs (no namespace, or no loaded NSD) and unbound types: decide whether, and against what, to check them. Candidates: checks that need no NSD (type references) for all types; the namespace-based checks for unbound types as below.
- Validate unbound types, and files with no IEDs at all, against the namespace inferred from the SCL root's version (inference table), reported in a separate "unbound" group. Also lets an IED without `originalScl*` fall back to the root, if wanted; the chain lives in one function (`effectiveNamespace`) in the planner, so this is a one-line change.
- Moving the checks off the main thread (re-measure first).

---

# Part 2 — Integration into the editor plugin

- **`Finding`** (in `validation-report.ts`): `severity` becomes `'error' | 'warning' | 'info'`; add `source?: { nsd: string; docName: string }`.
- **Orchestration:** `oscd-editor-source.ts` already passes `docs` through `ValidationContext`; no change beyond the new `Finding` fields.
- **Report (`validation-report.ts`):** shows `source` as a tooltip on the finding; renders `info` apart from errors.
- **Badge:** counts errors and warnings, not info notes. A run with only info notes shows the tick and does not open the report; a "N notes" hint is a possible later addition.
- **Removed:** the `release > 3` gate and `isSupportedVersion`, `template/nsd.ts` (`loadNsd`), `template/generated/nsd-assets.ts`, `scripts/generate-nsd-assets.mjs`, `rules.ts` (replaced by the engine).
- **Demo:** `demo/index.html` loads every `demo/support/*.nsd` and `*.snsd` into `docs`. The 8-1 files `IEC_61850-8-1_2003.snsd` and `IEC_61850-8-1_2003A4.snsd` are already in `demo/support`; the bundled 8-1 (`2003A2`) goes away with the generated assets.
- **README:** NSD section: identification by header (not file name), last duplicate wins, latest release wins, `DependsOn` release honoured if loaded, inference table, what is not checked and why.
- **Specs:** registry (identity from header, duplicates, latest, `DependsOn` fallback); planner (fallback chain, shared type in two groups, synthetic Edition 1 fixture → not checked, unknown SCL version); resolver (7-3 and 8-1 resolution, missing parts become notes); engine (ported cases plus context-driven CDC match and DAType); validator end to end; T13 orchestration spec (two validators, merged findings, failure beside findings, badge "Validation failed").
- **Order:** `nsd-namespace-inference` → registry → planner → resolver → `Finding` change → engine → validator → demo, README, cleanup. Run the verification commands after each step.

---
