import { NextResponse } from "next/server";
import { APP_VERSION_ID } from "@/lib/app-version";

/** Which build is deployed right now. Polled by `UpdateNotice` in open tabs. */
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ id: APP_VERSION_ID }, { headers: { "Cache-Control": "no-store" } });
}
