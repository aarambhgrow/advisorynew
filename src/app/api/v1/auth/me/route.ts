import { jsonOk } from "@/lib/http";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getEffectivePermissions } from "@/lib/rbac";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return await jsonOk({ user: null });
  const permissions = user.kind === "STAFF" ? await getEffectivePermissions(user.id) : [];
  return await jsonOk({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      kind: user.kind,
      roles: user.roleNames,
      csrfToken: user.csrfToken,
      mfaEnabled: user.mfaEnabled,
      mfaVerified: user.mfaVerified,
      permissions,
    },
  });
}
