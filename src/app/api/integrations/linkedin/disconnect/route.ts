import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { isSameOrigin, jsonError } from "@/lib/http/route-helpers";
import { disconnect } from "@/services/linkedin-connection";

/**
 * POST /api/integrations/linkedin/disconnect
 * Deletes the encrypted tokens, cancels pending scheduled publications and marks the account
 * DISCONNECTED. LinkedIn documents no token-revocation endpoint, so the response tells the owner how
 * to remove the app from LinkedIn settings as well.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  if (!isSameOrigin(request)) return jsonError(403, "Cross-site request blocked.");
  const result = await disconnect(user.id);
  return NextResponse.json(
    {
      ...result,
      note: "Tokens were deleted from this app. To also revoke access on LinkedIn: Settings & Privacy → Data privacy → Permitted services.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
