# Target Architecture

## High-Level Shape

The new repo should be a standard Vite React app with a normal DOM entry point.

Suggested top-level structure:

```text
newsandbox/
  src/
    app/
    components/
    features/
      viewer/
      optimizer/
      export/
      diagnostics/
    state/
    tools/
    styles/
    main.tsx
  public/
  package.json
  vite.config.ts
  tsconfig.json
```

## Recommended Runtime Split

### App shell

Responsible for:

- page layout
- top info bars
- settings panel visibility
- help panel visibility
- high-level error display

### Viewer feature

Responsible for:

- engine creation
- scene loading
- drag/drop and file input wiring
- camera preparation
- environment texture application
- dual viewport compare rendering
- inspector toggling

### Optimizer feature

Responsible for:

- source asset normalization to GLB when required
- transform list creation
- KTX2 conversion
- VRAM calculations
- writing optimized GLB
- returning optimized blob URL and metadata

### State layer

Responsible for:

- optimization settings
- current scene handle
- selected environment
- selected texture output mode
- export URL and source filename

This should become a typed app state model rather than a single mutable bag.

## Suggested Refactor Boundaries

### Extract first

- settings defaults and persistence
- transform pipeline builder
- KTX2 conversion helpers
- environment manager
- screenshot diff utilities

### Keep thin in components

- `RenderingZone` in the current app is too large.
- In the new repo, React components should mostly orchestrate hooks/services instead of embedding the full optimization pipeline.

## Vite-Specific Direction

- Use a normal `index.html` and `src/main.tsx`.
- Bundle Babylon through external npm imports, not injected global scripts.
- Prefer explicit side-effect imports for loaders/serializers/inspector.
- Keep static images in `src/assets` or `public` depending on whether they are imported or referenced directly.
