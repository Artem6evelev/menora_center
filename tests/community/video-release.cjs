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
  onnotice: (notice) => {
    if (notice.code !== "42622") console.info("PostgreSQL notice", notice.code);
  },
};
const postgres = require("postgres");
const control = postgres(config);
const dbName = "test_" + randomUUID().replaceAll("-", "");
const sql = postgres({ ...config, database: dbName });
const { drizzle } = require("drizzle-orm/postgres-js");
const { migrate } = require("drizzle-orm/postgres-js/migrator");
const db = drizzle(sql, { schema: require("../../lib/db/schema.ts") });
process.env.TELEGRAM_BOT_TOKEN = "stub";
process.env.NEXT_PUBLIC_APP_URL = "https://example.invalid";
let actor = "manager";
const original = Module._load;
Module._load = function (id, ...args) {
  if (id === "server-only") return {};
  if (id === "@/lib/db") return { db };
  if (id === "next/server") return { after: (job) => scheduled.push(job) };
  if (id === "next/cache") return { revalidatePath: () => {} };
  if (id === "next/headers")
    return {
      headers: async () => new Headers({ "x-menora-path": "/dashboard/kids" }),
    };
  if (id === "next/navigation")
    return {
      redirect: (url) => {
        throw new Error(url);
      },
    };
  if (id === "@clerk/nextjs/server")
    return { auth: async () => ({ userId: actor }) };
  return original.call(this, id, ...args);
};
const calls = [],
  results = [],
  scheduled = [];
global.fetch = async (url, options) => {
  assert.ok(url.startsWith("https://api.telegram.org/botstub/"));
  calls.push(JSON.parse(options.body));
  const code = results.shift() ?? 200;
  if (!code) throw Error("network");
  return Response.json(
    code === 200
      ? { ok: true, result: {} }
      : { ok: false, error_code: code, parameters: { retry_after: 37 } },
    { status: code },
  );
};
const count = async (table) =>
  Number((await sql.unsafe("select count(*) from " + table))[0].count);
