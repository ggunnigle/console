#!/usr/bin/env python3
"""The console's central query over a hand-written workload: what needs me, and what did each run do.

Implements docs/domain-model.md §Derived, in the real field names. Throwaway; under a hundred lines.
"""
import json
import sys
from datetime import datetime

w = json.load(open(sys.argv[1]))
now = datetime.fromisoformat(w["now"])
ts = lambda s: datetime.fromisoformat(s) if s else now
nodes = {n["id"]: n for n in w["nodes"]}
runs = {r["id"]: r for r in w["runs"]}


# --- Attention (§Derived › Attention) -------------------------------------------------------
def attention():
    items = []
    for n in w["nodes"]:
        if n["assignee_kind"] == "user" and n["ready"]:
            via = [r["id"] for r in w["runs"] if r.get("gate_node_id") == n["id"]]
            items.append((0, n.get("created_at", ""), "gate", n["reference"], f"filed by run {via[0]}" if via else ""))
    latest = {}
    for r in w["runs"]:
        latest[r["node_ref"]] = max(latest.get(r["node_ref"], 0), r["generation"])
    for r in w["runs"]:
        if r["status"] == "parked":
            items.append((1, r["created_at"], "parked", r["id"], f"{r['node_ref']} · {r['parked_reason']}"))
        if r["status"] == "failed" and r["generation"] == latest[r["node_ref"]] and nodes[r["node_id"]]["status"] == "open":
            items.append((2, r["created_at"], "failed", r["id"], r["node_ref"]))
    for f in w["status_findings"]:
        items.append((3, "", "finding", f, ""))
    return sorted(items)


# --- Rounds (§Derived › Round) ----------------------------------------------------------------
def rounds(run_id):
    steps = sorted((s for s in w["step_runs"] if s["run_id"] == run_id), key=lambda s: s["started_at"])
    out, cur, cause = [], [], None
    for s in steps:
        if s["feedback_from"]:
            out.append((cause, cur))
            cur, cause = [], s["feedback_from"]
        cur.append(s)
    out.append((cause, cur))
    return out


def totals(steps):
    t = {}
    for s in steps:
        for m in s["totals"]:
            t[m["model"]] = t.get(m["model"], 0) + m["input_tokens"] + m["output_tokens"]
    return t


def waterfall(run_id):
    r = runs[run_id]
    t0 = ts(r["created_at"])
    print(f"\n{r['id']}  {r['node_ref']}  gen {r['generation']}  {r['status']}  {ts(r['ended_at']) - t0}  by {r['worker_ref']}")
    by_id = {s["id"]: s for s in w["step_runs"]}
    for i, (cause, steps) in enumerate(rounds(run_id), 1):
        live = " (live)" if i == len(rounds(run_id)) else ""
        head = f"  round {i}{live}"
        if cause:
            c = by_id[cause]
            head += f"  ← caused by {c['step_name']}/{c['attempt']}: {c['evidence']['verdict']['decision']}, {len(c['evidence']['verdict']['findings'])} finding(s)"
        print(head)
        for s in steps:
            start, end = (ts(s["started_at"]) - t0), (ts(s["ended_at"]) - t0)
            ev = s.get("evidence", {}).get("kind", s.get("exit", {}).get("reason", ""))
            flag = "  !! running outside the live round" if s["status"] == "running" and live == "" else ""
            print(f"    {s['step_name']}/{s['attempt']:<2} {s['kind']:<11} {s['status']:<10} {str(start)[:-3]:>8}–{str(end)[:-3]:<8} {ev:<8} {totals([s])}{flag}")


# --- Progress (§Derived › Progress) -----------------------------------------------------------
def progress(epic_id):
    kids, frontier = [], [epic_id]
    while frontier:  # descendants, not children: an epic's epics count too
        parent = frontier.pop()
        for n in w["nodes"]:
            if n["parent_id"] == parent:
                kids.append(n); frontier.append(n["id"])
    done = sum(1 for n in kids if n["status"] == "done")
    total = sum(1 for n in kids if n["status"] != "dropped")
    return done, total


print("INBOX")
for _, age, kind, key, detail in attention():
    print(f"  {kind:<8} {key:<12} {detail}")

for rid in runs:
    waterfall(rid)

d, t = progress("n-1")
print(f"\nwidgets#1 progress: {d}/{t} done")
