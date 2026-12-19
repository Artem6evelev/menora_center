/* For the disposable Mini App fixture with real path forwarding and synthetic identity only. */
const { chromium } = require("playwright");
const { installSdk } = require("./miniapp-ui-sdk.cjs");
const assert = require("node:assert/strict");
const base = process.env.MENORAH_BROWSER_BASE || "http://127.0.0.1:3342";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);

let errors = 0;
(async () => {
  const browser = await chromium.launch();
  try {
    for (const [index, lang] of ["ru", "en", "he"].entries()) {
      const context = await browser.newContext({
        locale: lang,
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
      await context.route("**/*", (route) =>
        new URL(route.request().url()).origin === base
          ? route.continue()
          : route.abort(),
      );
      await installSdk(context, {
        id: 987010 + index,
        language: lang,
        start: "kids",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(90000);
      const check = async (name, fn) => {
        try {
          await fn();
          console.log("PASS", lang, name);
        } catch (e) {
          errors++;
          console.log(
            "FAIL",
            lang,
            name,
            e.message.slice(0, 320),
            page.url(),
            (await page.locator("body").innerText()).slice(0, 200),
          );
        }
      };
      const dir = "ltr";
      await check("Kids mobile", async () => {
        await page.goto(base + "/kids?lang=" + lang + "&from=menu&tag=1&tag=2");
        assert.equal(page.url(), base + "/kids?from=menu&tag=1&tag=2");
        const kids = page.locator('main[lang="ru"][dir="ltr"]').last();
        assert.match(await kids.innerText(), /5–12/);
        assert.equal(await kids.locator('a[href*="lang="], a[href*="t.me/"]').count(), 0);
        const links = kids.locator('a[href^="https://wa.me/972553056740?"]');
        assert.equal(await links.count(), 2);
        for (const link of await links.all()) {
          assert.equal(await link.getAttribute("target"), "_blank");
          assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
          assert.equal(
            new URL(await link.getAttribute("href")).searchParams.get("text"),
            "Здравствуйте, Наоми! 👋\nХочу узнать подробнее о занятиях\n«Еврейское детство» в Menorah Kids.",
          );
        }
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
      });
      await check("no preselection from URL and required radio", async () => {
        await page.goto(base + "/register?affiliation=maternal&lang=" + lang);
        const form = page.locator("#questionnaire");
        // Disabled SSR fields do not participate in native validity checks.
        // Wait for the actual choices to become interactive after hydration.
        const choices = form.locator("input[name=affiliation][required]:enabled");
        await choices.first().waitFor();
        assert.equal(await choices.count(), 3);
        assert.equal(
          await form.locator("input[name=affiliation]:checked").count(),
          0,
        );
        assert.equal(await form.evaluate((el) => el.checkValidity()), false);
        assert.equal(
          await form.evaluate((el) => getComputedStyle(el).direction),
          dir,
        );
      });
      await check("signed Mini App gate and private API", async () => {
        await page.goto(base + "/miniapp");
        const filter = page.locator('[data-miniapp-form="filter"]');
        await filter.waitFor();
        assert.equal(
          await filter.evaluate((el) => getComputedStyle(el).direction),
          dir,
        );
        assert.equal(await filter.locator("input:checked").count(), 0);
        assert.equal(
          (
            await context.request.get(base + "/api/telegram/miniapp/kids")
          ).status(),
          401,
        );
        await filter.locator("[value=maternal]").check();
        await filter.locator("[value=female]").check();
        await filter.locator("button[type=submit]").click();
        await page.locator('[data-miniapp-form="profile"]').waitFor();
        assert.equal(
          (
            await context.request.get(
              base + "/api/telegram/miniapp/registrations",
            )
          ).status(),
          401,
        );
      });
      await check("complete profile and open Kids from Home", async () => {
        const form = page.locator('[data-miniapp-form="profile"]');
        for (const [field, value] of Object.entries({
          firstName: "Synthetic",
          lastName: "Journey",
          phone: "+972501234567",
          dateOfBirth: "1991-01-01",
        }))
          await form.locator("#profile-" + field).fill(value);
        await form.locator("#profile-city").fill("Ришон");
        await page
          .getByRole("option")
          .filter({ hasText: "Ришон ле-Цион" })
          .first()
          .click();
        await form.locator("#profile-marital").selectOption("single");
        await form.locator("input[type=checkbox][required]").check();
        await form.locator("button[type=submit]").click();
        await page.locator("[data-screen=home]").waitFor();
        await page.locator(".miniapp-nav button").filter({hasText:"Menorah Kids"}).click();
        await page.locator(".miniapp-kids-hero").waitFor();
        assert.equal(
          (
            await context.request.get(base + "/api/telegram/miniapp/kids")
          ).status(),
          200,
        );
        await page.locator("#kids-tab-programs").click();
        await page.locator('[data-kids-program="Еврейское детство"]').waitFor();
      });
      await context.close();
    }
    const context = await browser.newContext({
      locale: "ru",
      reducedMotion: "reduce",
    });
    await context.route("**/*", (r) =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(18000);
    page.setDefaultNavigationTimeout(90000);
    const sign = async (value) =>
      context.addCookies([{ url: base, name: "_community_fixture", value }]);
    await sign("fixture-questionnaire");
    await page.goto(base + "/dashboard/kids");
    assert.equal(
      new URL(page.url()).searchParams.get("returnTo"),
      "/dashboard/kids",
    );
    await page.locator("#questionnaire").waitFor();
    console.log("PASS direct private URL redirects preserving target");
    await page.locator("#questionnaire [value=maternal]").check();
    await page.locator("#questionnaire [value=female]").check();
    await page.locator("#questionnaire button[type=submit]").click();
    await page.waitForURL(base + "/dashboard");
    await page.getByRole("heading", {level: 1, name: /^Шалом,\s*Synthetic!$/}).waitFor();
    await page.goto(base + "/dashboard/kids");
    await page.getByRole("button", {name:"Программы", exact:true}).click();
    await page
      .getByText("Еврейское детство", { exact: true })
      .first()
      .waitFor();
    console.log(
      "PASS old website member keeps existing fields and can open Kids from dashboard",
    );
    await sign("fixture-editor");
    await page.goto(base + "/dashboard/users?lang=he");
    await page.locator('[aria-label="Фильтры базы людей"]').click();
    const picker = page.locator("#crm-filter-completion");
    await picker.selectOption("outdated");
    await page
      .getByText("נדרש עדכון לשאלון", { exact: true })
      .filter({ visible: true })
      .first()
      .waitFor();
    console.log("PASS CRM outdated questionnaire filter");

    await page.goto(base + "/dashboard/authors");
    await page.getByRole("button", { name: /Создать автора/ }).click();
    await page.getByText("Связать с аккаунтом · необязательно").click();
    await page.locator("select[name=userId]").selectOption("fixture-mom");
    await page.locator("[name=displayName]").fill("Synthetic tutor");
    await page.locator("[name=isActive]").check();
    await page.locator("form button").filter({ hasText: "Сохранить" }).click();
    await page.getByText("Изменения сохранены", { exact: true }).waitFor();
    await page.locator("article").filter({ hasText: "Synthetic tutor" }).waitFor();
    // Compile the write-only route separately from the user interaction.
    // A GET must neither write data nor provide access to the lesson editor.
    const warm = await context.request.get(base + "/api/lessons/save");
    assert.equal(warm.status(), 405);
    await page.goto(base + "/dashboard/videos");
    await page.getByRole("button", { name: /Добавить урок/ }).click();
    await page.locator("[name=authorProfileId]").selectOption({label:"Synthetic tutor"});
    await page
      .locator("[name=link]")
      .fill("https://youtube.com/live/AbCdEf98765");
    await page.locator("input[name=title]").fill("Synthetic video");
    await page.getByRole("button",{name:"Открыть плеер"}).click();
    await page
      .locator("iframe[src*='AbCdEf98765']")
      .waitFor({ state: "attached" });
    const [published] = await Promise.all([
      page.waitForResponse(response =>
        new URL(response.url()).pathname === "/api/lessons/save" &&
        response.request().method() === "POST"),
      page.getByRole("button",{name:"Опубликовать",exact:true}).click(),
    ]);
    assert.equal(published.status(), 200);
    assert.equal((await published.json()).success, true);
    await page.getByText("Изменения сохранены", { exact: true }).waitFor();
    await page.locator("article").filter({ hasText: "Synthetic video" }).waitFor();
    assert.equal(page.url(), base + "/dashboard/videos");
    await sign("");
    await page.goto(base + "/authors");
    await page.getByText("Synthetic tutor", { exact: true }).first().click();
    await page.getByText("Synthetic video", { exact: true }).first().click();
    await page.getByRole("button",{name:/Смотреть урок/}).click();
    await page
      .locator("iframe[src*='AbCdEf98765']")
      .waitFor({ state: "attached" });
    assert.ok(await page.locator("a[href*='watch?v=AbCdEf98765']").count());
    console.log(
      "PASS admin author, video preview, publish, public author and YouTube fallback",
    );
  } finally {
    await browser.close();
  }
  assert.equal(errors, 0);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
