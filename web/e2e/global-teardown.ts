// Undoes global-setup.ts: the steading binary, skift serve, mill serve, the
// podman container, and the run's temp directory. Global setup and
// teardown share the CLI's own process, not a worker's, so the pids and
// paths setup discovered are read back from process.env rather than an
// import — Playwright loads the two files as separate modules.
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import type { State } from "./global-setup";
import { stopByPid } from "./services";

export default async function globalTeardown(): Promise<void> {
  const raw = process.env.STEADING_E2E_STATE;
  if (!raw) return; // global setup never got far enough to leave anything running

  const state = JSON.parse(raw) as State;

  await Promise.all([stopByPid(state.steadingPid), stopByPid(state.millPid), stopByPid(state.skiftPid)]);
  execFileSync("podman", ["rm", "-f", state.containerName], { stdio: "ignore" });
  rmSync(state.servicesDir, { recursive: true, force: true });
}
