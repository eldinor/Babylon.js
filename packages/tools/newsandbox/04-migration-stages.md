# Migration Stages

## Stage 1: Freeze The Product Boundary

Purpose:

- decide what the new app is and what it is not
- avoid dragging legacy modes into the rewrite

Work in this stage:

- confirm kept features
- confirm dropped features
- confirm target stack is Vite + React + TypeScript
- confirm whether this is app-only or app plus reusable library pieces

Done for now:

- reflector mode dropped
- 3dcommerce mode dropped
- legacy Babylon global bootstrap dropped
- Vite chosen
- Babylon runtime should come from published npm packages

Why this stage matters:

- it prevents us from over-migrating monorepo-specific behavior
- it lets the new repo be designed around the real product, not the old hosting setup

## Stage 2: Audit Current Coupling

Purpose:

- identify what blocks clean extraction

Work in this stage:

- map monorepo-only imports
- map build-only dependencies
- map runtime assumptions about globals
- map direct DOM manipulation that should eventually move into React state

Expected output:

- list of files to copy with minimal edits
- list of files to redesign instead of copy
- list of dependencies to replace with npm packages

Why this stage matters:

- this is where we separate code that is genuinely app logic from code that only exists because of the Babylon monorepo environment

## Stage 3: Create The Standalone Skeleton

Purpose:

- create a new repo shape that can host the extracted app cleanly

Work in this stage:

- scaffold Vite app
- add Babylon npm packages
- add glTF-transform and optimization libraries
- create `main.tsx`
- create initial layout shell
- create placeholder viewer and settings modules

Expected output:

- standalone app boots with Vite
- empty or basic Babylon canvas renders

Why this stage matters:

- it gives us a stable landing zone before we move complex optimization logic

## Stage 4: Migrate Viewer First

Purpose:

- restore the core ability to open and view assets before touching the optimizer

Work in this stage:

- move engine and scene setup
- move file input and drag/drop
- move camera framing logic
- move environment selection
- move wireframe and inspector toggles
- remove reflector and 3dcommerce branches while porting

Expected output:

- user can load supported assets and inspect them
- app works without global script bootstrapping

Why this stage matters:

- it reduces the debugging surface by proving rendering and package imports first

## Stage 5: Migrate The GLB Optimization Pipeline

Purpose:

- restore the main product value after viewer basics are stable

Work in this stage:

- port source blob handling
- port re-export to GLB for unsupported direct inputs
- port transform assembly
- port KTX2 conversion
- port KTX fix-up
- port output blob generation and download

Expected output:

- user can optimize and export a GLB in the new app

Why this stage matters:

- this is the highest-value feature and the highest-risk migration area

## Stage 6: Rebuild The Settings UI Cleanly

Purpose:

- keep the same capability while reducing the current component complexity

Work in this stage:

- move settings schema into typed config
- rebuild controls in React or keep Tweakpane behind an adapter
- centralize localStorage persistence
- remove scattered DOM string writes for status updates

Expected output:

- settings are easier to maintain
- optimization options are easier to test

Why this stage matters:

- the current implementation works, but it is tightly coupled and hard to evolve

## Stage 7: Harden And Package

Purpose:

- make the new repo ready for independent development

Work in this stage:

- smoke-test major formats
- validate KTX2 and meshopt paths
- add README and setup instructions
- add linting and basic CI if desired
- decide deployment target

Expected output:

- new repo is usable by someone who has never opened the Babylon monorepo

## Where I Should Ask You

I do not need to pause for every code move, but I should stop and ask when:

- a feature tradeoff changes product behavior
- a dependency has multiple viable standalone replacements
- a current feature looks broken or redundant and removing it is non-obvious
- the new repo should be shaped as both app and reusable packages
