/* Run with node --require tsx/cjs. Local throwaway PostgreSQL only, no TCP or external traffic. */
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  Module = require("node:module");
const { randomUUID } = require("node:crypto");
const socket = process.env.MENORA_TEST_SOCKET;
assert.match(
  socket || "",
  /^\/(?:private\/)?tmp\/menora-[\w.-]+\/pgdata\/\.s\.PGSQL\.53449$/,
);
assert.ok(fs.statSync(socket).isSocket());
const config = {
  path: socket,
  username: "menora_test",
  database: "postgres",
  max: 5,
};
const postgres = require("postgres");
const control = postgres(config);
const dbName = "test_" + randomUUID().replaceAll("-", "");
const sql = postgres({ ...config, database: dbName });
const { drizzle } = require("drizzle-orm/postgres-js");
const { migrate } = require("drizzle-orm/postgres-js/migrator");
const db = drizzle(sql);
process.env.TELEGRAM_BOT_TOKEN = "stub";
process.env.NEXT_PUBLIC_APP_URL = "https://example.invalid";
let hookHeaders;
let actor = "basic", scheduled = 0;
const original = Module._load;
Module._load = function (id, ...args) {
  if (id === "server-only") return {};
  if (id === "@/lib/db") return { db };
  if (id === "next/server") return { after: () => { scheduled++ } };
  if (id === "next/cache") return { revalidatePath: () => {} };
  if (id === "next/headers")
    return {
      cookies: async () => ({get: () => undefined}),
      headers: async () => hookHeaders || new Headers({ "x-menora-path": "/dashboard/kids" }),
    };
  if (id === "next/navigation")
    return {
      redirect: (url) => {
        throw new Error(url);
      },
    };
  if (id === "@clerk/nextjs/server")
    return { auth: async () => ({ userId: actor }), currentUser: async () => ({ id:actor, emailAddresses:[{emailAddress:"test@example.invalid"}] }) };
  return original.call(this, id, ...args);
};
global.fetch = async () => {
  throw Error("External request blocked");
};
const check = async (name, run) => {
  await run();
  console.log("PASS", name);
};
(async () => {
  const [local] = await control.unsafe(
    "select current_user as role, inet_server_addr() as addr",
  );
  assert.equal(local.role, "menora_test");
  assert.equal(local.addr, null);
  await control.unsafe("CREATE DATABASE " + dbName);
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  const { eq } = require("drizzle-orm");
  const { users } = require("../../lib/db/schema.ts");
  const {
    questionnaireStatus: status,
    canEnterDashboard,
  } = require("../../lib/community/questionnaire.ts");
  const {
    communityAccess,
    eventReturnTo,
    FILTER_VERSION,
  } = require("../../lib/community/policy.ts");
  const {
    fullProfileInput,
    filterInput,
    affiliationMessage,
  } = require("../../lib/community/validation.ts");
  const {
    writeCanonicalCommunityProfile: write,
  } = require("../../lib/community/profile-write.ts");
  const {
    requireDashboardFilter,
    requireCommunityUser,
  } = require("../../lib/community/server.ts");
  const {
    miniAppQuestionnaire: mini,
  } = require("../../lib/telegram/miniapp-user.ts");
  const {
    saveMiniAppProfile: save,
    miniAppProfileTag: tag,
  } = require("../../lib/telegram/miniapp-profile.ts");
  const { getUsersPaginated: crm } = require("../../actions/user.ts");
  const { saveOwnChildren } = require("../../actions/community-children.ts");
  const base = {
    firstName: "Тестовый",
    lastName: "Пример",
    dateOfBirth: "1991-01-01",
    city: "Ришон ле-Цион",
    cityId: null,
    gender: "female",
    phone: "+972501234567",
    maritalStatus: "single",
    agreedToPrivacy: true,
    hasChildren: false,
  };
  const data = {
    ...base,
    dateOfBirth: new Date(base.dateOfBirth),
    isProfileComplete: true,
  };
  const stamp = {
    filterVersion: FILTER_VERSION,
    filterCompletedAt: new Date(),
    filterRevision: 2,
  };
  const full = { ...data, ...stamp, affiliation: "maternal" };
  const child = {
    id: randomUUID(),
    name: "Ребёнок",
    dateOfBirth: "2019-01-01",
    gender: "male",
  };
  const examples = {
    empty: {},
    partial: { gender: "female" },
    basic: data,
    complete: full,
    old: { ...full, filterVersion: 1 },
    none: { ...stamp, affiliation: "none" },
    family: {
      ...full,
      hasChildren: true,
      childrenData: [child],
      spouseName: "Тест",
      maritalStatus: "married",
    },
    admin: { role: "admin" },
    superadmin: { role: "superadmin" },
    concurrent: data,
    telegram: data,
  };
  for (const [id, values] of Object.entries(examples))
    await db.insert(users).values({ id, role: "client", ...values });
  const row = async (id) =>
    (await db.select().from(users).where(eq(users.id, id)))[0];
  const website = (id, body, when) =>
    db.transaction((tx) => write(tx, id, body, when));
  const telegram = (id, answer, version) =>
    db.transaction(async (tx) => {
      const [u] = await tx
        .select()
        .from(users)
        .where(eq(users.id, id))
        .for("update");
      return save(tx, u, answer, version ?? tag(u), true);
    });
  await check("Signed Clerk events cannot provision members before a questionnaire", async () => {
    const { Webhook } = require("svix");
    const { POST } = require("../../app/api/webhooks/clerk/route.ts");
    const secret = "whsec_" + Buffer.from(randomUUID()).toString("base64");
    process.env.CLERK_WEBHOOK_SECRET = secret;
    const id = randomUUID();
    try {
      for (const type of ["user.created", "user.updated"]) {
        const raw = JSON.stringify({ type, data: { id, email_addresses: [] } });
        const msg = randomUUID(), now = new Date();
        hookHeaders = new Headers({
          "svix-id": msg,
          "svix-timestamp": String(Math.floor(now.getTime() / 1000)),
          "svix-signature": new Webhook(secret).sign(msg, now, raw),
        });
        const response = await POST(new Request("http://localhost", { method: "POST", body: raw }));
        assert.equal(response.status, 200);
        assert.equal(await row(id), undefined);
      }
    } finally {
      hookHeaders = undefined;
      delete process.env.CLERK_WEBHOOK_SECRET;
    }
  });
  await check("Kids selection binds to one user, survives reload, honours expiry and sign-out", async () => {
    const { takeProgram, rememberProgram, clearProgram } = require("../../lib/kids/program-selection.ts");
    let value;
    const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
      getItem: () => value,
      setItem: (_, raw) => { value = raw },
      removeItem: () => { value = null },
    } });
    try {
      const title = "Еврейское детство";
      assert.ok(rememberProgram(title, "ru"));
      clearProgram(true);
      assert.equal(takeProgram(""), null);
      assert.equal(takeProgram("first").programTitle, title);
      assert.equal(takeProgram("first").programTitle, title);
      assert.equal(takeProgram("second"), null);
      assert.equal(value, null);
      rememberProgram(title, "ru", "first");
      value = JSON.stringify({ ...JSON.parse(value), expires: Date.now() - 1 });
      assert.equal(takeProgram("first"), null);
      rememberProgram(title, "ru", "first");
      clearProgram();
      assert.equal(takeProgram("first"), null);
    } finally {
      if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
      else delete globalThis.sessionStorage;
    }
  });
  await check("Rejected direct calls cannot provision an account, a draft or a welcome message", async () => {
    const actions = require("../../actions/community.ts");
    const { prepareRegistrationDraft } = require("../../actions/community-drafts.ts");
    const before = scheduled;
    const rejected = { ...base, expectedRevision: 0, affiliation: "none" };
    actor = "unregistered";
    assert.equal((await actions.saveResourceChoice(actor, { affiliation:"none", expectedRevision: 0 })).stopped, false);
    for (const extra of [{}, { resourceOnly:true }, { returnTo:"/events/fixture-second" }]) {
      assert.equal((await actions.saveCommunityProfile(actor, { ...rejected, ...extra })).success, false);
    }
    assert.equal(await row(actor), undefined);
    actor = null;
    const attempt = randomUUID();
    assert.equal((await prepareRegistrationDraft(rejected, attempt)).success, false);
    assert.equal((await sql`select id from community_registration_drafts where id=${attempt}`).length, 0);
    assert.equal(scheduled, before);
  });
  await check("Empty answer rejected by both servers", async () => {
    assert.equal(status(await row("empty")), "required");
    for (const schema of [filterInput, fullProfileInput]) {
      const parsed = schema.safeParse({ expectedRevision: 0 });
      assert.equal(parsed.success, false);
      assert.equal(
        parsed.error.issues.find((i) => i.path[0] === "affiliation").message,
        affiliationMessage,
      );
    }
    await assert.rejects(website("empty", { ...base, expectedRevision: 0 }));
    await assert.rejects(telegram("empty", {}), { status: 400 });
    assert.equal((await row("empty")).filterRevision, 0);
  });
  await check(
    "Legacy, incomplete, outdated, explicit none, invalid metadata and missing branch fields",
    async () => {
      for (const [id, s] of Object.entries({
        empty: "required",
        partial: "partial",
        basic: "partial",
        complete: "passed",
        old: "outdated",
        none: "partial",
        family: "passed",
      })) {
        const user = await row(id);
        assert.equal(status(user), s, id);
        assert.equal(mini(user).questionnaireStatus, s);
      }
      assert.equal(mini(await row("none")).nextStep, "resources");
      assert.equal(communityAccess(await row("none")).canRegisterSelf, false);
      for (const missing of [
        { filterRevision: -1 },
        { filterCompletedAt: null },
        { filterVersion: null },
        { dateOfBirth: null },
        { city: null },
        { gender: null },
        { agreedToPrivacy: false },
        { maritalStatus: "married" },
        { hasChildren: true },
        { identityDisabledAt: new Date() },
      ])
        assert.equal(canEnterDashboard({ ...full, ...missing }), false);
    },
  );
  await check(
    "Server page, protected actions, staff and ownership checks",
    async () => {
      for (actor of ["basic", "partial", "old", "empty", "none"]) {
        await assert.rejects(
          requireDashboardFilter(),
          /register\?returnTo=%2Fdashboard%2Fkids/,
        );
        await assert.rejects(requireCommunityUser());
        await assert.rejects(crm());
        assert.equal((await saveOwnChildren([])).success, false);
      }
      for (actor of ["admin", "superadmin", "complete"])
        assert.equal((await requireDashboardFilter()).id, actor);
      await assert.rejects(requireCommunityUser("family"));
      assert.equal(
        canEnterDashboard({ role: "admin", identityDisabledAt: new Date() }),
        false,
      );
    },
  );
  await check(
    "Safe return paths and blocked external destinations",
    async () => {
      for (const path of [
        "/dashboard/kids",
        "/dashboard/family",
        "/dashboard/events",
        "/events/event-101",
      ])
        assert.equal(eventReturnTo(path), path);
      for (const bad of [
        "https://example.invalid",
        "//example.invalid",
        "/\\example.invalid",
        "/dashboard/kids?next=//x",
        "/events/../admin",
        "/events/%2f",
        "/dashboard\n",
      ])
        assert.equal(eventReturnTo(bad), "/dashboard/events");
    },
  );
  await check(
    "CRM filter applied before pagination, admin cannot see sensitive details",
    async () => {
      actor = "admin";
      const all = await crm();
      assert.equal(all.totalUsers, Object.keys(examples).length);
      for (const flag of ["required", "partial", "passed", "outdated"]) {
        const subset = await crm(1, 1, "", { filterCompletion: flag });
        assert.equal(subset.users.length, 1);
        assert.equal(subset.users[0].questionnaireStatus, flag);
        assert.equal(
          subset.totalUsers,
          all.users.filter((u) => u.questionnaireStatus === flag).length,
        );
        assert.ok(
          !("affiliation" in subset.users[0]) &&
            !("childrenData" in subset.users[0]),
        );
      }
      actor = "superadmin";
      assert.ok((await crm()).users.some((u) => u.affiliation === "maternal"));
    },
  );
  await check(
    "Site to Mini App, ignoring the Kids destination after saving the profile",
    async () => {
      const result = await website("basic", {
        ...base,
        expectedRevision: 0,
        affiliation: "maternal",
        returnTo: "/dashboard/kids",
      });
      assert.equal(result.redirectTo, "/dashboard");
      assert.equal(mini(await row("basic")).nextStep, "home");
    },
  );
  await check(
    "Both giyur stages, preservation of event and child permissions, Mini App to site",
    async () => {
      const first = await row("telegram");
      await assert.rejects(
        telegram("telegram", { affiliation: "giyur", gender: "female" }),
        { status: 400 },
      );
      await assert.rejects(
        website("telegram", {
          ...base,
          affiliation: "giyur",
          expectedRevision: 0,
        }),
      );
      for (const giyurStage of ["advanced", "completed"]) {
        const u = await telegram("telegram", {
          affiliation: "giyur",
          gender: "female",
          giyurStage,
        });
        assert.equal(status(u), "passed");
        assert.equal(communityAccess(u).canRegisterSelf, true);
        assert.equal(
          communityAccess(u).canManageChildren,
          giyurStage === "completed",
        );
        actor = "telegram";
        assert.equal((await requireDashboardFilter()).giyurStage, giyurStage);
      }
      await assert.rejects(
        telegram("telegram", { affiliation: "none" }, tag(first)),
        { status: 409 },
      );
    },
  );
  await check(
    "Draft cannot overwrite an existing household; resource answer preserves family",
    async () => {
      const prev = await row("family");
      const draft = { ...base, affiliation: "maternal", expectedRevision: 0 };
      await assert.rejects(website("family", draft, new Date()));
      await assert.rejects(website("family", draft));
      const next = await telegram("family", { affiliation: "none" });
      assert.deepEqual(next.childrenData, prev.childrenData);
      assert.equal(next.spouseName, prev.spouseName);
      assert.equal(next.hasChildren, true);
    },
  );
  await check(
    "Concurrent website saves on separate native PostgreSQL connections",
    async () => {
      const ids = new Set();
      let both;
      const arrived = new Promise((resolve) => {
        both = resolve;
      });
      const job = (affiliation) =>
        db.transaction(async (tx) => {
          const [{ pid }] = await tx.execute(
            require("drizzle-orm").sql.raw("SELECT pg_backend_pid() pid"),
          );
          ids.add(pid);
          if (ids.size === 2) both();
          await arrived;
          return write(tx, "concurrent", {
            ...base,
            expectedRevision: 0,
            affiliation,
            ...(affiliation === "giyur" ? { giyurStage: "advanced" } : {}),
          });
        });
      const results = await Promise.allSettled([job("maternal"), job("giyur")]);
      assert.equal(ids.size, 2);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.match(
        results.find((r) => r.status === "rejected").reason.message,
        /уже изменена/,
      );
      assert.equal((await row("concurrent")).filterRevision, 1);
    },
  );
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end();
    await control.end();
  });
