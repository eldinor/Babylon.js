# Open Questions

These are the decisions most likely to affect the extraction plan. I do not need all of them answered before starting, but they will matter before the repo is finalized.

## Repo Strategy

- Should the new repository contain only the app, or also shared packages for optimizer logic?
- Do you want the initial extraction to preserve class components, or can I modernize toward hooks while migrating?

## Babylon Dependency Model

- The new app should target published Babylon npm packages immediately.
- The remaining decision is whether to pin to a specific Babylon release or stay loosely aligned with this fork's package versions.

## UI Strategy

- Should the new app keep Tweakpane for settings in v1?
- Or should I plan to replace it with native React UI during the remake?

## Feature Scope

- Should screenshot comparison stay in v1?
- Should OBJ support stay in v1, or should v1 focus only on glTF and GLB?
- Should material variants stay in v1?

## Delivery Strategy

- Do you want me to prepare docs only first, then scaffold the new app?
- Or should I move straight from docs into creating the Vite app in `packages/tools/newsandbox`?

## Recommended Default Answers

If you want me to keep momentum without waiting, my recommended defaults are:

- app-only repo first
- published Babylon npm packages
- keep Tweakpane in v1
- keep screenshot compare in v1
- keep OBJ support in v1
- keep variants if package imports make it straightforward
- scaffold the Vite app right after the docs
