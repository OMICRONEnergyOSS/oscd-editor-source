[![Tests](https://github.com/OMICRONEnergyOSS/oscd-editor-source/actions/workflows/test.yml/badge.svg)](https://github.com/OMICRONEnergyOSS/oscd-editor-source/actions/workflows/test.yml) ![NPM Version](https://img.shields.io/npm/v/@omicronenergy/oscd-editor-source)

# OpenSCD Source (Markup) Editor

OpenSCD Editor Plugin which allows users to view the raw IEC 61850 SCL Markup (and edit it).

## Supported Features

### Editing

This plugin allows users to change or add anything they want directly to the SCL source. Think of this as an alternative to opening the file in Notepad. However, changes made are NOT directly changing the underlying document for performance reasons. To commit changes to the source, click the "Apply" button. This means changes made within the editor can be undone (and redone) using the standard undo/redo functionality. So its best to click "Apply" more frequently, rather than once at the end of a large edit so "undo's" are more incremental.

### Formatting

OpenSCD plugins don't typically add formatted markup to the SCL files, ordinarilly there is no need for it. However, if you want to use this plugin to view source, this feature makes reading the SCL more managable. Formatting edits the SCL within the editor which will then be committed to the document if you click Apply. So if you don't want to change the format of the underlying document, don't apply after formatting.
If you don't want to change the format of the entire file, clicking Format with only some code selected, will format just that code. Care needs to be taken to select tags completely. Partially selecting the start but not the end of an SCL element will lead to unexpected results.

### Find and replace

You can use Find and Replace by using using Ctrl-F (find) and Ctrl-H (Find & Replace) or using the search button in the toolbar.

### Code folding

Code folding is supported out of the box. There are convienence toolbar actions to collapse all code (except for root) and to expand all code too.

### Commands

The editor uses Ace through oscd-ui's `OscdAceEditor`. With focus in the editor, press F1 to see the available commands or Ctrl+, to change settings such as the theme. Editor settings are persisted in local storage.

### Validation

The Validate button checks the text shown in the editor (applied or not). Use
"Checks" next to it to choose the validators: Schema (XSD) and Templates
(data type templates against the IEC NSD files). Findings are listed in a
resizable report; clicking one moves the cursor to its line. A check that
could not run (for example a missing schema) is reported as "Validation
failed", never as valid.

### Validation support files

The plugin does not bundle SCL schemas. It reads them from the host's `docs`
(the open documents map every plugin receives), under a well-known name that
it builds from the edited document. The distribution (or the user) loads the
files into `docs`; any number of plugins can share them. Plugins only read
these entries; the shell keeps them out of the document picker.

**Schema name rule.** The name is `<prefix>/SCL.xsd`. The prefix is the SCL
root's `version`, `revision` and `release` attributes joined verbatim, leaving
out any that are missing:

| SCL root | Schema name |
|---|---|
| no `version` attribute (Edition 1) | `2003/SCL.xsd` |
| `version="2007" revision="B"` (Edition 2) | `2007B/SCL.xsd` |
| `version="2007" revision="B" release="4"` (Edition 2.1) | `2007B4/SCL.xsd` |
| `version="2007" revision="C" release="5"` (Edition 2.2) | `2007C5/SCL.xsd` |
| `version="2007" revision="C" release="1"` (a future edition) | `2007C1/SCL.xsd` |

- **No `version` means Edition 1.** The Edition 1 schema defines no version
  attributes on the root, so a root without `version` is looked up as
  `2003/SCL.xsd` (`2003` is the Edition 1 SCL namespace year).
- **Exact match only.** There is no fallback to a nearby version. If the
  name is not in `docs`, the schema check fails and names the file it looked
  for. To cover variants with one file (say `2007B1` with the `2007B` schema),
  load the same document under each name; it is serialized only once.
  Only do that when the schema really accepts those documents: the 2007B
  schema, for example, allows no `release` attribute.
- **One self-contained file.** The validation engine loads a single schema, so
  `SCL.xsd` must have no `xs:include`. The official IEC schemas are
  multi-file; flatten them with `npm run demo:xsd` (see Local demo).
- **Unknown future versions work** without a plugin update, as soon as the
  distribution provides the matching file.

**NSD files.** Template validation reads the IEC 61850-7-2/7-3/7-4 `.nsd`
files and the 8-1 `.snsd` files from `docs` too. Their names do not matter:
each file is identified by the `id`, `version`, `revision` and `release` in its
header, and the plugin picks the NSD for each LN's namespace. If a namespace
has no loaded NSD, the types of its LNs are not checked and the report says so.

## `<oscd-editor-source>`

## What is this?

This is an [OpenSCD](https://openscd.org) plugin. Start up a demo server with `npm run start` and see for yourself!

## Development

Install dependencies with `npm install`. The prepare script generates `.githooks/`
and configures this repository to use them for staged-file linting and commit
message checks. When replacing an existing hooks path, review the old hooks
before running `npm run prepare -- --force`.

Build the plugin with `npm run build`, or create a deployable plugin and demo
bundle with `npm run bundle`.

### Linting

To check lint rules, including code style, run:

```bash
npm run lint
```

To apply automatic ESLint fixes, run:

```bash
npm run format
```

The shared configuration uses ESLint Stylistic rather than Prettier.

### Testing with Web Test Runner

Integration tests cover document loading and refresh, editing, Apply, invalid XML,
undo, toolbar actions and editor settings in Chromium.

To build and execute a single test run:

```bash
npm run test
```

To run the tests in interactive watch mode:

```bash
npm run test:watch
```

The Playwright browsers matching oscd-tooling's pinned version must be installed.
The tooling's `oscd install-playwright` command installs browsers and system
dependencies; on Linux it may require elevated permissions.

### Tooling configuration

Build, bundling, lint, test, development-server and hook commands delegate to
[`@omicronenergy/oscd-tooling`](https://github.com/OMICRONEnergyOSS/oscd-tooling)
through the `oscd` CLI. Shared configs live in that package, not in this repo.
The local TypeScript and ESLint configs extend those defaults. The small Web Test
Runner extension preserves three-browser coverage; the shared default runs
Chromium only.

Custom-elements manifest generation is not enabled for this plugin.

### Local demo

```bash
npm run start
```

This starts the development server for `demo/index.html`. Use
`npm run start:bundle` to serve the bundled demo instead.

The demo loads the schemas from `demo/support/<prefix>/SCL.xsd` and the NSD
files from `demo/support/*.nsd` and `*.snsd` into `docs`, as a distribution
would. They were flattened from the multi-file IEC schemas
(CoMPAS layout, `SCL<prefix>/SCL.xsd`, for example from
`com-pas/compas-scl-xsd`). To regenerate or add a version, put its
`SCL<prefix>/` folder in a temporary source directory and run:

```bash
npm run demo:xsd -- <sourceDir> demo/support
```

Then add the name to the list in `demo/index.html`. The IEC files are subject
to the IEC CC-EULA; see `demo/support/Disclaimer.md`.

&copy; 2025 OMICRON electronics GmbH

## License

[Apache-2.0](LICENSE)
