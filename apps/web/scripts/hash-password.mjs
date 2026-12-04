// Prints a password hash for LOGBEAM_ADMIN_PASSWORD_HASH. Same format as lib/password.ts.
// Usage: pnpm --filter @logbeam/web hash-password 'your password'
import { randomBytes, scryptSync } from "node:crypto";

const password = process.argv[2];
if (!password || password.length < 10) {
  console.error("Usage: hash-password '<password of at least 10 characters>'");
  process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
console.log(["scrypt", 16384, 8, 1, salt.toString("base64url"), hash.toString("base64url")].join(":"));
