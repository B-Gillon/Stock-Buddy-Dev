// /src/app/api/cron/store-sync/route.js
// Called by the database scheduler (see Settings -> Scheduler). Needs the scheduler's login.
// Answers at once and does the syncing afterwards, because a full sync can take minutes.
import { NextResponse, after } from "next/server";
import { cronAuthorized, runJob } from "@/lib/scheduledJobs";

export const maxDuration = 300;

async function run(request) {
  if (!(await cronAuthorized(request))) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const trigger = request.headers.get("x-trigger") === "schedule" ? "schedule" : "external";
  after(async () => { await runJob("store_sync", trigger); });
  return NextResponse.json({ success: true, started: true });
}

export const GET = run;
export const POST = run;
