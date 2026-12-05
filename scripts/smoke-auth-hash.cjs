const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const bcrypt = require("bcryptjs");

const auth = readFileSync("lib/server/auth.ts", "utf8");
const match = auth.match(/DUMMY_PASSWORD_HASH\s*=\s*"([^"]+)"/);
assert.ok(match, "DUMMY_PASSWORD_HASH must be a string literal");
const DUMMY_PASSWORD_HASH = match[1];

assert.equal(bcrypt.getRounds(DUMMY_PASSWORD_HASH), 12);
console.log("Dummy password hash uses bcrypt cost 12.");
