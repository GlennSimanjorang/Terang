import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import { hashPassword, verifyPassword } from "../lib/server/password.ts";

const auth = readFileSync("lib/server/auth.ts", "utf8");
const match = auth.match(/DUMMY_PASSWORD_HASH\s*=\s*"([^"]+)"/);
assert.ok(match, "DUMMY_PASSWORD_HASH must be a string literal");
assert.equal(bcrypt.getRounds(match[1]), 12);

const legacyPassword = "legacy smoke password";
const legacyHash = await bcrypt.hash(legacyPassword, 4);
assert.equal(await verifyPassword(legacyPassword, legacyHash), true);
assert.equal(await verifyPassword(`${legacyPassword}!`, legacyHash), false);

const longPassword = `${"same-prefix-".repeat(8)}first-${"suffix".repeat(8)}`;
const distinctLongPassword = `${"same-prefix-".repeat(8)}other-${"suffix".repeat(8)}`;
const versionedHash = await hashPassword(longPassword);
assert.equal(await verifyPassword(longPassword, versionedHash), true);
assert.equal(await verifyPassword(distinctLongPassword, versionedHash), false);

console.log("Auth hash smoke passed for dummy, legacy bcrypt, and versioned long-password hashes.");