const test = async (name, fn) => {
  await fn();
  console.log("PASS", name);
};
// A gate inside the real transactions proves the two contenders are running
// on different PostgreSQL backends before either can obtain a publication lock.
async function concurrent(operation) {
  const { sql: query } = require("drizzle-orm");
  const transaction = db.transaction.bind(db);
  const pids = new Set();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const guard = setTimeout(release, 5000);
  db.transaction = (work, ...options) =>
    transaction(
      async (tx) => {
        const [row] = await tx.execute(query`select pg_backend_pid() as pid`);
        pids.add(row.pid);
        if (pids.size === 2) release();
        await gate;
        return work(tx);
      },
      ...options,
    );
  try {
    const results = await Promise.all([operation(), operation()]);
    assert.equal(pids.size, 2);
    return results;
  } finally {
    clearTimeout(guard);
    db.transaction = transaction;
  }
}
(async () => {
  const [local] = await control.unsafe(
    "select current_user as role, inet_server_addr() as addr",
  );
  assert.equal(local.role, "menora_test");
  assert.equal(local.addr, null);
  await control.unsafe("CREATE DATABASE " + dbName);
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  const {
    saveAuthor,
    deleteAuthorProfile,
    getAdminAuthorsList,
  } = require("../../actions/authors.actions.ts");
  const {
    getVideos,
    saveVideo,
    deleteVideo,
    getAdminVideos,
  } = require("../../actions/video.ts");
  const { drainBroadcasts } = require("../../lib/telegram/broadcast.ts");
  const { miniAppSubscription } = require("../../lib/telegram/subscription.ts");
  const {
    requireDashboardFilter,
    requireCommunityUser,
  } = require("../../lib/community/server.ts");
  const {
    questionnaireStatus,
  } = require("../../lib/community/questionnaire.ts");
  const {
    writeCommunityProfile,
  } = require("../../lib/community/profile-write.ts");
  const { users } = require("../../lib/db/schema.ts");
  const { eq } = require("drizzle-orm");
  const person = async (id) =>
    (await db.select().from(users).where(eq(users.id, id)))[0];
  const { youtubeId } = require("../../lib/media.ts");
  const {
    eventReturnTo,
    communityAccess,
  } = require("../../lib/community/policy.ts");
  const {
    createKidsApplicationForUser,
  } = require("../../lib/kids/applications.ts");
  const { fullProfileInput } = require("../../lib/community/validation.ts");
  const { miniAppProfile } = require("../../lib/telegram/miniapp-user.ts");
  const { cityLabel, localityById } = require("../../lib/community/cities.ts");
  const identity = {
    id: "member",
    emailAddresses: [{ emailAddress: "test@example.invalid" }],
  };
  const profile = {
    firstName: "Test",
    lastName: "Member",
    dateOfBirth: "1990-01-02",
    phone: "+972500000000",
    city: cityLabel(localityById("8300")),
    cityId: "8300",
    hasChildren: true,
    maritalStatus: "single",
    agreedToPrivacy: true,
    gender: "female",
    expectedRevision: 0,
    childrenData: [
      { name: "Child", dateOfBirth: "2019-02-03", gender: "male" },
    ],
    returnTo: "/dashboard/kids",
  };
  await test("new user must explicitly choose a branch, including open events", async () => {
    for (const value of [
      profile,
      { ...profile, returnTo: "/events/open" },
      { ...profile, affiliation: "none" },
    ])
      assert.equal(fullProfileInput.safeParse(value).success, false);
    await assert.rejects(
      db.transaction((tx) => writeCommunityProfile(tx, identity, profile)),
    );
    assert.equal(await count("users"), 0);
  });
  await test("canonical write, safe destination, eligibility, required branch fields and Kids deduplication", async () => {
    const saved = await db.transaction((tx) =>
      writeCommunityProfile(tx, identity, {
        ...profile,
        affiliation: "maternal",
      }),
    );
    assert.equal(saved.redirectTo, "/dashboard");
    for (const value of [
      "//evil.test",
      "/auth/complete",
      "/dashboard/../register",
      "https://evil.test",
    ])
      assert.equal(eventReturnTo(value), "/dashboard/events");
    const p = await person("member");
    assert.equal(questionnaireStatus(p), "passed");
    assert.equal(miniAppProfile(p).nextStep, "home");
    assert.equal(
      questionnaireStatus({ ...p, maritalStatus: "married", spouseName: null }),
      "partial",
    );
    assert.equal(questionnaireStatus({ ...p, childrenData: [] }), "partial");
    assert.equal(questionnaireStatus({ ...p, filterVersion: 1 }), "outdated");
    assert.equal(
      questionnaireStatus({
        ...p,
        affiliation: "none",
        gender: null,
        isProfileComplete: false,
      }),
      "partial",
    );
    assert.equal(
      communityAccess({ ...p, affiliation: "giyur", giyurStage: "advanced" })
        .canRegisterChildren,
      false,
    );
    const apply = () =>
      db.transaction((tx) =>
        createKidsApplicationForUser(tx, p, {
          programTitle: "Еврейское детство",
          childIds: [p.childrenData[0].id],
        }),
      );
    await Promise.all([apply(), apply()]);
    assert.equal(await count("kids_applications"), 1);
    await assert.rejects(
      db.transaction((tx) =>
        writeCommunityProfile(tx, identity, {
          ...profile,
          affiliation: "maternal",
        }),
      ),
    );
    assert.equal(await count("users"), 1);
  });
  await sql.unsafe(
    "insert into users(id,role) values('manager','superadmin'),('moderator','admin'),('writer','author'),('old','client')",
  );
  await test("old authenticated incomplete user denied, completed and staff admitted", async () => {
    actor = "old";
    await assert.rejects(
      requireDashboardFilter(),
      /register\?returnTo=%2Fdashboard%2Fkids/,
    );
    await assert.rejects(requireCommunityUser());
    await assert.rejects(saveVideo({}));
    actor = "member";
    assert.equal((await requireDashboardFilter()).id, actor);
    await assert.rejects(getAdminVideos());
    actor = "manager";
    assert.equal((await requireDashboardFilter()).id, actor);
  });
  const id = "dQw4w9WgXcQ",
    input = {
      authorProfileId: null,
      title: "Test <lesson>",
      description: "A & B",
      link: "https://youtu.be/" + id,
      isPublished: false,
    };
  await test("YouTube URL allowlist", async () => {
    for (const prefix of [
      "www.youtube.com/watch?v=",
      "youtu.be/",
      "youtube.com/embed/",
      "youtube.com/live/",
      "youtube.com/shorts/",
    ])
      assert.equal(youtubeId("https://" + prefix + id), id);
    for (const bad of [
      "https://youtube.com.evil.test/watch?v=" + id,
      "https://youtu.be/x",
      "<iframe>",
      "https://evil.test@youtube.com/watch?v=" + id,
    ])
      assert.equal(youtubeId(bad), null);
  });
  const author = {
    userId: null,
    displayName: "Writer",
    isActive: true,
    shortBio: "Bio",
  };
  await test("author CRUD guards and draft isolation", async () => {
    assert.equal(
      (await saveAuthor({ ...author, websiteUrl: "javascript:alert(1)" }))
        .success,
      false,
    );
    const before = await count("users");
    const created = await saveAuthor(author);
    assert.equal(created.success, true);
    author.id = created.id;
    author.slug = created.slug;
    input.authorProfileId = created.id;
    assert.equal(await count("users"), before);
    assert.equal(
      (await saveAuthor({ ...author, id: undefined })).success,
      false,
    );
    assert.equal((await saveVideo(input)).success, true);
    assert.equal((await getAdminAuthorsList())[0].videosCount, 1);
    assert.equal((await deleteAuthorProfile(author.id)).success, false);
    assert.equal((await getVideos()).length, 0);
    assert.equal(await count("telegram_broadcasts"), 0);
    assert.equal(
      (
        await saveVideo({
          ...input,
          link: "https://www.youtube.com/shorts/" + id,
        })
      ).success,
      false,
    );
  });
  await test("legacy action rejects forged cover operations and missing edit targets", async () => {
    const rows = () => sql.unsafe(
      "select id, image_url, xmin::text as revision from videos order by id",
    );
    const before = await rows();
    assert.equal(before.length, 1);
    for (const extra of [
      { imageUrl: "https://example.invalid/untrusted.jpg" },
      { imageUrl: "/api/lessons/covers/" + randomUUID() },
      { imageUrl: null },
      { removeLessonCover: "1" },
      { lessonCover: "not-a-file" },
    ]) {
      const result = await saveVideo({ ...input, id: before[0].id, ...extra });
      assert.equal(result.success, false);
    }
    const missing = await saveVideo({
      ...input, id: randomUUID(), link: "https://youtu.be/NotCreated1",
    });
    assert.equal(missing.success, false);
    assert.deepEqual([...await rows()], [...before]);
    assert.equal(await count("telegram_broadcasts"), 0);
  });
  for (const [index, lang] of [
    "ru",
    "en",
    "he",
    "ru",
    "ru",
    "ru",
    "ru",
    "en",
  ].entries()) {
    const key = String(index + 100);
    await sql.unsafe("insert into users(id) values($1)", [key]);
    await sql.unsafe(
      "insert into user_identities(user_id,provider,provider_user_id,verified_at) values($1,'telegram',$1,now())",
      [key],
    );
    await sql.unsafe(
      "insert into telegram_contacts(user_id,telegram_user_id,telegram_chat_id,language_code) values($1,$1,$1,$2)",
      [key, lang],
    );
    if (index !== 4)
      await db.transaction((tx) =>
        miniAppSubscription(
          tx,
          { id: key },
          { subscribed: true, videoNotifications: true },
        ),
      );
  }
  await sql.unsafe(
    "update telegram_contacts set blocked_at=now() where user_id='105';update user_identities set disabled_at=now() where user_id='106'",
  );
  const update = {
    ...input,
    id: (await getAdminVideos())[0].id,
    isPublished: true,
  };
  await test("transaction rollback on queue error, then independent PostgreSQL connections race first publish", async () => {
    await sql.unsafe(
      "alter table telegram_broadcasts add constraint fixture_failure check(false)",
    );
    assert.equal((await saveVideo(update)).success, false);
    assert.equal((await getVideos()).length, 0);
    await sql.unsafe(
      "alter table telegram_broadcasts drop constraint fixture_failure",
    );
    const r = await concurrent(() => saveVideo(update));
    assert.ok(r.every((v) => v.success));
    assert.equal((await getVideos())[0].speaker, "Writer");
    assert.equal(await count("telegram_broadcasts"), 1);
    assert.equal(await count("telegram_broadcast_deliveries"), 5);
    assert.equal((await getAdminVideos())[0].notification, "queued");
    assert.equal(calls.length, 0);
    assert.equal(scheduled.length, 0, "publication must never schedule a second worker");
  });
  await test("edits, author update and republish never enqueue twice", async () => {
    for (const isPublished of [false, true, true])
      assert.ok(
        (await saveVideo({ ...update, description: "Edit", isPublished }))
          .success,
      );
    await saveAuthor({ ...author, displayName: "New name" });
    assert.equal(await count("telegram_broadcasts"), 1);
  });
  await test("live opt-out, plain text RU EN HE, photo, links, 429 and no retries on unknown", async () => {
    await db.transaction((tx) =>
      miniAppSubscription(
        tx,
        { id: "103" },
        { subscribed: true, videoNotifications: false },
      ),
    );
    const campaign = (await sql.unsafe("select id from telegram_broadcasts"))[0]
      .id;
    results.push(429);
    assert.equal((await drainBroadcasts({ kind: "manual", id: campaign })).processed, 0);
    assert.equal(calls.length, 0);
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "www.menorah-rishon.com";
    process.env.TELEGRAM_VIDEO_WORKER_MODE = "cron";
    process.env.VERCEL_PROJECT_ID = "prj_test";
    process.env.MENORAH_PRIMARY_PROJECT_ID = "prj_test";
    process.env.TELEGRAM_VIDEO_START_AT = new Date(0).toISOString();
    await drainBroadcasts({ kind: "videos" });
    assert.equal(calls.length, 1);
    assert.equal(
      (
        await sql.unsafe(
          "select count(*)::int n from telegram_broadcast_deliveries d join telegram_contacts c on c.id=d.contact_id where c.video_notifications and d.status='queued' and d.next_attempt_at>now()+interval '30 seconds'",
        )
      )[0].n,
      4,
    );
    await sql.unsafe(
      "update telegram_broadcast_deliveries set next_attempt_at=now(),claimed_at=null where status='queued'",
    );
    results.push(0);
    await drainBroadcasts({ kind: "videos" });
    await drainBroadcasts({ kind: "videos" });
    assert.equal(calls.length, 5);
    assert.equal(
      (
        await sql.unsafe(
          "select count(*)::int n from telegram_broadcast_deliveries where status='unknown'",
        )
      )[0].n,
      1,
    );
    const msgs = calls.slice(1);
    assert.deepEqual(msgs.map((m) => m.chat_id).sort(), [
      "100",
      "101",
      "102",
      "107",
    ]);
    for (const m of msgs) {
      assert.match(
        m.caption,
        {
          100: /Новый урок/,
          101: /New lesson/,
          102: /שיעור חדש/,
          107: /New lesson/,
        }[m.chat_id],
      );
      assert.ok(
        !m.parse_mode && m.caption.includes("<lesson>") && m.photo.includes(id),
      );
      const buttons = m.reply_markup.inline_keyboard;
      assert.equal(buttons.length, 2);
      if (m.chat_id === "100") {
        assert.match(m.caption,/🎙 Автор — .+\n\nПриятного просмотра!$/);
        assert.equal(buttons[0][0].text, "▶ Смотреть урок");
        assert.equal(buttons[1][0].text, "📚 Все уроки автора");
      }
      assert.equal(
        buttons[0][0].url,
        "https://example.invalid/lessons/" + update.id,
      );
      assert.equal(
        buttons[1][0].url,
        "https://example.invalid/authors/" + author.slug + "?tab=videos",
      );
    }
    assert.equal((await getAdminVideos())[0].notification, "partial");
    assert.equal((await getVideos()).length, 1);
  });

  const {
    publicAuthors,
    publicVideos,
    mediaReady,
  } = require("../../lib/public-authors.ts");
  await test("author aliases, visibility checks, reassignment and protected removal", async () => {
    const [visible] = await publicVideos(update.id);
    assert.ok(visible.publishedAt instanceof Date);
    assert.equal(visible.authorSlug, author.slug);
    assert.ok(!("userId" in visible || "authorId" in visible));
    const original = author.slug;
    author.slug = "changed-name";
    assert.ok((await saveAuthor(author)).success);
    assert.equal((await publicAuthors(original))[0].slug, author.slug);
    assert.equal(
      (await saveAuthor({ ...author, id: undefined, slug: original })).success,
      false,
    );
    assert.ok((await saveAuthor({ ...author, isActive: false })).success);
    assert.equal((await publicAuthors(original)).length, 0);
    assert.equal((await publicVideos(update.id)).length, 0);
    assert.equal((await deleteVideo(update.id)).success, false);
    assert.equal((await deleteAuthorProfile(author.id)).success, false);
    const other = await saveAuthor({
      displayName: "Other",
      isActive: true,
      slug: "another",
    });
    assert.ok(other.success);
    assert.ok(
      (await saveVideo({ ...update, authorProfileId: other.id })).success,
    );
    assert.equal((await getVideos())[0].authorSlug, "another");
    assert.equal(await count("telegram_broadcasts"), 1);
    assert.ok((await deleteAuthorProfile(author.id)).success);
    assert.ok(
      (
        await saveAuthor({
          id: other.id,
          displayName: "Other",
          isActive: true,
          userId: "writer",
        })
      ).success,
    );
    assert.equal((await person("writer")).role, "author");
    assert.equal((await getAdminVideos())[0].authorId, "writer");
    assert.equal(
      (
        await saveAuthor({
          id: other.id,
          userId: "member",
          displayName: "Hijack",
          isActive: true,
        })
      ).success,
      false,
    );
    await assert.rejects(sql.unsafe("delete from users where id='writer'"), {
      code: "23001",
    });
    await sql.unsafe(
      "update users set identity_disabled_at=now() where id='writer'",
    );
    assert.equal((await publicVideos(update.id)).length, 0);
    assert.equal((await publicAuthors("another")).length, 0);
    assert.equal(await count("telegram_broadcasts"), 1);
    const draft = await saveAuthor({
      displayName: "Draft author",
      isActive: true,
    });
    const lesson = await saveVideo({
      ...input,
      authorProfileId: draft.id,
      link: "https://youtu.be/DraftTest01",
    });
    assert.ok(lesson.success);
    assert.ok(!(await deleteAuthorProfile(draft.id)).success);
    assert.ok((await deleteVideo(lesson.id)).success);
    assert.ok((await deleteAuthorProfile(draft.id)).success);
  });
  const moderation = require("../../actions/moderation.actions.ts");
  await test("role revocation and moderation race produce exactly one new public campaign", async () => {
    const member = await saveAuthor({
      userId: "member",
      displayName: "Review",
      isActive: true,
    });
    assert.ok(member.success);
    assert.equal((await person("member")).role, "client");
    actor = "member";
    await assert.rejects(
      moderation.authorCreateVideo(
        "Review",
        "https://youtu.be/ReviewTest1",
        "Категория",
      ),
    );
    await sql.unsafe("update users set role='author' where id='member'");
    await assert.rejects(moderation.getAuthorContent("writer"));
    await assert.rejects(saveAuthor(author));
    await assert.rejects(saveVideo(update));
    const draft = await moderation.authorCreateVideo(
      "Review",
      "https://youtu.be/ReviewTest1",
      "Категория",
    );
    assert.ok(draft.success);
    assert.equal((await moderation.getAuthorContent(actor)).videos.length, 1);
    assert.ok(
      !(await moderation.authorCreateVideo("Other", input.link, "", update.id))
        .success,
    );
    assert.ok(
      !(await moderation.authorDeleteContent(update.id, "video")).success,
    );
    assert.ok((await moderation.submitForReview(draft.id, "video")).success);
    await assert.rejects(moderation.submitForReview(draft.id, "video"));
    assert.equal(await count("telegram_broadcasts"), 1);
    actor = "moderator";
    await assert.rejects(getAdminVideos());
    await assert.rejects(getAdminAuthorsList());
    await assert.rejects(saveAuthor(author));
    await assert.rejects(deleteVideo(update.id));
    await assert.rejects(saveVideo(update));
    assert.equal(
      (await moderation.getPendingContent()).videos[0].speaker,
      "Review",
    );
    assert.equal(
      (await moderation.moderateContent(draft.id, "invalid", "approve"))
        .success,
      false,
    );
    const results = await concurrent(() =>
      moderation.moderateContent(draft.id, "video", "approve"),
    );
    assert.equal(results.filter((x) => x.success).length, 1);
    assert.equal((await publicVideos(draft.id)).length, 1);
    assert.equal(await count("telegram_broadcasts"), 2);
    actor = "manager";
    const [legacy] = await sql.unsafe(
      "insert into videos(title,link,is_published,status,first_published_at) values('Legacy','https://youtu.be/LegacyFlag1',true,'draft',now()) returning id",
    );
    assert.equal((await publicVideos(legacy.id)).length, 0);
    const legacyUpdate = {
      ...input,
      id: legacy.id,
      title: "Legacy",
      link: "https://youtu.be/LegacyFlag1",
      authorProfileId: member.id,
    };
    assert.ok((await saveVideo(legacyUpdate)).success);
    assert.ok(
      (await saveVideo({ ...legacyUpdate, isPublished: true })).success,
    );
    assert.equal((await publicVideos(legacy.id)).length, 1);
    assert.equal(await count("telegram_broadcasts"), 2);
    await sql.unsafe("update users set role='admin' where id='manager'");
    await assert.rejects(saveAuthor(author));
  });
  await test("old PostgreSQL schema and guarded manual SQL preserve legacy records, quarantine conflicts and keep RLS", async () => {
    const name = "test_" + randomUUID().replaceAll("-", "");
    await control.unsafe("CREATE DATABASE " + name);
    const legacy = postgres({ ...config, database: name, max: 1 });
    const reader = drizzle(legacy);
    const prefix = fs.mkdtempSync(
      path.join(require("node:os").tmpdir(), "menora-lecture-"),
    );
    try {
      fs.mkdirSync(path.join(prefix, "meta"));
      const journal = JSON.parse(
        fs.readFileSync("drizzle/meta/_journal.json", "utf8"),
      );
      journal.entries = journal.entries.slice(0, 17);
      fs.writeFileSync(
        path.join(prefix, "meta/_journal.json"),
        JSON.stringify(journal),
      );
      for (const e of journal.entries)
        fs.copyFileSync(
          "drizzle/" + e.tag + ".sql",
          path.join(prefix, e.tag + ".sql"),
        );
      await migrate(reader, { migrationsFolder: prefix });
      await legacy.unsafe(`
        insert into users(id,first_name) values('writer','Legacy'),('missing','Missing');
        insert into author_profiles(user_id,slug) values('writer','old-writer');
        insert into videos(title,author_id,link,is_published,status) values
          ('Linked','writer','https://youtu.be/LegacyFilm1',true,'published'),
          ('Anonymous',NULL,'https://youtu.be/LegacyFilm2',true,'published'),
          ('Missing','missing','https://youtu.be/LegacyFilm3',true,'published'),
          ('Draft','writer','https://youtu.be/LegacyFilm4',false,'draft'),
          ('Flag','writer','https://youtu.be/LegacyFilm5',true,'draft'),
          ('Status','writer','https://youtu.be/LegacyFilm5',false,'published');
        insert into news(title,slug,content,author_id) values('Story','legacy','Body','writer');
      `);
      assert.equal(await mediaReady(reader), false);
      assert.equal(
        (await publicAuthors("old-writer", reader))[0].displayName,
        "Legacy",
      );
      const old = await publicVideos(undefined, reader);
      assert.deepEqual(old.map((x) => x.title).sort(), ["Anonymous", "Linked"]);
      assert.equal(old.find((x) => x.title === "Linked").speaker, "Legacy");
      const { build } = require("../../scripts/build-lecturer-sql.cjs");
      const first = require("../../scripts/build-video-sql.cjs").build();
      await legacy.unsafe(first.precheck);
      await legacy.unsafe(first.manual);
      assert.equal(await mediaReady(reader), false);
      const artifact = build();
      await legacy.unsafe(
        "create policy fixture_review on videos for select using(false)",
      );
      await assert.rejects(
        legacy.unsafe(artifact.manual),
        /Review existing RLS policies/,
      );
      await legacy.unsafe("rollback");
      await legacy.unsafe("drop policy fixture_review on videos");
      await legacy.unsafe(artifact.precheck);
      await legacy.unsafe(artifact.manual);
      await legacy.unsafe(artifact.manual);
      await migrate(reader, { migrationsFolder: path.resolve("drizzle") });
      assert.equal(await mediaReady(reader), true);
      assert.deepEqual(
        (await publicVideos(undefined, reader)).map((x) => x.title).sort(),
        ["Anonymous", "Linked"],
      );
      const [after] = await legacy.unsafe(`select count(*)::int as n,
        count(author_profile_id)::int as linked, count(youtube_id)::int as keyed,
        count(first_published_at)::int as marked from videos`);
      assert.deepEqual({ ...after }, { n: 6, linked: 4, keyed: 4, marked: 5 });
      assert.equal(
        (
          await legacy.unsafe("select count(*)::int n from telegram_broadcasts")
        )[0].n,
        0,
      );
      assert.equal(
        (
          await legacy.unsafe(
            "select count(*)::int n from news where author_id='writer'",
          )
        )[0].n,
        1,
      );
      assert.equal(
        (
          await legacy.unsafe(
            "select count(*)::int n from pg_class where relnamespace='public'::regnamespace and relname in ('videos','author_profiles','author_slug_aliases') and relrowsecurity",
          )
        )[0].n,
        3,
      );
      await legacy.begin(async (tx) => {
        await tx.unsafe("set local role pg_read_all_data");
        const [denied] = await tx.unsafe(
          "select (select count(*) from videos)+(select count(*) from author_profiles) as n",
        );
        assert.equal(Number(denied.n), 0);
      });
      await legacy.unsafe(
        "insert into author_profiles(user_id,slug) values('missing','new-owner')",
      );
      assert.equal((await publicVideos(undefined, reader)).length, 2);
      await assert.rejects(
        legacy.unsafe(
          "insert into videos(title,link,youtube_id) values('dup','https://youtu.be/LegacyFilm1','LegacyFilm1')",
        ),
        { code: "23505" },
      );
      await assert.rejects(
        legacy.unsafe(
          "insert into videos(title,link,youtube_id) values('bad','invalid','wrong')",
        ),
        { code: "23514" },
      );
    } finally {
      await legacy.end();
      fs.rmSync(prefix, { recursive: true, force: true });
    }
  });
})()
  .catch((e) => {
    console.error(
      e instanceof assert.AssertionError
        ? e
        : {
            message: "Local media test failed",
            code: e.cause?.code || e.code,
            frame: e.stack
              ?.split("\n")
              .find((line) => line.includes("video-release.cjs")),
          },
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end();
    await control.end();
  });
