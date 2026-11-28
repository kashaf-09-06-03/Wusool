import { route } from "@/server/http";
import { checkAdmin, conditionRows, eventRows, participantRows, toCsv } from "@/server/study";

export const dynamic = "force-dynamic";

/** Researcher export: ?key=…&what=conditions|participants|events[&format=json] */
export const GET = route(async (req) => {
  const url = new URL(req.url);
  checkAdmin(url.searchParams.get("key"));
  const what = url.searchParams.get("what") ?? "conditions";
  const rows = what === "participants" ? participantRows() : what === "events" ? eventRows() : conditionRows();
  if (url.searchParams.get("format") === "json") return { rows };
  return new Response(toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="wusool-study-${what}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
});
