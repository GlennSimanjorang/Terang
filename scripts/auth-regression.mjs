import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import { runIsolatedRegression } from "./content-regression.mjs";

const iterations = 10;
const hash = (token) => createHash("sha256").update(token).digest("hex");
const password = () => randomBytes(24).toString("hex");
const statuses = (responses) => responses.map(({ status }) => status).sort((left, right) => left - right);

function expect(response, status, code) {
  assert.equal(response.status, status, `HTTP ${response.status} ${response.body?.error?.code ?? ""}; expected ${status} ${code ?? ""}`);
  assert.equal(response.body.success, status < 400);
  if (code) assert.equal(response.body.error.code, code);
  return response.body.data;
}

async function paired(index, first, second) {
  if (index % 2 === 0) return Promise.all([first(), second()]);
  const [right, left] = await Promise.all([second(), first()]);
  return [left, right];
}

async function authRegression({ db, request, origin, token, mail, webhookState, authSecret, adminEmail, adminPassword }) {
  const auth = "/api/v1/auth";
  const users = "/api/v1/admin/users";
  const post = (path, body, bearer) => request(path, { method: "POST", body, token: bearer });
  const patch = (path, body, bearer) => request(path, { method: "PATCH", body, token: bearer });
  const login = (email, value) => post(auth + "/login", { email, password: value });
  const loginOk = async (email, value) => expect(await login(email, value), 200);
  const me = (bearer) => request(auth + "/me", { token: bearer });
  const refresh = (credentials) => post(auth + "/refresh", { refreshToken: credentials.refreshToken });
  const logout = (credentials, bearer = credentials.accessToken) =>
    post(auth + "/logout", { refreshToken: credentials.refreshToken }, bearer);
  const logoutAll = (credentials) => post(auth + "/logout-all", undefined, credentials.accessToken);
  const forgot = (email) => post(auth + "/forgot-password", { email });
  const reset = (token, newPassword) => post(auth + "/reset-password", { token, newPassword });
  const accept = (token, password) => post(auth + "/accept-invite", { token, password });
  const invite = async (email, role = "editor") =>
    expect(await post(users, { email, name: "Auth regression account", role }, token), 201);
  const mailToken = (email, path) => {
    const latest = mail.findLast((message) => message.to === email && message.text.includes(path + "?"));
    assert.ok(latest, "Expected loopback mail");
    const value = new URL(latest.text.match(/http[^\s]+/)[0]).searchParams.get("token");
    assert.ok(value, "Expected mail credential");
    return value;
  };
  const session = async (credentials) => {
    const row = await db.session.findUniqueOrThrow({ where: { refreshTokenHash: hash(credentials.refreshToken) } });
    assert.ok(row.refreshTokenHash !== credentials.refreshToken && row.refreshTokenHash.length === 64);
    return row;
  };
  const live = (userId) => db.session.count({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } } });
  const revoked = async (credentials) => {
    expect(await me(credentials.accessToken), 401, "UNAUTHORIZED");
    assert.ok((await session(credentials)).revokedAt);
  };
  const verifyLink = async (predecessor, successor) => {
    const previous = await session(predecessor);
    const next = await session(successor);
    assert.equal(previous.replacedBySessionId, next.id);
    assert.equal(previous.userId, next.userId);
    assert.ok(previous.revokedAt && previous.lastUsedAt);
    assert.ok(next.expiresAt.getTime() - next.createdAt.getTime() > 6 * 24 * 60 * 60 * 1000);
  };

  expect(await me(token), 200);
  expect(await me(), 401, "UNAUTHORIZED");
  expect(await me("malformed"), 401, "UNAUTHORIZED");
  expect(await login(adminEmail, password()), 401, "INVALID_CREDENTIALS");
  expect(await login("missing@example.invalid", password()), 401, "INVALID_CREDENTIALS");

  const email = "auth-editor@example.invalid";
  const pendingEmail = "mail-recovery@example.invalid";
  webhookState.mailFailure = { statusCode: 401, name: "invalid_api_key", message: "Invalid fixture key" };
  const creation = await post(users, { email: pendingEmail, name: "Mail <fixture> & test", role: "editor" }, token);
  const pending = expect(creation, 201);
  assert.deepEqual(creation.body.meta.delivery, { status: "failed", reason: "authentication" });
  assert.equal(pending.status, "invited");
  expect(await post(users, { email: pendingEmail, name: "Duplicate fixture", role: "editor" }, token), 409, "EMAIL_EXISTS");
  for (const [failure, reason] of [
    [{ statusCode: 403, name: "validation_error", message: "The fixture domain is not verified." }, "sender_unverified"],
    [{ statusCode: 403, name: "validation_error", message: "You can only send testing emails to your own email address." }, "testing_recipient"],
    [{ statusCode: 422, name: "validation_error", message: "Fixture request rejected." }, "rejected"],
    [{ statusCode: 429, name: "rate_limit_exceeded", message: "Too many requests." }, "rate_limit"],
    [{ statusCode: 429, name: "daily_quota_exceeded", message: "Quota exceeded." }, "quota"],
    [{ statusCode: 503, name: "service_unavailable", message: "Service unavailable." }, "unavailable"],
    ["disconnect", "connection"],
    ["missing-id", "rejected"],
  ]) {
    webhookState.mailFailure = failure;
    const resend = await post(users + "/" + pending.id + "/resend-invite", undefined, token);
    assert.equal(expect(resend, 200).user.id, pending.id);
    assert.deepEqual(resend.body.meta.delivery, { status: "failed", reason });
  }
  const recovery = await post(users + "/" + pending.id + "/resend-invite", undefined, token);
  assert.equal(expect(recovery, 200).user.id, pending.id);
  assert.deepEqual(recovery.body.meta.delivery, { status: "accepted" });
  assert.equal(await db.user.count({ where: { email: pendingEmail } }), 1);
  const recoveredPassword = password();
  const delivered = mailToken(pendingEmail, "/accept-invite");
  const resendMail = mail.findLast(message => message.to === pendingEmail);
  assert.equal(resendMail.from, "TERANG <fixture@example.invalid>");
  assert.equal(resendMail.subject, "Undangan baru TERANG CMS");
  assert.ok(resendMail.html.includes("Mail &lt;fixture&gt; &amp; test"));
  assert.ok(resendMail.text.includes("72 jam"));
  expect(await accept(delivered, recoveredPassword), 200);
  expect(await accept(delivered, recoveredPassword), 400, "INVALID_TOKEN");
  await loginOk(pendingEmail, recoveredPassword);
  webhookState.mailFailure = { statusCode: 503, name: "service_unavailable", message: "Service unavailable." };
  assert.deepEqual(expect(await forgot(pendingEmail), 202), expect(await forgot("mail-unknown@example.invalid"), 202));
  expect(await forgot(pendingEmail), 202);
  assert.ok(mail.findLast(message => message.to === pendingEmail).text.includes("Abaikan email ini"));
  expect(await reset(mailToken(pendingEmail, "/reset-password"), password()), 200);
  console.log("PASS rejected invite remains recoverable, duplicate prevention, resend delivery results and generic reset failure");

  const editor = await invite(email);
  const firstInvite = mailToken(email, "/accept-invite");
  let record = await db.user.findUniqueOrThrow({ where: { id: editor.id } });
  assert.equal(record.status, "invited");
  assert.ok(record.inviteTokenHash === hash(firstInvite) && record.passwordHash === null);
  const link = new URL(mail.findLast(message => message.to === email).text.match(/https?:\/\/\S+/)[0]);
  assert.equal(link.origin, origin);
  assert.equal(link.pathname, "/cms/accept-invite");
  assert.equal((await fetch(link, { signal: AbortSignal.timeout(30_000) })).ok, true, "The invitation page should be reachable");
  expect(await accept(password(), password()), 400, "INVALID_TOKEN");
  await db.user.update({ where: { id: editor.id }, data: { inviteExpiresAt: new Date(0) } });
  expect(await accept(firstInvite, password()), 400, "INVALID_TOKEN");
  expect(await login(email, password()), 401, "INVALID_CREDENTIALS");
  expect(await patch(users + "/" + editor.id, { status: "active" }, token), 409, "CONFLICT");
  expect(await post(users + "/" + editor.id + "/resend-invite", undefined, token), 200);
  const latestInvite = mailToken(email, "/accept-invite");
  expect(await accept(firstInvite, password()), 400, "INVALID_TOKEN");
  const original = password();
  const editorLogin = expect(await accept(latestInvite, original), 200);
  expect(await accept(latestInvite, original), 400, "INVALID_TOKEN");
  expect(await post(users + "/" + editor.id + "/resend-invite", undefined, token), 409, "CONFLICT");
  expect(await request(users, { token: editorLogin.accessToken }), 403, "FORBIDDEN");
  expect(await patch(users + "/" + editor.id, { role: "admin" }, editorLogin.accessToken), 403, "FORBIDDEN");
  for (const body of [{ role: "editor" }, { status: "disabled" }]) {
    const admin = expect(await me(token), 200);
    expect(await patch(users + "/" + admin.id, body, token), 403, "CANNOT_MODIFY_SELF");
  }
  record = await db.user.findUniqueOrThrow({ where: { id: editor.id } });
  assert.equal(record.status, "active");
  assert.equal(record.inviteTokenHash, null);
  assert.equal(editorLogin.expiresIn, 900);

  const expired = await new SignJWT({ sub: editor.id, sid: (await session(editorLogin)).id, type: "access" })
    .setProtectedHeader({ alg: "HS256" }).setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(new TextEncoder().encode(authSecret));
  expect(await me(expired), 401, "UNAUTHORIZED");
  const expiredRefresh = await loginOk(email, original);
  await db.session.update({ where: { id: (await session(expiredRefresh)).id }, data: { expiresAt: new Date(0) } });
  expect(await refresh(expiredRefresh), 401, "INVALID_REFRESH_TOKEN");
  expect(await refresh({ refreshToken: password() }), 401, "INVALID_REFRESH_TOKEN");
  console.log("PASS active login, access validation, invitation resend and activation, role and self restrictions");

  // Construct an invited-account fixture with credentials to verify both gates independently.
  const inactive = await loginOk(email, original);
  await db.user.update({ where: { id: editor.id }, data: { status: "invited" } });
  expect(await me(inactive.accessToken), 401, "UNAUTHORIZED");
  expect(await refresh(inactive), 401, "INVALID_REFRESH_TOKEN");
  await db.user.update({ where: { id: editor.id }, data: { status: "active" } });
  expect(await patch(users + "/" + editor.id, { status: "disabled" }, token), 200);
  expect(await post(users + "/" + editor.id + "/resend-invite", undefined, token), 409, "CONFLICT");
  await revoked(inactive);
  expect(await refresh(inactive), 403, "ACCOUNT_DISABLED");
  expect(await login(email, original), 403, "ACCOUNT_DISABLED");
  assert.equal(await live(editor.id), 0);
  expect(await patch(users + "/" + editor.id, { status: "active" }, token), 200);
  const independent = await loginOk(email, original);
  const root = await loginOk(email, original);
  const rotated = expect(await refresh(root), 200);
  const tail = expect(await refresh(rotated), 200);
  await verifyLink(root, rotated);
  await verifyLink(rotated, tail);
  expect(await refresh(root), 401, "REFRESH_TOKEN_REUSED");
  await revoked(tail);
  expect(await refresh(tail), 401, "INVALID_REFRESH_TOKEN");
  expect(await me(independent.accessToken), 200);

  const refreshFirst = await loginOk(email, original);
  const successor = expect(await refresh(refreshFirst), 200);
  expect(await logout(refreshFirst), 200);
  await revoked(successor);
  const logoutFirst = await loginOk(email, original);
  expect(await logout(logoutFirst), 200);
  expect(await refresh(logoutFirst), 401, "INVALID_REFRESH_TOKEN");
  assert.equal((await session(logoutFirst)).replacedBySessionId, null);
  expect(await me(independent.accessToken), 200);
  console.log("PASS session family replay isolation, active status and both sequential logout orderings");

  let logoutRotated = 0;
  for (let index = 0; index < iterations; index++) {
    const family = await loginOk(email, original);
    const replies = await Promise.all([refresh(family), refresh(family)]);
    assert.deepEqual(statuses(replies), [200, 401]);
    const next = expect(replies.find(({ status }) => status === 200), 200);
    expect(replies.find(({ status }) => status === 401), 401, "REFRESH_TOKEN_REUSED");
    await verifyLink(family, next);
    await revoked(next);
    expect(await me(independent.accessToken), 200);

    const target = await loginOk(email, original);
    const [rotation, signout] = await paired(index, () => refresh(target), () => logout(target));
    expect(signout, 200);
    if (rotation.status === 200) {
      logoutRotated++;
      const replacement = expect(rotation, 200);
      await verifyLink(target, replacement);
      await revoked(replacement);
      expect(await refresh(replacement), 401, "INVALID_REFRESH_TOKEN");
    } else {
      expect(rotation, 401, "INVALID_REFRESH_TOKEN");
      assert.equal((await session(target)).replacedBySessionId, null);
    }
    await revoked(target);
    expect(await me(independent.accessToken), 200);
  }
  console.log(`PASS concurrent refresh and single logout (10 each, ${logoutRotated} rotations won first)`);

  let allRotated = 0;
  let allRetries = 0;
  for (let index = 0; index < iterations; index++) {
    const target = await loginOk(email, original);
    const peer = await loginOk(email, original);
    const [rotation, signout] = await paired(index, () => refresh(target), () => logoutAll(target));
    if (rotation.status === 200) {
      allRotated++;
      const replacement = expect(rotation, 200);
      if (signout.status === 401) {
        allRetries++;
        expect(signout, 401, "UNAUTHORIZED");
        expect(await logoutAll(replacement), 200);
      } else {
        expect(signout, 200);
      }
      await revoked(replacement);
    } else {
      expect(rotation, 401, "INVALID_REFRESH_TOKEN");
      expect(signout, 200);
    }
    await revoked(target);
    await revoked(peer);
    assert.equal(await live(editor.id), 0);
  }
  console.log(`PASS concurrent refresh versus logout-all (10, ${allRotated} rotations won first, ${allRetries} authenticated retries)`);

  const legacy = await bcrypt.hash(original, 12);
  await db.user.update({ where: { id: editor.id }, data: { passwordHash: legacy } });
  const legacyLogin = await loginOk(email, original);
  const peer = await loginOk(email, original);
  const long = "a".repeat(72) + password();
  expect(await patch(auth + "/password", { currentPassword: "wrong", newPassword: long }, legacyLogin.accessToken),
    422, "VALIDATION_ERROR");
  expect(await patch(auth + "/password", { currentPassword: original, newPassword: long }, legacyLogin.accessToken), 200);
  expect(await me(legacyLogin.accessToken), 200);
  await revoked(peer);
  expect(await login(email, long.slice(0, 72) + "another suffix"), 401, "INVALID_CREDENTIALS");
  await loginOk(email, long);
  assert.ok((await db.user.findUniqueOrThrow({ where: { id: editor.id } })).passwordHash.startsWith("bcrypt-sha256:"));
  console.log("PASS legacy password compatibility, password change revocation, and long-password differentiation");

  const unknown = "auth-unknown@example.invalid";
  const unknownResponse = expect(await forgot(unknown), 202);
  assert.deepEqual(expect(await forgot(email), 202), unknownResponse);
  assert.ok(!mail.some(({ to }) => to === unknown));
  const expiredReset = mailToken(email, "/reset-password");
  await db.passwordResetToken.update({
    where: { tokenHash: hash(expiredReset) }, data: { expiresAt: new Date(0) },
  });
  expect(await reset(expiredReset, password()), 400, "INVALID_TOKEN");
  expect(await reset(password(), password()), 400, "INVALID_TOKEN");

  const quotaEmail = "auth-quota@example.invalid";
  const quotaUser = await invite(quotaEmail);
  expect(await accept(mailToken(quotaEmail, "/accept-invite"), password()), 200);
  const quotaRequests = await Promise.all(Array.from({ length: 8 }, () => forgot(quotaEmail)));
  for (const response of quotaRequests) assert.deepEqual(expect(response, 202), unknownResponse);
  assert.equal(await db.passwordResetToken.count({ where: { userId: quotaUser.id } }), 3);
  assert.equal(mail.filter((message) => message.to === quotaEmail && message.text.includes("/reset-password?")).length, 3);

  expect(await forgot(email), 202);
  const rollbackToken = mailToken(email, "/reset-password");
  const oldHash = (await db.user.findUniqueOrThrow({ where: { id: editor.id } })).passwordHash;
  const previousLive = await live(editor.id);
  await db.$executeRawUnsafe(`CREATE FUNCTION auth_regression_fail() RETURNS trigger LANGUAGE plpgsql
    AS $$ BEGIN RAISE EXCEPTION 'isolated reset rollback'; END; $$`);
  await db.$executeRawUnsafe(`CREATE TRIGGER auth_regression_fail BEFORE UPDATE OF "passwordHash" ON "User"
    FOR EACH ROW EXECUTE FUNCTION auth_regression_fail()`);
  try {
    expect(await reset(rollbackToken, password()), 500, "INTERNAL_ERROR");
    const row = await db.passwordResetToken.findUniqueOrThrow({ where: { tokenHash: hash(rollbackToken) } });
    assert.equal(row.usedAt, null);
    assert.ok((await db.user.findUniqueOrThrow({ where: { id: editor.id } })).passwordHash === oldHash);
    assert.equal(await live(editor.id), previousLive);
  } finally {
    await db.$executeRawUnsafe('DROP TRIGGER auth_regression_fail ON "User"');
    await db.$executeRawUnsafe("DROP FUNCTION auth_regression_fail()");
  }
  expect(await reset(rollbackToken, password()), 200);
  expect(await reset(rollbackToken, password()), 400, "INVALID_TOKEN");
  assert.equal(await live(editor.id), 0);
  console.log("PASS reset expiration, enumeration response, concurrent quota, rollback and sequential reuse");

  for (let index = 0; index < iterations; index++) {
    const email = `auth-claim-${index}@example.invalid`;
    const user = await invite(email);
    const invitation = mailToken(email, "/accept-invite");
    const choices = [password(), password()];
    const activations = await paired(index, () => accept(invitation, choices[0]), () => accept(invitation, choices[1]));
    assert.deepEqual(statuses(activations), [200, 400]);
    const winner = activations.findIndex(({ status }) => status === 200);
    const activated = expect(activations[winner], 200);
    expect(activations[1 - winner], 400, "INVALID_TOKEN");
    assert.equal(await live(user.id), 1);
    const state = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(state.status, "active");
    assert.equal(state.inviteTokenHash, null);
    assert.equal(state.inviteExpiresAt, null);
    expect(await me(activated.accessToken), 200);

    expect(await forgot(email), 202);
    const recovery = mailToken(email, "/reset-password");
    const resetChoices = [password(), password()];
    const resets = await paired(index, () => reset(recovery, resetChoices[0]), () => reset(recovery, resetChoices[1]));
    assert.deepEqual(statuses(resets), [200, 400]);
    const resetWinner = resets.findIndex(({ status }) => status === 200);
    expect(resets[1 - resetWinner], 400, "INVALID_TOKEN");
    await revoked(activated);
    expect(await refresh(activated), 401, "INVALID_REFRESH_TOKEN");
    assert.equal(await live(user.id), 0);
    assert.ok((await db.passwordResetToken.findUniqueOrThrow({ where: { tokenHash: hash(recovery) } })).usedAt);
    expect(await login(email, choices[winner]), 401, "INVALID_CREDENTIALS");
    expect(await login(email, resetChoices[1 - resetWinner]), 401, "INVALID_CREDENTIALS");
    await loginOk(email, resetChoices[resetWinner]);
  }
  console.log("PASS concurrent invitation acceptance and concurrent reset claims (10 each)");

  let resendWins = 0;
  for (let index = 0; index < iterations; index++) {
    const email = `auth-resend-${index}@example.invalid`;
    const user = await invite(email);
    const prior = mailToken(email, "/accept-invite");
    const value = password();
    const [activation, resend] = await paired(index, () => accept(prior, value),
      () => post(users + "/" + user.id + "/resend-invite", undefined, token));
    if (resend.status === 200) {
      resendWins++;
      expect(activation, 400, "INVALID_TOKEN");
      expect(await accept(mailToken(email, "/accept-invite"), value), 200);
    } else {
      expect(resend, 409, "CONFLICT");
      expect(activation, 200);
    }
    const state = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(state.status, "active");
    assert.equal(state.inviteTokenHash, null);
    assert.equal(await live(user.id), 1);
  }
  console.log(`PASS resend versus invitation acceptance (10, ${resendWins} resends won first)`);

  const peerEmail = "auth-admin-peer@example.invalid";
  const peerAdmin = await invite(peerEmail, "admin");
  const peerPassword = password();
  expect(await accept(mailToken(peerEmail, "/accept-invite"), peerPassword), 200);
  const rootAdmin = expect(await me(token), 200);
  const activeAdmins = () => db.user.count({ where: { role: "admin", status: "active" } });
  let rootWins = 0;
  for (let index = 0; index < iterations; index++) {
    const members = [rootAdmin.id, peerAdmin.id];
    await db.user.updateMany({ where: { id: { in: members } }, data: { role: "admin", status: "active" } });
    assert.equal(await activeAdmins(), 2, "Admin race must have exactly two active admins");
    const first = await loginOk(adminEmail, adminPassword);
    const second = await loginOk(peerEmail, peerPassword);
    const changes = await paired(index,
      () => patch(users + "/" + peerAdmin.id, { role: "editor" }, first.accessToken),
      () => patch(users + "/" + rootAdmin.id, { status: "disabled" }, second.accessToken));
    const winner = changes.findIndex(({ status }) => status === 200);
    assert.ok(winner >= 0);
    rootWins += Number(winner === 0);
    const rejected = changes[1 - winner];
    assert.ok([401, 403, 409].includes(rejected.status), "Losing admin mutation must be rejected");
    assert.equal(await activeAdmins(), 1);
    const accounts = await db.user.findMany({ where: { id: { in: members } } });
    const survivor = [rootAdmin.id, peerAdmin.id][winner];
    assert.ok(accounts.some(({ id, status, role }) => id === survivor && role === "admin" && status === "active"));
    const logins = [first, second];
    expect(await me(logins[winner].accessToken), 200);
    await revoked(logins[1 - winner]);
  }
  console.log(`PASS last-active-admin race without fallback (10, ${rootWins} root-admin wins; final active admins ${await activeAdmins()})`);
  console.log(`PASS isolated final state: ${await db.session.count({ where: { revokedAt: { not: null } } })} revoked sessions, ${await db.passwordResetToken.count({ where: { usedAt: { not: null } } })} consumed or invalidated resets`);
}

try {
  await runIsolatedRegression(authRegression, { useAppSiteUrl: true });
} catch (error) {
  console.error(error instanceof assert.AssertionError ? error.message : `Auth regression failed (${error.code ?? error.name})`);
  process.exitCode = 1;
}
