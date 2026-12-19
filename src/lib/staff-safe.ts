type SecretBearing = {
  passwordHash?: unknown;
  mfaSecretEnc?: unknown;
  failedLoginCount?: unknown;
  lockedUntil?: unknown;
};

export function staffSafeUser<T extends SecretBearing>(user: T) {
  const rest = { ...user };
  delete rest.passwordHash;
  delete rest.mfaSecretEnc;
  delete rest.failedLoginCount;
  delete rest.lockedUntil;
  return rest;
}

export function staffSafeUsers<T extends SecretBearing>(users: T[]) {
  return users.map((user) => staffSafeUser(user));
}
