# Scope

## Goal

Extract the current Sandbox-like GLB optimizer from `packages/tools/sandbox` into a separate repository and use the move as a cleanup opportunity, not just a file copy.

## In Scope

- React application shell
- Babylon.js-based 3D viewer
- drag and drop / file picker loading
- scene preview
- original vs optimized side-by-side compare view
- GLB export/download
- optimization settings UI
- glTF-Transform optimization pipeline
- KTX2 conversion flow
- screenshot comparison flow
- environment switching
- wireframe toggle
- material variants support if practical in the new dependency model

## Explicitly Out of Scope

The following are intentionally dropped and should not be carried into the new app:

- reflector mode
- 3dcommerce mode
- legacy global `BABYLON.Sandbox.Show` bootstrap

## Scope Notes

- The current app mixes viewer concerns and optimization concerns in one large component.
- The new repo should keep feature behavior where useful, but does not need to preserve the exact current file structure.
- The goal is not to preserve Babylon monorepo conventions. The goal is to produce a normal standalone app.

## Success Criteria

- The app runs independently of the Babylon.js monorepo.
- The app uses Vite for local development and bundling.
- The app no longer depends on `@dev/*` build tooling.
- The app no longer relies on loading Babylon globals from `public/index.js`.
- The app uses external npm imports for Babylon runtime packages.
- The user can load an asset, optimize it, preview it, and download the result.
