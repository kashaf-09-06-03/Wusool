import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { checkAdmin, withdrawByCode } from "@/server/study";

export const dynamic = "force-dynamic";

/** POST /api/study/withdraw?key=… with form field `code`: withdraw and delete one participant. */
export const POST = route(async (req) => {
  const url = new URL(req.url);
  const key = url.searchParams.get("key");
  checkAdmin(key);
  const form = await req.formData();
  const code = String(form.get("code") ?? "");
  let msg: string;
  try {
    msg = `${withdrawByCode(code).code} withdrawn and deleted.`;
  } catch (e) {
    msg = e instanceof Error ? e.message : "Couldn’t withdraw.";
  }
  return NextResponse.redirect(new URL(`/study/admin?key=${encodeURIComponent(key!)}&msg=${encodeURIComponent(msg)}`, url), 303);
});
