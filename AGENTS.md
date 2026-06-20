# Repository Guidelines

## Project Structure & Module Organization

This repo is a small Chrome Manifest V3 extension. Runtime files live in `src/` and are loaded directly by the browser.

- `src/manifest.json` declares permissions, popup wiring, and the background service worker.
- `src/background.js` owns proxy state reconciliation, context menu actions, export, import window launch, and badge updates.
- `src/popup.html`, `src/popup.js`, and `src/popup.css` implement the proxy profile UI.
- `src/import.html` and `src/import.js` implement JSON profile import.
- `src/icons/` contains extension and toolbar PNG icons generated from the source logo.
- `default.nix` defines the Nix shell tools. `.envrc` enables that shell through direnv.

There is no build output checked into the repo.

## Build, Test, and Development Commands

- `nix-shell`: enter the project shell with `bun`, `jfmt`, and `nixup` available.
- `package_chrome_webstore`: validate `src/` and write `dist/calcite-chrome-webstore-v<version>.zip`.
- `jfmt -w default.nix`: format the Nix expression after editing shell tooling.
- Load `src/` from `chrome://extensions` with Developer Mode and "Load unpacked" for local manual testing.
- Use the popup to add a profile, switch to Direct, export profiles, and import the exported JSON to validate the full extension flow.

There is no package manifest, bundler, or automated test command. If one is added, document it here and expose it through `default.nix`.

## Coding Style & Naming Conventions

JavaScript is plain browser JavaScript. Keep `"use strict";`, prefer `const` and `let`, and keep Chrome API calls explicit. Use camelCase for functions and variables, uppercase constants for storage keys or fixed sets, and short helper functions near the behavior they support.

HTML uses two-space indentation and simple semantic sections. CSS uses custom properties in `:root`, class selectors, and compact component blocks. Keep UI copy short because the popup is width constrained.

## Testing Guidelines

Until automated tests exist, test changes in Chrome against the unpacked `src/` directory. Cover proxy activation, Direct mode, editing an active profile, deleting an active profile, export, merge import, replace import, and browser startup reconciliation when touching related code.

If automated tests are introduced, prefer real browser tests over Chrome API mocks.

## Commit & Pull Request Guidelines

This repository has no commits yet, so no local convention exists. Use short imperative commit subjects such as `Add profile import validation`, and keep each commit focused.

Pull requests should include a concise behavior summary, manual test steps, any changed permissions in `src/manifest.json`, and screenshots or screen recordings for visible popup changes.
