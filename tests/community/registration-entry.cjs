/* node --require tsx/cjs tests/community/registration-entry.cjs
 * Disposable PostgreSQL on the same Unix socket as questionnaire-release.
 * Real Next page functions, actions and DB. Only Clerk, the request boundary
 * and leaf UI components are substituted. No browser or outbound traffic. */
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const Module = require("node:module");
const socket = process.env.MENORA_TEST_SOCKET;
assert.match(socket || "", /^\/(?:private\/)?tmp\/menora-[\w.-]+\/pgdata\/\.s\.PGSQL\.53449$/);
assert.ok(require("node:fs").statSync(socket).isSocket());
const postgres = require("postgres");
const opts = { path: socket, username: "menora_test", max: 3 };
const control = postgres({ ...opts, database: "postgres" });
const name = "test_" + randomUUID().replaceAll("-", "");
const sql = postgres({ ...opts, database: name });
const db = require("drizzle-orm/postgres-js").drizzle(sql);
const { migrate } = require("drizzle-orm/postgres-js/migrator");
const { eq } = require("drizzle-orm");
const { renderToStaticMarkup } = require("react-dom/server");
global.React = require("react");
global.fetch = async () => { throw new Error("Network blocked"); };
const cookies = new Map();
const jar = {
  get: k => cookies.has(k) ? { value: cookies.get(k) } : undefined,
  set(k, v, opts) {
    assert.equal(opts.httpOnly, true);
    if (v) cookies.set(k, v);
    else cookies.delete(k);
  },
};
let actor = null, scheduled = 0, fields, checks = 0;
const SignUp = () => null;
const original = Module._load;
Module._load = function(id, ...args) {
  if (id === "server-only" || id === "@/actions/community" ||
      id === "@/lib/community/welcome" || id === "@/lib/events/interests") return {};
  if (id === "@/lib/db") return { db };
  if (id === "next/cache") return { revalidatePath() {} };
  if (id === "next/server") return { after() { scheduled++; } };
  if (id === "next/headers") return { cookies: async () => jar };
  if (id === "next/navigation") return {
    redirect(url) { throw Object.assign(new Error("redirect " + url), { url }); },
    useRouter: () => ({}),
  };
  if (id === "@clerk/nextjs") return { SignUp, useClerk: () => ({}) };
  if (id === "@clerk/nextjs/server") return {
    auth: async () => ({ userId: actor }),
    currentUser: async () => actor && ({
      id: actor, firstName: "Тест", lastName: "Пример", imageUrl: "",
      emailAddresses: [{ id: "test", emailAddress: actor + "@example.invalid" }],
    }),
  };
  if (id === "@/lib/events/http") return { interestVisitor: async () => ({}) };
  if (id === "@/actions/event") return { getEventById: async () => null };
  if (id === "@/components/Logo") return { Logo: () => null };
  if (id === "@/components/community/attempt-context") return { useAttempt: () => ({}) };
  if (id.startsWith("@/components/community/")) return {
    __esModule: true,
    default: props => {
      if (id.endsWith("/profile-fields")) fields = props.fields;
      return props.children || null;
    },
  };
  return original.call(this, id, ...args);
};
const check = async (label, run) => { await run(); checks++; console.log("PASS", label); };
const page = (fn, draft) => fn({ searchParams: Promise.resolve({ returnTo: "/dashboard/kids", draft }) });
const redirect = (fn, draft, url) => assert.rejects(page(fn, draft), { url });
(async () => {
  const [local] = await control.unsafe("select current_user as role, inet_server_addr() as addr");
  assert.equal(local.role, "menora_test");
  assert.equal(local.addr, null);
  await control.unsafe("CREATE DATABASE " + name);
  await migrate(db, { migrationsFolder: require("node:path").resolve("drizzle") });
  const { users, communityRegistrationDrafts: drafts } = require("../../lib/db/schema.ts");
  const { FILTER_VERSION } = require("../../lib/community/policy.ts");
  const { draftCookieName, readRegistrationDraft } = require("../../lib/community/drafts.ts");
  const { canResumeOwnEdits } = require("../../lib/community/draft-progress.ts");
  const { saveRegistrationProgress, pauseRegistrationAttempt } = require("../../actions/community-progress.ts");
  const { prepareRegistrationDraft, completeRegistrationDraft } = require("../../actions/community-drafts.ts");
  const signUp = require("../../app/(auth)/sign-up/[[...sign-up]]/page.tsx").default;
  const callback = require("../../app/auth/complete/page.tsx").default;
  const register = require("../../app/(marketing)/register/page.tsx").default;
  const city = require("../../lib/community/cities.ts").searchLocalities("Ришон")[0];
  const form = {
    firstName: "Анна", lastName: "Пример", dateOfBirth: "1991-01-01", city: city.name,
    cityId: city.id, gender: "female", affiliation: "maternal", expectedRevision: 0,
    phone: "+972501234567", maritalStatus: "single", agreedToPrivacy: true, hasChildren: false,
  };
  const id = randomUUID(), next = "/register?returnTo=%2Fdashboard%2Fkids";
  const target = "/dashboard/kids";
  const noUsers = async () => {
    assert.deepEqual(await db.select().from(users), []);
    assert.equal(scheduled, 0);
  };
  await check("Direct Clerk signup without matching draft + token returns to the questionnaire", async () => {
    await redirect(signUp, undefined, next);
    await redirect(signUp, id, next);
    await noUsers();
  });
  await check("Explicit none cannot create a profile, prepare signup or autosave", async () => {
    const none = { ...form, affiliation: "none" };
    assert.equal((await prepareRegistrationDraft(none, id, target)).success, false);
    assert.equal((await saveRegistrationProgress(none, id, target)).success, false);
    assert.deepEqual(await db.select().from(drafts), []);
    await noUsers();
  });
  await check("Fully filled progress alone cannot start OAuth signup", async () => {
    assert.equal((await saveRegistrationProgress(form, id, target)).success, true);
    await redirect(signUp, id, next + "&draft=" + id);
    await noUsers();
  });
  await check("Legacy payload, incomplete form and none cannot start Clerk or auto-save at callback", async () => {
    for (const payload of [form, { form: {}, ready: true },
      { form: { ...form, affiliation: "none" }, ready: true }]) {
      await db.update(drafts).set({ payload: { ...payload, returnTo: target } }).where(eq(drafts.id, id));
      await redirect(signUp, id, next + "&draft=" + id);
      actor = "new";
      await redirect(callback, id, next + "&draft=" + id);
      assert.equal((await completeRegistrationDraft(id)).success, false);
      await noUsers();
      actor = null;
    }
  });
  const ok = randomUUID();
  await check("Prepared signup continues via Clerk only with a valid HttpOnly token", async () => {
    assert.equal((await prepareRegistrationDraft(form, ok, target)).success, true);
    const key = draftCookieName(ok), token = cookies.get(key);
    cookies.delete(key);
    await redirect(signUp, ok, next);
    cookies.set(key, token);
    const ui = await page(signUp, ok);
    const widget = global.React.Children.toArray(ui.props.children).find(item => item.type === SignUp);
    assert.equal(widget.props.forceRedirectUrl, "/auth/complete?returnTo=%2Fdashboard%2Fkids&draft=" + ok);
    await noUsers();
  });
  await check("Changed answer revokes prepared auto-completion", async () => {
    await pauseRegistrationAttempt(ok);
    await redirect(signUp, ok, next + "&draft=" + ok);
    await noUsers();
  });
  await check("New account only appears on confirmed save, always returns to dashboard", async () => {
    assert.equal((await prepareRegistrationDraft(form, ok, target)).success, true);
    actor = "new";
    assert.equal((await page(callback, ok)).props.draftId, ok);
    await noUsers();
    const result = await completeRegistrationDraft(ok);
    assert.equal(result.success, true);
    assert.equal(result.redirectTo, "/dashboard");
    assert.equal(scheduled, 1);
    await redirect(callback, ok, "/dashboard");
    await redirect(register, undefined, "/dashboard");
    assert.equal(scheduled, 1);
  });
  const old = randomUUID();
  await check("Anonymous draft cannot silently replace existing profile data", async () => {
    actor = null;
    assert.equal((await prepareRegistrationDraft(form, old, target)).success, true);
    actor = "existing";
    await db.insert(users).values({
      id: actor, role: "client", firstName: "Мария", phone: "+972502222222",
      filterVersion: FILTER_VERSION - 1, filterRevision: 0, agreedToPrivacy: true,
    });
    await redirect(callback, old, next + "&draft=" + old);
    assert.equal((await completeRegistrationDraft(old)).success, false);
    const view = await page(register, old);
    renderToStaticMarkup(view);
    assert.equal(fields.firstName, "Мария");
    assert.equal(fields.phone, "+972502222222");
  });
  await check("Signed-in edits on a previously anonymous attempt survive reload", async () => {
    const edited = { ...form, firstName: "Лия", phone: "+972503333333", agreedToPrivacy: false };
    assert.equal((await saveRegistrationProgress(edited, old, target)).success, true);
    const draft = await readRegistrationDraft(old, actor);
    assert.equal(draft.ownerId, actor);
    assert.equal(draft.payload.identityId, actor);
    assert.equal(draft.payload.ready, false);
    const markup = renderToStaticMarkup(await page(register, old));
    assert.equal(fields.firstName, "Лия");
    assert.equal(fields.phone, "+972503333333");
    assert.doesNotMatch(markup, /checked=""/);
    assert.match(markup, /Выйти из аккаунта/);
    const own = { id: actor, filterRevision: 0 };
    assert.equal(canResumeOwnEdits(draft, own), true);
    for (const changed of [{ ownerId: null }, { consumedAt: new Date() }, { filterVersion: 1 },
      { payload: { ...draft.payload, identityId: "other" } }, { payload: { ...draft.payload, ready: true } }])
      assert.equal(canResumeOwnEdits({ ...draft, ...changed }, own), false);
    assert.equal(canResumeOwnEdits(draft, { ...own, filterRevision: 1 }), false);
  });
  await check("Other account cannot read, overwrite or finish the attempt", async () => {
    actor = "other";
    assert.equal(await readRegistrationDraft(old, actor), null);
    assert.equal((await saveRegistrationProgress(form, old, target)).success, false);
    assert.equal((await completeRegistrationDraft(old, form)).success, false);
    await redirect(callback, old, next);
    assert.equal((await db.select().from(users)).length, 2);
    assert.equal(scheduled, 1);
  });
  await check("Changed profile revision suppresses stale saved answers", async () => {
    actor = "existing";
    await db.update(users).set({ filterRevision: 1 }).where(eq(users.id, actor));
    const view = await page(register, old);
    const intro = global.React.Children.toArray(view.props.children)[0];
    assert.equal(intro.props.initialDraft, null);
    assert.equal(intro.props.preferDraft, false);
    assert.equal((await completeRegistrationDraft(old, form)).success, false);
    assert.equal(scheduled, 1);
  });
  console.log("TOTAL", checks, "PASS");
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(async () => { await sql.end(); await control.end(); });
