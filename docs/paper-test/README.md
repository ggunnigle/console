# The paper test

The console's central query is **what needs me, and what did this run do**: the inbox and the rounds of a run. Both are derivations in `docs/domain-model.md` §Derived, and both are computed here over a hand-written workload in the real field names of `dagger.v1` and `mill.v1`, before any screen exists.

`workload.json` is one project with an epic, a gate, and a completed node; and nine runs of mill against it, covering every case in §Explanation: one that went through a revise round and finished, one parked on retries, one failed and then rerun, and further runs added for the cases the first three didn't reach — waiting, selecting, running-stalled, a park gated on another node, and a failed run not yet superseded.

```sh
python3 docs/paper-test/derive.py docs/paper-test/workload.json
```

Prints the inbox in its sort order and each run as rounds with a waterfall. Check it against what you know is true:

- The inbox holds the gates `widgets#4` and `widgets#12`, the parked runs `r-103` and `r-108`, and the failed run `r-107` — but nothing for `r-101`, the other failed run, because generation 2 of its node exists and is running.
- Run `r-100` has two rounds. Round 2 opens with `implement` attempt 2, whose cause is `review` attempt 1's verdict, and the superseded step runs are exactly `implement/1` and `review/1`.
- Run `r-102`, the rerun, is one round and is live.

If either statement is false and the workload is right, the derivation in the domain model is wrong. If the workload cannot express something the first week produced, the model is missing a field, and that is the finding.

The script is kept short and is not the console. `web/src/domain` holds the same functions in TypeScript, tested against this file.
