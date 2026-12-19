# Duely — Plans

This directory holds the implementation roadmap and the live progress tracker. The project specification is [`../DUELY_MASTER_DOC.md`](../DUELY_MASTER_DOC.md); the technical and UI design reference is [`../DESIGN.md`](../DESIGN.md).

| File | Purpose |
|---|---|
| [`IMPLEMENTATION_ROADMAP.md`](./IMPLEMENTATION_ROADMAP.md) | Phased build order: objectives, tasks, technical considerations, dependencies, deliverables, completion criteria |
| [`progress.md`](./progress.md) | Live status: current phase, completed/pending work, known issues, blockers, required inputs, testing status, Code0 activities |

## Status legend

- `Not started` — no work begun.
- `In progress` — actively being implemented or verified.
- `Done` — deliverables exist **and** completion criteria (including tests/verification) are satisfied.
- `Blocked` — waiting on an external input (noted in `progress.md`).

## How the plan is used

1. Work proceeds phase by phase in roadmap order; later phases may be scaffolded only when they do not create rework.
2. Testing is part of each phase, not a separate afterthought. A phase is `Done` only when its tests/verification pass.
3. Code0 checkpoints (C1–C5) are embedded in the phases where the work happens. Work that depends on a checkpoint waits until the developer has run Code0 and the result has been independently verified and recorded in `CODE0_USAGE.md`.
4. `progress.md` is updated at every phase boundary or significant change, including blockers and inputs needed from the developer.
5. Scope changes require updating `DUELY_MASTER_DOC.md` / `DESIGN.md` first; do not let code and documents drift apart.
