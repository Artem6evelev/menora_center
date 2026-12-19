/* Local Chromium against a disposable Next + PGlite fixture. Mocked Clerk, no OAuth or delivery. */
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.COMMUNITY_BROWSER_BASE || 'http://127.0.0.1:3327';
assert.match(base, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/);
const out =
  process.env.COMMUNITY_TEST_OUTPUT ||
  path.resolve(__dirname, '../../docs/production-readiness-2026-10-20/evidence/browser');
fs.mkdirSync(out, { recursive: true });
async function fixture(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
  );
  assert.equal((await stateFromDB(context)).testDatabase, 'isolated-pglite');
  return context;
}
async function stateFromDB(context) {
  return (await context.request.get(base + '/api/test-state')).json();
}
const button = (p, name) => p.getByRole('button', { name, exact: true });
const join = (p) => button(p, 'Хочу прийти').first().click();
async function edit(p) {
  await p.waitForURL((url) => url.pathname === '/dashboard');
  await p.getByRole('heading', { name: 'Мой Профиль' }).locator('..').getByRole('button').click();
  await p.locator('#profile-firstName:enabled').waitFor();
}
async function child(p, name) {
  await button(p, 'Добавить ребёнка').click();
  await p.getByLabel('Имя ребёнка', { exact: true }).fill(name);
  await p.getByLabel('Дата рождения ребёнка', { exact: true }).fill('2020-01-01');
  await p.getByLabel('Девочка', { exact: true }).check();
  await button(p, 'Сохранить').click();
  await p.getByText(name, { exact: true }).waitFor();
}
async function stop(p) {
  await p.locator('[name=affiliation][value=none]').click();
  await p.locator('[data-registration-stopped] button:enabled').waitFor();
}
const checks = [],
  errors = [];
