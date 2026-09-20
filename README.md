# Steading

The console for the software factory: one web application that shows every service in the factory in one place and lets the operator act on what it shows.

> [!NOTE]
> Working title. The name lives in two constants and a module path, and changes when a better one turns up.

[Dagger](https://github.com/ivy/dagger) holds the plan and [mill](https://github.com/ivy/mill) does the work. Between them they record every fact worth knowing about a run, and every one of those facts reaches a person through a terminal, one command at a time. Steading reads both services directly, stores nothing of its own, and renders their facts as the loop they describe: the node, the plan, the commit, the verdict, the revise, the check, the merge, and what each cost.

Design first, code second. Read [docs/vision.md](docs/vision.md), then [docs/core-principles.md](docs/core-principles.md), [docs/domain-model.md](docs/domain-model.md), and [docs/architecture.md](docs/architecture.md). Decisions are in [docs/adrs/](docs/adrs/); milestones in [docs/roadmap.md](docs/roadmap.md).

## Status

Designed. The repository holds the documents, a paper test of the domain model, and tool configuration; no product code yet. The work is decomposed into dagger nodes across three projects, and the changes the two services need come first.

## The paper test

The domain model's two central derivations, what needs a person and how a run splits into rounds, computed over a hand-written workload in the real field names of both contracts:

```sh
python3 docs/paper-test/derive.py docs/paper-test/workload.json
```

[docs/paper-test/README.md](docs/paper-test/README.md) says what the output should show and why.

## Developing

Not yet. `mise install` puts every tool the build will use on `PATH`; the scaffold node in the backlog is what turns this directory into a build.
