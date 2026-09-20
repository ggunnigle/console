import { useEffect, useState } from "react";
import { recordedActivity, subscribeLive, LIVE_STEP_RUN, type Activity } from "./activity";

// Stands in for StreamStepEvents / Logs (docs/adrs/004): subscribe first,
// replay what is on record, then tail. The prototype has one live attempt.
export function useActivity(stepRunId: string): { records: Activity[]; live: boolean } {
  const [records, setRecords] = useState<Activity[]>([]);
  const live = stepRunId === LIVE_STEP_RUN;
  useEffect(() => {
    if (!live) { setRecords(recordedActivity(stepRunId)); return; }
    setRecords([]);
    return subscribeLive((a) => setRecords((r) => [...r, a]));
  }, [stepRunId, live]);
  return { records, live };
}
