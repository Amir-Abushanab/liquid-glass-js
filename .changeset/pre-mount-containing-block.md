---
'@liquidglassjs/core': patch
---

The Astro `<LiquidGlass>` no longer paints its frame against the wrong box before its script runs. The surface, tint and rim are absolutely positioned against the root, and the root only gets a position from `mountGlass`, so server-rendered markup that painted first sized them against the nearest positioned ancestor: under a fixed, full-width header the frame flashed edge to edge on every page load. The adapter now marks its root `data-glass-pending`, the stylesheet gives a pending root `contain: paint` (a containing block that leaves `position` to the consumer), and `mountGlass` removes the marker once it has settled the position. Markup you server-render yourself can carry the same attribute.
