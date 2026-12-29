import { catalog } from "@/server/catalog";
import { reading } from "@/domain/reading";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "Content-Type": "text/plain; charset=utf-8",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
export async function GET(request: Request) {
  if (new URL(request.url).search)
    return new Response(null, { status: 400, headers });
  try {
    const { items, connected } = await catalog();
    return new Response(reading(items, connected, new Date()), {
      headers: {
        ...headers,
        "Content-Disposition": 'attachment; filename="eger-public-v1.txt"',
        "X-Eger-Reading": "1",
      },
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
