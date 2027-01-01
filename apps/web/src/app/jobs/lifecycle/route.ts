import { handleSchedule } from "@vercel/schedules";
import { runLifecycleJob } from "../../../lib/lifecycle-job";

const run = handleSchedule(async () => {
  console.log("lifecycle", JSON.stringify(await runLifecycleJob()));
});

/** The hourly job. On Vercel only the scheduler can call it (vercel.json); anywhere else it does not exist. */
export function POST(request: Request): Promise<Response> | Response {
  return process.env.VERCEL ? run(request) : new Response(null, { status: 404 });
}
