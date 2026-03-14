# Dependency Audit

## What The Current App Depends On

### Runtime libraries

- `react`
- `react-dom`
- `tweakpane`
- `draco3dgltf`
- `meshoptimizer`
- `ktx2-encoder`

### GLB pipeline libraries

- `@gltf-transform/core`
- `@gltf-transform/functions`
- `@gltf-transform/extensions`
- `ktx-parse`

These are imported directly in the app code and are already close to what a standalone repo should keep.

### Babylon monorepo imports currently used in app code

- `core/*`
- `loaders/*`
- `serializers/*`
- `@dev/inspector`

These are the biggest migration boundary because they are currently resolved through the Babylon.js monorepo and webpack externals behavior.

## Build-time dependencies to remove

The new repo should not carry these patterns forward:

- `@dev/build-tools`
- monorepo webpack helpers
- legacy script-loader bootstrap in `public/index.js`
- webpack externals that assume `BABYLON` globals already exist

## Recommended Standalone Dependency Strategy

### Replace monorepo source imports with published npm packages

Target package direction:

- `@babylonjs/core`
- `@babylonjs/loaders`
- `@babylonjs/serializers`
- `@babylonjs/inspector`
- possibly `@babylonjs/materials` and `@babylonjs/gui` only if still needed after cleanup

This is now a fixed requirement for the remake, not an open choice.

### Keep as direct npm dependencies

- `react`
- `react-dom`
- `tweakpane`
- `@gltf-transform/core`
- `@gltf-transform/functions`
- `@gltf-transform/extensions`
- `meshoptimizer`
- `ktx2-encoder`
- `ktx-parse`
- `pixelmatch`

## Code Areas Most Coupled To The Monorepo

### Build/bootstrap coupling

- `packages/tools/sandbox/webpack.config.js`
- `packages/tools/sandbox/public/index.js`
- `packages/tools/sandbox/src/legacy/legacy.ts`

These should be deleted outright in the new app design.

### Runtime coupling

- imports from `core/*`, `loaders/*`, `serializers/*`
- inspector side-effect import in `globalState.ts`
- Babylon globals assumed by current boot process

## Migration Risk Areas

- Babylon package import paths will need to change across many files.
- The current app relies on some engine/loader side effects that may need explicit imports in Vite.
- KTX2, meshopt, and inspector integration should be tested early because they are more likely to break than basic scene loading.
- Some current features are implemented with direct DOM writes instead of React state, which makes copy-paste migration easy but cleanup migration trickier.
