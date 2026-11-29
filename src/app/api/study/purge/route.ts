import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { checkAdmin, purgeWithdrawn } from "@/server/study";

export const dynamic = "force-dynamic";

/** POST /api/study/purge?key=… : delete leftover outings and accounts of withdrawn participants. */
export const POST = route(async (req) => {
  const url = new URL(req.url);
  const key = url.searchParams.get("key");
  checkAdmin(key);
  const r = purgeWithdrawn();
  // Submitted from the researcher page's form: go back there.
  if ((req.headers.get("content-type") ?? "").includes("form")) return NextResponse.redirect(new URL(`/study/admin?key=${encodeURIComponent(key!)}&purged=${r.outings}`, url), 303);
  return r;
});
