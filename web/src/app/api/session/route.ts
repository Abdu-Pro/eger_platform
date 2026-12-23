// No identity provider is connected. Never trust a preview role, cookie or header.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { authenticated: false, error: "auth_unavailable" },
    { status: 503, headers: { "Cache-Control": "private, no-store" } },
  );
}

// Do not report a successful revocation without an actual session provider.
export const DELETE = GET;