let browser;
async function check(name, environment, fn) {
  try {
    await fn();
    checks.push({ name, environment, status: 'PASS' });
    console.log('PASS ' + name);
  } catch (e) {
    checks.push({ name, environment, status: 'FAIL', reason: e.message });
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
const visible = async (loc) => {
  await loc.waitFor();
  assert.ok(await loc.isVisible());
};
async function noOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow');
}
async function fields(page, name) {
  await page.locator('#profile-firstName').fill(name);
  await page.locator('#profile-lastName').fill('Synthetic');
  await page.locator('#profile-phone').fill('+972501234567');
  await page.locator('#profile-dateOfBirth').fill('1990-02-03');
  await page.locator('#profile-city').fill('Ришон');
  await page.getByRole('option').filter({ hasText: 'Ришон ле-Цион' }).first().click();
  await page.locator('#profile-marital').selectOption('married');
  await page.locator('#profile-spouse').fill('Synthetic Spouse');
  await page.getByRole('checkbox', { name: /Я соглашаюсь/ }).check();
}
async function login(context, id) {
  await context.clearCookies();
  await context.addCookies([{ name: '_community_fixture', value: id, url: base, sameSite: 'Lax' }]);
}
(async () => {
  browser = await chromium.launch({ headless: true });
  for (const [name, width, height] of [
    ['desktop', 1440, 1000],
    ['mobile', 390, 844],
    ['mobile320', 320, 780],
  ]) {
    const env = 'Local Chromium / mock Clerk / synthetic DB',
      ctx = await fixture(browser, width, height),
      p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => errors.push({ viewport: name, message: e.message }));
    // Compile these routes before the user click: view transitions have their
    // own browser deadline, independent of Playwright's unchanged timeout.
    if (name === 'desktop') {
      for (const path of [
        '/',
        '/register',
        '/api/community/cities?q=' + encodeURIComponent('Ришон'),
        '/events/fixture-event',
      ]) {
        const response = await ctx.request.get(base + path, { timeout: 20000, maxRedirects: 0 });
        assert.equal(response.status(), 200, 'Fixture route unavailable: ' + path);
      }
      const intake = await ctx.request.post(base + '/api/events/intake', {
        timeout: 20000,
        headers: { origin: base },
        data: { eventId: 'fixture-event', intake: null },
      });
      assert.equal(intake.status(), 200);
      const { assessment } = await intake.json();
      assert.equal(assessment.authenticationRequired, true);
      assert.equal(assessment.needsStatusQuestion, true);
    }
    await check(name + ' guest homepage, buttons, dark logo and no overflow', env, async () => {
      await p.goto(base + '/');
      await visible(p.getByText('PRIVATE_SYNTHETIC_EVENT_TITLE', { exact: true }).first());
      assert.equal(await p.getByText('DO_NOT_EXPOSE_HIDDEN_TITLE').count(), 0);
      if (width < 1024) await button(p, 'Открыть меню').click();
      const loginLink = p.getByRole('link', { name: 'Войти', exact: true });
      await visible(loginLink);
      assert.equal(await loginLink.count(), 1);
      assert.equal(await loginLink.getAttribute('href'), '/sign-in');
      await button(p, 'Toggle theme').click();
      await p.locator('html.dark').waitFor();
      await p.getByRole('link', { name: 'Регистрация', exact: true }).first().click();
      await p.waitForURL((url) => url.pathname === '/register');
      assert.equal(await p.locator('input[name=affiliation]').count(), 3);
      await p.locator('html.dark #questionnaire input[name=affiliation]:enabled').first().waitFor();
      const logo = p.locator('img[src="/logos/menora-logo-dark.svg"]:visible').first();
      await visible(logo);
      await logo.evaluate((image) => image.decode());
      assert.ok(await logo.evaluate((e) => e.complete && e.naturalWidth > 0 && e.getBoundingClientRect().width > 0));
      await noOverflow(p);
      await p.evaluate(() => scrollTo(0, 0));
      await p.screenshot({ path: path.join(out, name + '-initial.png'), fullPage: true });
    });
    await check(name + ' direct event new-user branch preserves event context', env, async () => {
      await p.goto(base + '/events/fixture-event');
      await visible(p.getByRole('heading', { name: 'PRIVATE_SYNTHETIC_EVENT_TITLE', exact: true }));
      assert.equal(await p.getByText('DO_NOT_EXPOSE_HIDDEN_TITLE').count(), 0);
      assert.equal(await p.locator('#questionnaire').count(), 0);
      await noOverflow(p);
      await p.evaluate(() => scrollTo(0, 0));
      await p.screenshot({ path: path.join(out, name + '-guest-event.png'), fullPage: true });
      await join(p);
      const intake = p.locator('[data-event-access="question"]');
      await intake.waitFor();
      assert.equal(await intake.locator('input:checked').count(), 0);
      await intake.locator('[value=maternal]').check();
      await button(intake, 'Продолжить').click();
      await p.waitForURL(
        (url) => url.pathname === '/register' && url.searchParams.get('returnTo') === '/events/fixture-event',
      );
      await p.locator('#questionnaire').waitFor();
      assert.equal(await p.locator('[name=affiliation]:checked').count(), 0);
    });
    await check(name + ' questionnaire branch changes, separate gender, children and resources', env, async () => {
      assert.equal(await p.locator('#profile-firstName').count(), 0);
      await p.locator('input[name=affiliation][value=maternal]').check();
      await p.locator('input[name=gender][value=female]').check();
      await fields(p, 'Synthetic Browser');
      await p.getByRole('checkbox', { name: 'Есть дети', exact: true }).check();
      await child(p, 'Synthetic Child');
      assert.equal(await p.locator('[name=jewishStatus]').count(), 0);
      await noOverflow(p);
      await p.evaluate(() => scrollTo(0, 0));
      await p.screenshot({ path: path.join(out, name + '-expanded.png'), fullPage: true });
      await stop(p);
      assert.equal(await p.locator('#profile-firstName').count(), 0);
      await visible(p.locator('[data-registration-stopped] a[href="/events?open=1"]'));
      assert.equal(await p.getByRole('button', { name: 'Продолжить с Google' }).count(), 0);
      await noOverflow(p);
      await p.evaluate(() => scrollTo(0, 0));
      await p.screenshot({ path: path.join(out, name + '-resources.png'), fullPage: true });
      await button(p, 'Изменить ответ').click();
      await p.locator('input[name=affiliation][value=giyur]').check();
      assert.equal(await p.locator('#profile-firstName').inputValue(), 'Synthetic Browser');
      await p.locator('[name=giyurStage][value=advanced]').check();
      assert.equal(await p.getByText('Synthetic Child', { exact: true }).count(), 0);
      await p.locator('[name=giyurStage][value=completed]').check();
      await visible(p.getByText('Synthetic Child', { exact: true }));
      await p.locator('[name=gender][value=male]').check();
      assert.equal(await p.getByText('Synthetic Child', { exact: true }).count(), 0);
    });
    await ctx.close();
  }
  for (const [name, width, height] of [
    ['desktop', 1440, 1000],
    ['mobile', 390, 844],
  ]) {
    const env = 'Local Chromium / mock Clerk / real actions / PGlite';
    let ctx = await fixture(browser, width, height),
      p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => errors.push({ viewport: name + '-private', message: e.message }));
    const id = 'fixture-browser-' + name;
    await check(name + ' old session cannot enter closed events or bypass fresh answers', env, async () => {
      await login(ctx, 'fixture-v1');
      await p.goto(base + '/dashboard/events');
      await p.waitForURL(
        (url) => url.pathname === '/register' && url.searchParams.get('returnTo') === '/dashboard/events',
      );
      await p.locator('#questionnaire').waitFor();
      assert.equal(await p.locator('input[name=affiliation]:checked').count(), 0);
      assert.equal(await p.locator('#profile-firstName').count(), 0);
    });
    await check(
      name + ' authenticated full form persists fields/child and lands exactly on dashboard',
      env,
      async () => {
        await login(ctx, id);
        await p.goto(base + '/register?returnTo=%2Fevents%2Ffixture-event');
        await p.locator('[name=affiliation][value=maternal]').check();
        await p.locator('[name=gender][value=female]').check();
        await fields(p, 'Browser ' + name);
        await p.getByRole('checkbox', { name: 'Есть дети', exact: true }).check();
        await child(p, 'Browser Child ' + name);
        await p.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
        await p.waitForURL(base + '/dashboard');
        await p.reload();
        assert.equal(p.url(), base + '/dashboard');
        await p.goto(base + '/register');
        await edit(p);
        assert.equal(await p.locator('#profile-firstName').inputValue(), 'Browser ' + name);
        assert.equal(await p.locator('#profile-spouse').inputValue(), 'Synthetic Spouse');
        await visible(p.getByText('Browser Child ' + name, { exact: true }));
        const state = await stateFromDB(ctx);
        const u = state.users.find((u) => u.id === id);
        assert.equal(u.filterVersion, 2);
        assert.ok(u.filterCompletedAt);
        assert.equal(u.phone, '+972501234567');
        assert.equal(u.childrenData.length, 1);
      },
    );
    await check(name + ' mother registers her child for free event and state survives refresh', env, async () => {
      await p.goto(base + '/events/fixture-event');
      await join(p);
      await p.getByText('Ваша семья:', { exact: true }).waitFor();
      await p
        .getByText('Browser Child ' + name, { exact: false })
        .first()
        .click();
      await p.getByRole('button', { name: 'Записаться', exact: true }).click();
      await p.getByRole('button', { name: 'Регистрация оформлена', exact: true }).first().waitFor();
      const state = await (await ctx.request.get(base + '/api/test-state')).json();
      const r = state.participants.find((r) => r.userId === id);
      assert.equal(r.status, 'confirmed');
      assert.equal(r.extraData.childrenSnapshot[0].name, 'Browser Child ' + name);
      await p.reload();
      await noOverflow(p);
    });
    await check(name + ' father keeps old child but has no child creation/registration controls', env, async () => {
      await login(ctx, 'fixture-father');
      await p.goto(base + '/dashboard/kids');
      await visible(p.getByText('Existing child', { exact: true }));
      assert.equal(await p.getByRole('button', { name: /Добавить ребен|Добавить ребён/ }).count(), 0);
      await p.goto(base + '/events/fixture-event');
      await join(p);
      await p.getByText('Ваша семья:', { exact: true }).waitFor();
      assert.equal(await p.getByText('Existing child', { exact: true }).count(), 0);
      assert.equal(await p.getByRole('button', { name: /Добавить ребен|Добавить ребён/ }).count(), 0);
      await noOverflow(p);
    });
    await check(name + ' advanced giyur woman registers herself and cannot select existing child', env, async () => {
      await login(ctx, 'fixture-advanced');
      await p.goto(base + '/dashboard/kids');
      await visible(p.getByText('Advanced existing child', { exact: true }));
      assert.equal(await p.getByRole('button', { name: /Добавить ребен|Добавить ребён/ }).count(), 0);
      await p.goto(base + '/events/fixture-event');
      const start = button(p, 'Хочу прийти').first();
      await start.or(button(p, 'Регистрация оформлена').first()).first().waitFor();
      if (
        !(await stateFromDB(ctx)).participants.some(
          (row) => row.userId === 'fixture-advanced' && row.eventId === 'fixture-event',
        )
      ) {
        await start.click();
        await p.getByText('Ваша семья:', { exact: true }).waitFor();
        assert.equal(await p.getByText('Advanced existing child', { exact: true }).count(), 0);
        await p.getByRole('button', { name: 'Записаться', exact: true }).click();
      }
      await p.getByRole('button', { name: 'Регистрация оформлена', exact: true }).first().waitFor();
      const state = await (await ctx.request.get(base + '/api/test-state')).json();
      const r = state.participants.find((r) => r.userId === 'fixture-advanced' && r.eventId === 'fixture-event');
      assert.equal(r.status, 'confirmed');
      assert.equal(r.extraData.family.self, true);
      assert.equal(r.extraData.childrenSnapshot.length, 0);
    });
    await check(
      name + ' administrator manual child registration preserves father and audits reason/actor',
      env,
      async () => {
        await login(ctx, 'fixture-admin');
        await p.goto(base + '/dashboard/kids/manual');
        await p.locator('#manual-parent').fill('fixture-father');
        await p.getByRole('button', { name: 'Найти профиль' }).click();
        await p.getByRole('checkbox', { name: 'Existing child', exact: true }).check();
        await p.locator('#manual-kind').selectOption('program');
        await p.locator('#manual-program').fill('Browser program ' + name);
        await p.locator('#manual-reason').fill('Synthetic father exception ' + name);
        await p.getByRole('button', { name: 'Зарегистрировать ребёнка вручную' }).click();
        await p.getByText(/Ручная запись сохранена и внесена в журнал/).waitFor();
        const state = await stateFromDB(ctx);
        const father = state.users.find((u) => u.id === 'fixture-father');
        assert.equal(father.affiliation, 'maternal');
        assert.equal(father.gender, 'male');
        const audit = state.audit.find((a) => a.reason === 'Synthetic father exception ' + name);
        assert.equal(audit.actorId, 'fixture-admin');
        assert.ok(audit.targetId);
        await noOverflow(p);
        await p.evaluate(() => scrollTo(0, 0));
        await p.screenshot({ path: path.join(out, name + '-manual.png'), fullPage: true });
      },
    );
    await check(name + ' authorized second session reads persisted questionnaire in CRM card', env, async () => {
      await login(ctx, 'fixture-editor');
      await p.goto(base + '/dashboard/users');
      await p.getByPlaceholder('Поиск (имя, тел, город)...').fill('Browser ' + name);
      await button(p, 'Открыть карточку Browser ' + name + ' Synthetic')
        .first()
        .click();
      const card = p.locator('section[aria-label="Сохранённая анкета"]');
      await visible(card);
      await visible(card.getByText('Synthetic Spouse', { exact: true }));
      await visible(card.getByText('Пройден', { exact: true }));
      await visible(card.getByText('Browser Child ' + name, { exact: false }));
      await p.waitForFunction(() => {
        const e = document.querySelector('section[aria-label="Сохранённая анкета"]');
        return e && e.getBoundingClientRect().right <= innerWidth + 1;
      });
      await noOverflow(p);
      await p.evaluate(() => scrollTo(0, 0));
      await p.screenshot({ path: path.join(out, name + '-crm.png'), fullPage: true });
    });
    await check(
      name + ' form error retains values; none stops registration without creating a new account',
      env,
      async () => {
        const actor = 'fixture-none-browser-' + name;
        await login(ctx, actor);
        await p.goto(base + '/register');
        await p.locator('[name=affiliation][value=maternal]').check();
        await p.locator('[name=gender][value=female]').check();
        await fields(p, 'Error ' + name);
        await p.locator('#profile-phone').fill('bad');
        await button(p, 'Сохранить изменения').click();
        await visible(p.getByRole('alert').filter({ hasText: 'Проверьте обязательные поля' }));
        assert.equal(await p.locator('#profile-firstName').inputValue(), 'Error ' + name);
        assert.equal(new URL(p.url()).pathname, '/register');
        await stop(p);
        assert.equal(await p.locator('#profile-firstName').count(), 0);
        await p.reload();
        await p.locator('#questionnaire [name=affiliation]:enabled').first().waitFor();
        assert.equal(await p.locator('[name=affiliation]:checked').count(), 0);
        const event = await ctx.newPage();
        await event.goto(base + '/events/fixture-event');
        await visible(event.getByRole('heading', { name: 'PRIVATE_SYNTHETIC_EVENT_TITLE' }));
        await event.close();
        const db = await stateFromDB(ctx);
        assert.equal(
          db.users.some((u) => u.id === actor),
          false,
        );
        assert.equal(
          db.participants.some((r) => r.userId === actor),
          false,
        );
      },
    );
    await check(
      name + ' logout, back, account switch and reload do not show previous private state (mock session boundary)',
      env,
      async () => {
        await login(ctx, id);
        await p.goto(base + '/dashboard');
        await edit(p);
        assert.equal(await p.locator('#profile-firstName').inputValue(), 'Browser ' + name);
        if (width < 1024) await button(p, 'Открыть меню').click();
        await button(p, 'Выйти из системы').click();
        await p.waitForURL(base + '/');
        await p.goBack();
        await p.waitForURL((url) => !url.pathname.startsWith('/dashboard'));
        assert.equal(await p.locator('#profile-firstName').count(), 0);
        assert.equal(await p.getByText('Browser Child ' + name).count(), 0);
        await login(ctx, 'fixture-father');
        await p.goto(base + '/register');
        await edit(p);
        assert.equal(await p.locator('#profile-lastName').inputValue(), 'Father');
        await p.reload();
        await edit(p);
        assert.equal(await p.locator('#profile-lastName').inputValue(), 'Father');
      },
    );
    // Network fault injection needs an independent Clerk session and routing
    // context. The logout/back test above deliberately kept a stale browser tab.
    await ctx.close();
    ctx = await fixture(browser, width, height);
    p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => errors.push({ viewport: name + '-network', message: e.message }));
    await check(
      name + ' network failure does not complete form and retry saves same entered values',
      env,
      async () => {
        await login(ctx, 'fixture-network-' + name);
        await p.goto(base + '/register');
        await p.locator('[name=affiliation][value=maternal]').check();
        await p.locator('[name=gender][value=female]').check();
        await fields(p, 'Network ' + name);
        await p.route('**/register*', (route) =>
          route.request().method() === 'POST' ? route.abort('failed') : route.continue(),
        );
        await p.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
        const failure = p
          .locator('#questionnaire [role="alert"]')
          .filter({ hasText: 'Не удалось подтвердить сохранение анкеты' });
        await failure.waitFor();
        assert.ok(!/сохранена на сервере|завершить вход/.test(await failure.innerText()));
        assert.equal(await p.locator('#profile-firstName').inputValue(), 'Network ' + name);
        const state = await stateFromDB(ctx);
        assert.equal(
          state.users.some((u) => u.id === 'fixture-network-' + name),
          false,
        );
        await p.unroute('**/register*');
        await p.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
        await p.waitForURL(base + '/dashboard');
        const saved = (await stateFromDB(ctx)).users.filter((u) => u.id === 'fixture-network-' + name);
        assert.equal(saved.length, 1);
        assert.equal(saved[0].firstName, 'Network ' + name);
      },
    );
    await check(name + ' another tab revokes event rights and old open screen cannot register', env, async () => {
      const user = 'fixture-network-' + name;
      await p.goto(base + '/events/fixture-event');
      await join(p);
      await p.getByText('Ваша семья:', { exact: true }).waitFor();
      const second = await ctx.newPage();
      try {
        await second.goto(base + '/dashboard');
        await edit(second);
        await button(second, 'Изменить ответы').click();
        await stop(second);
        await p.bringToFront();
        const [message] = await Promise.all([
          p.waitForEvent('dialog').then(async (dialog) => {
            const text = dialog.message();
            await dialog.dismiss();
            return text;
          }),
          button(p, 'Записаться').click(),
        ]);
        assert.match(message, /Ошибка: Нет доступа к этому профилю/);
        await p.reload();
        await visible(p.getByRole('heading', { name: 'PRIVATE_SYNTHETIC_EVENT_TITLE' }));
        const db = await stateFromDB(ctx);
        assert.equal(
          db.participants.some((r) => r.userId === user),
          false,
        );
        assert.equal(db.users.find((u) => u.id === user).affiliation, 'none');
      } finally {
        await second.close();
      }
    });
    await ctx.close();
  }
})()
  .catch((e) => {
    checks.push({ name: 'suite', status: 'FAIL', reason: e.message });
    console.error(e.stack);
  })
  .finally(async () => {
    fs.writeFileSync(
      path.join(out, 'results.json'),
      JSON.stringify(
        {
          browser: browser?.version(),
          method:
            'Actual local Playwright Chromium; viewport emulation, not physical phones; identity boundary specified for each check; no real OAuth completed',
          checks,
          pageErrors: errors,
        },
        null,
        2,
      ) + '\n',
    );
    await browser?.close();
    console.log(checks.filter((c) => c.status === 'PASS').length + '/' + checks.length + ' browser checks passed');
    if (errors.length || checks.some((c) => c.status === 'FAIL')) process.exitCode = 1;
  });
