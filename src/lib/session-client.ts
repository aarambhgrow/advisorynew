"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";

export type ClientUser = {
  id: string;
  name: string;
  email: string;
  kind: string;
  roles: string[];
  permissions: { code: string }[];
};

export function useSessionUser() {
  const [user, setUser] = useState<ClientUser | null>(null);
  useEffect(() => {
    api<{ user: ClientUser | null }>("/api/v1/auth/me").then((data) => setUser(data.user)).catch(() => setUser(null));
  }, []);
  return user;
}

export function can(user: ClientUser | null, code: string) {
  if (!user) return false;
  if (user.roles.includes("Super Admin")) return true;
  return user.permissions.some((permission) => permission.code === code);
}
