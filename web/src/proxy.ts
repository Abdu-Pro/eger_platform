import { NextRequest, NextResponse } from "next/server";
import { runtimeMode } from "@/domain/runtime-mode";
// Extra early protection. Hosted authorization must still be checked in the data layer.
export function proxy(request: NextRequest) {
  if (runtimeMode(process.env,request.headers.get("host"),request.headers.get("x-forwarded-host")) === "closed") {
    return new NextResponse(null,{status:403,headers:{"Cache-Control":"private, no-store, max-age=0","X-Robots-Tag":"noindex, noarchive"}});
  }
  return NextResponse.next();
}
export const config={matcher:["/:path*"]};
