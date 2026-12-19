/* Current source in real Chromium. Mock identity and intercepted payment only.
 * No genuine Google callback or live Shutafim verification claim. */
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.COMMUNITY_BROWSER_BASE || 'http://127.0.0.1:3331',
  out =
    process.env.COMMUNITY_TEST_OUTPUT ||
    process.env.COMMUNITY_BROWSER_OUTPUT ||
    path.resolve(__dirname, '../../docs/spec-update-2026-10-21/evidence/browser');
fs.mkdirSync(out, { recursive: true });
assert.match(base, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/);
const btn = (page, name) => page.getByRole('button', { name, exact: true });
async function join(page) {
  await btn(page, 'Хочу прийти').first().click();
}
async function signFromEvent(page) {
  await join(page);
  await btn(page, 'Уже зарегистрированы? Войти').click();
}
async function edit(page) {
  await page.waitForURL((url) => url.pathname === '/dashboard');
  await page.getByRole('heading', { name: 'Мой Профиль' }).locator('..').getByRole('button').click();
  await page.locator('#profile-firstName:enabled').waitFor();
}
const checks = [],
  errors = [];
let browser, lastPage;
async function check(name, fn) {
  try {
    await fn();
    checks.push({ name, status: 'PASS' });
    console.log('PASS ' + name);
  } catch (error) {
    checks.push({ name, status: 'FAIL', message: error.message });
    throw error;
  }
}
async function login(context, id) {
  await context.clearCookies();
  if (id) await context.addCookies([{ name: '_community_fixture', value: id, url: base }]);
}
async function loginAs(context, id) {
  await context.addCookies([{ name: '_community_login_as', value: id, url: base }]);
}
async function state(context) {
  return (await context.request.get(base + '/api/test-state')).json();
}
async function noOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow');
}
async function selectCity(page) {
  await page.locator('#profile-city').fill('Ришон');
  await page.getByRole('option').filter({ hasText: 'Ришон ле-Цион' }).first().waitFor();
  await page.locator('#profile-city').press('ArrowDown');
  await page.locator('#profile-city').press('ArrowUp');
  await page.locator('#profile-city').press('Enter');
  assert.equal(await page.locator('#profile-city').inputValue(), 'Ришон ле-Цион');
}
async function fields(page) {
  await page.locator('#profile-firstName').fill('Browser');
  await page.locator('#profile-lastName').fill('Synthetic');
  await page.locator('#profile-phone').fill('+972501234567');
  await page.locator('#profile-dateOfBirth').fill('1990-02-03');
  await selectCity(page);
  await page.locator('#profile-marital').selectOption('single');
  await page.getByRole('checkbox', { name: /Я соглашаюсь/ }).check();
}
async function addChild(page, name, gender) {
  await page.getByRole('button', { name: 'Добавить ребёнка', exact: true }).click();
  await page.getByLabel('Имя ребёнка', { exact: true }).fill(name);
  await page.getByLabel('Дата рождения ребёнка', { exact: true }).fill('2020-01-01');
  await page.getByLabel(gender === 'male' ? 'Мальчик' : 'Девочка', { exact: true }).check();
  if (name === 'Deleted child') {
    await page.route('**/register*', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await page
      .getByRole('region', { name: 'Дети', exact: true })
      .getByRole('alert')
      .filter({ hasText: /Не удалось сохранить/ })
      .waitFor();
    assert.equal(await page.getByText(name, { exact: true }).count(), 0);
    await page.unroute('**/register*');
  }
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await page.getByText(name, { exact: true }).waitFor();
}
(async () => {
  const probe = await fetch(base + '/api/test-state', { redirect: 'error', signal: AbortSignal.timeout(30000) });
  assert.equal(probe.status, 200);
  assert.equal(
    (await probe.json()).testDatabase,
    'isolated-pglite',
    'Refuse writes unless isolated database is proven',
  );
  const reset = await fetch(base + '/api/test-state', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(reset.status, 200);
  assert.deepEqual(await reset.json(), { reset: true, testDatabase: 'isolated-pglite' });
  for (const route of [
    '/api/community/cities?q=' + encodeURIComponent('Ришон'),
    '/api/community/event-title?id=fixture-long',
    '/events/fixture-long',
    '/register',
    '/sso-callback',
    '/auth/complete',
    '/dashboard/kids',
    '/dashboard/users',
    '/dashboard/events',
    '/dashboard',
    '/sign-in',
  ]) {
    const response = await fetch(base + route, {
      redirect: 'manual',
      headers: { cookie: '_community_fixture=fixture-admin' },
      signal: AbortSignal.timeout(60000),
    });
    const { status } = response;
    await response.arrayBuffer();
    assert.ok(status >= 200 && status < 400, 'Fixture warm-up failed: ' + route);
  }
  browser = await chromium.launch({ headless: true });
  for (const [viewport, width, height] of [
    ['desktop', 1440, 1000],
    ['mobile', 390, 844],
  ]) {
    const context = await browser.newContext({ viewport: { width, height } });
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === base
        ? route.continue()
        : new URL(route.request().url()).hostname === 'shutaf.im'
          ? route.fulfill({
              contentType: 'text/html',
              body: '<!doctype html><p>Intercepted payment, no real provider request</p>',
            })
          : route.abort(),
    );
    const page = await context.newPage();
    lastPage = page;
    page.setDefaultTimeout(30000);
    page.setDefaultNavigationTimeout(60000);
    page.on('pageerror', (error) => errors.push({ viewport, message: error.message }));
    const member = 'fixture-new-' + viewport;
    await check(viewport + ' guest event shows public DB title, navigation home and no hidden title', async () => {
      await page.goto(base + '/events/fixture-long', { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Длинное название мероприятия/ }).waitFor();
      await page.locator('nav a[href="/"]:visible').first().waitFor();
      await noOverflow(page);
      assert.equal(
        (await (await context.request.get(base + '/api/community/event-title?id=fixture-hidden')).json()).title,
        null,
      );
    });
    await check(
      viewport + ' questionnaire header, stopped branch, gender hiding, mandatory giyur stage, cards and links',
      async () => {
        await page.goto(base + '/events/fixture-event');
        await join(page);
        const intake = page.locator('[data-event-access="question"]');
        await intake.locator('[value=maternal]').check();
        await btn(intake, 'Продолжить').click();
        await page.waitForURL(
          (url) => url.pathname === '/register' && url.searchParams.get('returnTo') === '/events/fixture-event',
        );
        const nav = page.getByRole('navigation', { name: 'Вход в общину' });
        assert.equal(await nav.getByRole('link', { name: 'Регистрация', exact: true }).count(), 0);
        await btn(page, 'Уже зарегистрированы? Войти').waitFor();
        assert.equal(await nav.locator('a[href="/"]').count(), 0);
        await page.locator('[name=affiliation][value=none]').click();
        const stopped = page.locator('[data-registration-stopped]');
        await stopped.waitFor();
        assert.equal(await page.locator('[name=gender]').count(), 0);
        assert.equal(await page.locator('#profile-firstName').count(), 0);
        for (const href of ['/', '/events?open=1'])
          assert.equal(await stopped.locator('a[href="' + href + '"]').count(), 1);
        const contact = stopped.getByRole('link', { name: 'Связаться с администратором' });
        assert.equal(new URL(await contact.getAttribute('href')).protocol, 'https:');
        assert.equal(await contact.getAttribute('rel'), 'noopener noreferrer');
        await btn(page, 'Изменить ответ').click();
        await page.locator('[name=affiliation][value=giyur]').check();
        await page.locator('[name=gender][value=female]').check();
        assert.equal(await page.locator('[name=giyurStage][required]').count(), 2);
        assert.equal(await page.locator('[name=giyurStage]:checked').count(), 0);
        assert.equal(await page.getByText('Уточнение для детских прав', { exact: true }).count(), 0);
        await page.locator('[name=affiliation][value=maternal]').check();
        await page.locator('[name=gender][value=male]').check();
        await page.getByRole('checkbox', { name: 'Есть дети', exact: true }).check();
        assert.equal(await page.getByText(/Дети добавляются и записываются с профиля/).count(), 0);
        assert.equal(await page.getByRole('button', { name: 'Добавить ребёнка', exact: true }).count(), 0);
        await page.getByRole('checkbox', { name: 'Есть дети', exact: true }).uncheck();
        await page.locator('[name=gender][value=female]').check();
        const intro = page.getByRole('heading', { name: 'Давайте познакомимся ближе!' });
        await intro.waitFor();
        assert.ok(
          await intro.evaluate(
            (el) =>
              Number(getComputedStyle(el).fontWeight) >= 700 && getComputedStyle(el).color !== 'rgba(0, 0, 0, 0)',
          ),
        );
        await page.getByText(/Ваши ответы помогут нам/).waitFor();
        await noOverflow(page);
        await page.screenshot({ path: path.join(out, viewport + '-cards.png'), fullPage: true });
      },
    );
    let attempt;
    await check(viewport + ' city search keyboard, empty/error/retry and clearing stale selection', async () => {
      await fields(page);
      await page.locator('#profile-city').fill('zzzzzzzz');
      await page.getByText('Ничего не найдено. Проверьте название.', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Продолжить с Google', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Выберите город из справочника' }).waitFor();
      let held;
      await page.route('**/api/community/cities?**', (route) => {
        held = route;
      });
      await page.locator('#profile-city').fill('Тель');
      await page.getByRole('status').filter({ hasText: 'Загружаем города…' }).waitFor();
      await page
        .getByRole('alert')
        .filter({ hasText: /Не удалось загрузить справочник/ })
        .waitFor({ timeout: 20000 });
      if (held) await held.abort().catch(() => {});
      await page.unroute('**/api/community/cities?**');
      await page.getByRole('button', { name: 'Повторить', exact: true }).click();
      await page.getByRole('option').first().waitFor();
      await selectCity(page);
    });
    await check(
      viewport + ' anonymous child save/edit/delete persists protected draft across reload without duplication',
      async () => {
        await page.locator('#profile-marital').selectOption('married');
        await page.locator('#profile-spouse').fill('Fixture spouse');
        await page.getByRole('checkbox', { name: 'Есть дети', exact: true }).check();
        await addChild(page, 'First child', 'female');
        await page.getByRole('button', { name: 'Изменить', exact: true }).first().click();
        await page.getByLabel('Имя ребёнка', { exact: true }).fill('Edited child');
        await page.route('**/register*', async (route) => {
          if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 800));
          return route.continue();
        });
        await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
        await page.getByRole('button', { name: 'Добавить ребёнка', exact: true }).waitFor();
        await page.unroute('**/register*');
        await addChild(page, 'Deleted child', 'male');
        const cards = page.getByRole('region', { name: 'Дети', exact: true });
        await cards
          .locator('div')
          .filter({ has: page.getByText('Deleted child', { exact: true }) })
          .filter({ has: page.getByRole('button', { name: 'Удалить', exact: true }) })
          .last()
          .getByRole('button', { name: 'Удалить', exact: true })
          .click();
        await page.getByText('Deleted child', { exact: true }).waitFor({ state: 'detached' });
        await addChild(page, 'Second saved child', 'male');
        await page.getByText('Черновик сохранён', { exact: true }).waitFor();
        attempt = (await state(context)).drafts.find(
          (d) => !d.consumedAt && d.payload.form?.childrenData?.some((child) => child.name === 'Second saved child'),
        )?.id;
        assert.ok(attempt);
        await page.reload();
        await page.getByText('Edited child', { exact: true }).waitFor();
        assert.equal(await page.getByText('Deleted child', { exact: true }).count(), 0);
        assert.equal(await page.locator('#profile-city').inputValue(), 'Ришон ле-Цион');
        const draft = (await state(context)).drafts.find((d) => d.id === attempt);
        assert.equal(draft.payload.form.childrenData.length, 2);
        assert.equal(draft.payload.form.childrenData[0].gender, 'female');
        assert.equal(draft.payload.returnTo, '/events/fixture-event');
      },
    );
    await check(
      viewport +
        ' new registration retries cancelled mock OAuth, saves proper profile and retains event context on the way to dashboard',
      async () => {
        await loginAs(context, member);
        await context.addCookies([{ name: '_community_oauth_cancel', value: '1', url: base }]);
        await page.getByRole('button', { name: 'Продолжить с Google', exact: true }).click();
        await page
          .getByRole('alert')
          .filter({ hasText: /Не удалось завершить вход/ })
          .waitFor();
        await page.reload();
        await page.getByText('Edited child', { exact: true }).waitFor();
        await context.addCookies([{ name: '_community_oauth_cancel', value: '0', url: base }]);
        await page.getByRole('button', { name: 'Продолжить с Google', exact: true }).click();
        await page.waitForURL(base + '/dashboard');
        const u = (await state(context)).users.find((u) => u.id === member);
        assert.equal(u.cityId, '8300');
        assert.equal(u.childrenData.length, 2);
        assert.equal(u.childrenData[1].gender, 'male');
        assert.equal(
          (await state(context)).participants.filter((r) => r.userId === member && r.eventId === 'fixture-event')
            .length,
          0,
        );
        assert.equal(u.childrenData[0].gender, 'female');
        assert.equal(u.childrenData[0].parentId, member);
        assert.equal((await state(context)).users.filter((u) => u.id === member).length, 1);
        assert.equal(
          (await state(context)).drafts.find((d) => d.id === attempt).payload.returnTo,
          '/events/fixture-event',
        );
        await page.reload();
        assert.equal(page.url(), base + '/dashboard');
      },
    );
    await check(
      viewport +
        ' permanent profile and two children survive reload, logout and a fresh login without resetting the filter',
      async () => {
        const before = (await state(context)).users.find((u) => u.id === member);
        const ids = before.childrenData.map((c) => c.id);
        assert.equal(new Set(ids).size, 2);
        for (const [key, value] of Object.entries({
          affiliation: 'maternal',
          gender: 'female',
          firstName: 'Browser',
          lastName: 'Synthetic',
          phone: '+972501234567',
          city: 'Ришон ле-Цион',
          cityId: '8300',
          maritalStatus: 'married',
          spouseName: 'Fixture spouse',
          hasChildren: true,
          agreedToPrivacy: true,
          filterVersion: 2,
          isProfileComplete: true,
        }))
          assert.equal(before[key], value, key);
        assert.ok(before.dateOfBirth.startsWith('1990-02-03'));
        assert.ok(before.filterCompletedAt);
        assert.equal(before.email, member + '@example.invalid');
        assert.ok(before.childrenData.every((c) => c.parentId === member));
        await page.goto(base + '/dashboard');
        await page.getByRole('heading', { name: 'Мой Профиль', exact: true }).waitFor();
        await page.getByText('Second saved child', { exact: true }).waitFor();
        async function checkFields() {
          await page.goto(base + '/register');
          await edit(page);
          await page.waitForFunction(() => document.querySelector('#profile-firstName')?.matches(':enabled'));
          for (const [name, value] of Object.entries({
            firstName: 'Browser',
            lastName: 'Synthetic',
            phone: '+972501234567',
            dateOfBirth: '1990-02-03',
            city: 'Ришон ле-Цион',
            marital: 'married',
            spouse: 'Fixture spouse',
          }))
            assert.equal(await page.locator('#profile-' + name).inputValue(), value);
          assert.equal(await page.getByRole('checkbox', { name: /Я соглашаюсь/ }).isChecked(), true);
          assert.equal(await page.getByRole('checkbox', { name: 'Есть дети', exact: true }).isChecked(), true);
          await page.getByText('Second saved child', { exact: true }).waitFor();
        }
        await checkFields();
        await page.reload();
        await edit(page);
        await page.getByText('Second saved child', { exact: true }).waitFor();
        assert.equal(await page.getByRole('checkbox', { name: /Я соглашаюсь/ }).isChecked(), true);
        await login(context, null);
        await loginAs(context, member);
        await page.goto(base + '/events/fixture-event');
        await page.getByRole('heading', { name: 'PRIVATE_SYNTHETIC_EVENT_TITLE', exact: true }).waitFor();
        await signFromEvent(page);
        await page.waitForURL(base + '/dashboard');
        await checkFields();
        const after = (await state(context)).users.find((u) => u.id === member);
        assert.deepEqual(
          after.childrenData.map((c) => c.id),
          ids,
        );
        assert.equal(after.filterRevision, before.filterRevision);
        assert.equal(after.filterCompletedAt, before.filterCompletedAt);
        assert.equal((await state(context)).users.filter((u) => u.id === member).length, 1);
      },
    );
    await check(
      viewport +
        ' sign-in without an event and an unsupported external return target use the safe dashboard fallback',
      async () => {
        for (const query of ['', '?returnTo=%2F%2Foutside.invalid']) {
          await login(context, null);
          await loginAs(context, member);
          await page.goto(base + '/sign-in' + query);
          await page.getByRole('button', { name: 'Войти через Google', exact: true }).click();
          await page.waitForURL(base + '/dashboard');
        }
      },
    );
    await check(viewport + ' existing member login goes to dashboard and event remains accessible', async () => {
      await login(context, null);
      await loginAs(context, member);
      await page.goto(base + '/events/fixture-second');
      await signFromEvent(page);
      await page.waitForURL(base + '/dashboard');
      await page.goto(base + '/events/fixture-second');
      await page.getByRole('heading', { name: 'SECOND_EVENT_RETURN_TARGET', exact: true }).waitFor();
    });
    await check(
      viewport + ' old member login retains event target but requires current filter before dashboard',
      async () => {
        await login(context, null);
        await loginAs(context, viewport === 'desktop' ? 'fixture-v1' : 'fixture-legacy');
        await page.goto(base + '/events/fixture-second');
        await signFromEvent(page);
        await page.waitForURL('**/register?**');
        assert.equal(await page.locator('[name=affiliation]:checked').count(), 0);
        await page.locator('[name=affiliation][value=maternal]').check();
        await page.locator('[name=gender][value=male]').check();
        await fields(page);
        await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
        await page.waitForURL(base + '/dashboard');
        await page.goto(base + '/events/fixture-second');
      },
    );
    await check(
      viewport + ' separate tabs preserve independent event targets through questionnaire/login header',
      async () => {
        await login(context, null);
        await loginAs(context, member);
        await page.goto(base + '/register?returnTo=%2Fevents%2Ffixture-event');
        await page.locator('[name=affiliation][value=maternal]').check();
        await page.locator('#profile-firstName').fill('Tab A ' + viewport);
        const second = await context.newPage();
        await second.goto(base + '/register?returnTo=%2Fevents%2Ffixture-second');
        await second.locator('[name=affiliation][value=maternal]').check();
        await second.locator('#profile-firstName').fill('Tab B ' + viewport);
        await second.getByText('Черновик сохранён', { exact: true }).waitFor();
        await page.getByText('Черновик сохранён', { exact: true }).waitFor();
        const drafts = (await state(context)).drafts;
        const a = drafts.find((d) => d.payload.form?.firstName === 'Tab A ' + viewport && !d.consumedAt);
        const b = drafts.find((d) => d.payload.form?.firstName === 'Tab B ' + viewport && !d.consumedAt);
        assert.notEqual(a.id, b.id);
        assert.equal(a.payload.returnTo, '/events/fixture-event');
        assert.equal(b.payload.returnTo, '/events/fixture-second');
        await btn(page, 'Уже зарегистрированы? Войти').click();
        await page.waitForURL(base + '/dashboard');
        await btn(second, 'Уже зарегистрированы? Войти').click();
        await second.waitForURL(base + '/dashboard');
        const after = await state(context);
        for (const draft of [a, b])
          assert.deepEqual(after.drafts.find((d) => d.id === draft.id).payload, draft.payload);
        assert.equal(after.users.find((u) => u.id === member).firstName, 'Browser');
        await second.close();
      },
    );
    await check(
      viewport + ' mandatory giyur stage before dashboard; advanced denies, completed allows saved existing child',
      async () => {
        const id = 'fixture-giyur-' + viewport;
        await login(context, id);
        await page.goto(base + '/register');
        assert.equal(await page.locator('[name=giyurStage][required]').count(), 2);
        assert.equal(await page.locator('[name=giyurStage]:checked').count(), 0);
        await page.locator('[name=giyurStage][value=advanced]').check();
        await fields(page);
        await btn(page, 'Сохранить изменения').click();
        await page.waitForURL(base + '/dashboard');
        assert.equal((await state(context)).users.find((u) => u.id === id).giyurStage, 'advanced');
        await page.goto(base + '/events/fixture-paid');
        await join(page);
        await page.getByText('Ваша семья:', { exact: true }).waitFor();
        assert.equal(await page.getByRole('checkbox', { name: /Existing giyur child/ }).count(), 0);
        assert.equal(await btn(page, 'Добавить ребёнка').count(), 0);
        await page.goto(base + '/dashboard');
        await edit(page);
        await page.locator('[name=giyurStage][value=completed]').check();
        await page.getByRole('checkbox', { name: 'Есть дети', exact: true }).check();
        await btn(page, 'Добавить ребёнка').waitFor();
        await btn(page, 'Сохранить изменения').click();
        await page.getByRole('heading', { name: 'Мой Профиль' }).waitFor();
        assert.equal((await state(context)).users.find((u) => u.id === id).giyurStage, 'completed');
        await page.goto(base + '/events/fixture-paid');
        await join(page);
        await page.getByRole('checkbox', { name: /Existing giyur child/ }).check();
        await page.getByText('125.35 ₪', { exact: true }).waitFor();
      },
    );
    await check(
      viewport + ' Shutafim retains calculated amount, selected child and pending status on iframe close',
      async () => {
        await login(context, member);
        await page.goto(base + '/events/fixture-paid');
        await join(page);
        await page.getByRole('checkbox', { name: /Edited child/ }).check();
        await page.getByRole('button', { name: 'Увеличить количество взрослых', exact: true }).click();
        assert.ok(await page.getByText('225.45 ₪', { exact: true }).isVisible());
        await page.getByRole('button', { name: 'Оплатить', exact: true }).click();
        const frame = page.locator('iframe[title="Оплата Shutafim"]');
        await frame.waitFor();
        assert.equal(new URL(await frame.getAttribute('src')).searchParams.get('price'), '225.45');
        await noOverflow(page);
        await page.screenshot({ path: path.join(out, viewport + '-iframe.png'), fullPage: true });
        await page.getByRole('button', { name: 'Закрыть окно оплаты', exact: true }).click();
        await page.reload();
        const rows = (await state(context)).participants.filter(
          (r) => r.userId === member && r.eventId === 'fixture-paid',
        );
        assert.equal(rows.length, 1);
        assert.equal(rows[0].status, 'pending');
      },
    );
    await check(viewport + ' unavailable original event gives clear safe fallback after login', async () => {
      await login(context, null);
      await loginAs(context, member);
      const missing = await page.goto(base + '/events/deleted-event');
      assert.equal(missing.status(), 404);
      assert.equal(await btn(page, 'Хочу прийти').count(), 0);
      await page.goto(base + '/sign-in?returnTo=%2Fevents%2Fdeleted-event');
      await btn(page, 'Войти через Google').click();
      await page.waitForURL(base + '/dashboard');
      await page.getByRole('heading', { name: 'Мой Профиль' }).waitFor();
    });
    await check(
      viewport + ' none persists without gender UI, preserves old profile and has no redirect loop/admission',
      async () => {
        await login(context, member);
        await page.goto(base + '/dashboard');
        await edit(page);
        await btn(page, 'Изменить ответы').click();
        await page.locator('[name=affiliation][value=none]').click();
        await page.locator('[data-registration-stopped] button:enabled').waitFor();
        assert.equal(await page.locator('[name=gender]').count(), 0);
        await page.reload();
        await page.locator('[data-registration-stopped]').waitFor();
        const user = (await state(context)).users.find((u) => u.id === member);
        assert.equal(user.gender, 'female');
        assert.equal(user.affiliation, 'none');
        assert.equal(user.filterVersion, null);
        await page.goto(base + '/dashboard/events');
        await page.waitForURL(
          (url) => url.pathname === '/register' && url.searchParams.get('returnTo') === '/dashboard/events',
        );
        await page.locator('[data-registration-stopped]').waitFor();
        assert.equal(await btn(page, 'Хочу прийти').count(), 0);
      },
    );
    await check(
      viewport + ' administrative person card reads saved child gender and canonical city after resource choice',
      async () => {
        await login(context, 'fixture-editor');
        await page.goto(base + '/dashboard/users');
        await page.getByPlaceholder('Поиск (имя, тел, город)...').fill(member);
        await page.waitForFunction(
          () => document.querySelectorAll('button[aria-label="Открыть карточку Browser Synthetic"]').length === 1,
        );
        await page.getByRole('button', { name: 'Открыть карточку Browser Synthetic', exact: true }).click();
        const card = page.getByRole('region', { name: 'Сохранённая анкета', exact: true });
        await card.waitFor();
        await card.getByText(member + '@example.invalid', { exact: true }).waitFor();
        await page.waitForFunction(() => {
          const card = document.querySelector('[aria-label="Сохранённая анкета"]');
          return card && card.getBoundingClientRect().right <= innerWidth + 1;
        });
        assert.ok(await card.getByText('8300', { exact: true }).isVisible());
        assert.ok(await card.getByText('Fixture spouse', { exact: true }).isVisible());
        await card.getByText(/Second saved child.*Мальчик/).scrollIntoViewIfNeeded();
        assert.ok(await card.getByText(/Second saved child.*Мальчик/).isVisible());
        await card.getByText(/Edited child.*Девочка/).scrollIntoViewIfNeeded();
        assert.ok(await card.getByText(/Edited child.*Девочка/).isVisible());
        await noOverflow(page);
        await page.screenshot({ path: path.join(out, viewport + '-person-card.png'), fullPage: true });
      },
    );
    await check(
      viewport + ' late notification and moderation requests after an account switch are denied without page errors',
      async () => {
        // Hold each action independently. Waiting only for notifications could
        // miss a rejection from the sidebar after the original tab navigated.
        for (const [action, matches] of [
          ['notifications', (body) => body.includes('fixture-admin')],
          ['moderation count', (body) => body === '[]'],
        ]) {
          await login(context, 'fixture-admin');
          let held;
          const handler = (route) => {
            const request = route.request();
            if (!held && request.method() === 'POST' && matches(request.postData() || '')) {
              held = route;
              return;
            }
            return route.continue();
          };
          await context.route('**/dashboard/events', handler);
          await page.goto(base + '/dashboard/events');
          await page
            .getByRole('heading', { name: /Мероприятия|События/ })
            .first()
            .waitFor();
          for (let i = 0; !held && i < 200; i++) await new Promise((resolve) => setTimeout(resolve, 25));
          assert.ok(held, action + ' request intercepted');
          const observed = page.waitForResponse((response) => response.request() === held.request());
          await login(context, 'fixture-father');
          await held.continue();
          const denied = await observed;
          // Next Server Actions reject the RSC response on authorization errors.
          assert.equal(denied.status(), 500, action);
          assert.equal(denied.request().method(), 'POST');
          assert.ok(matches(denied.request().postData() || ''), action);
          // The response status is authoritative here. Unhandled rejections are
          // collected through navigation, including any late sidebar errors.
          console.log('Denied ' + action + ' request after account switch');
          await page.waitForTimeout(200);
          assert.deepEqual(errors.filter((error) => error.viewport === viewport), []);
          await context.unroute('**/dashboard/events', handler);
          await page.goto(base + '/dashboard/events');
          await page.waitForURL(base + '/events');
          assert.equal(await page.locator('a[href="/dashboard/users"]').count(), 0);
          assert.deepEqual(errors.filter((error) => error.viewport === viewport), []);
        }
      },
    );
    await context.close();
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    path.join(out, 'results.json'),
    JSON.stringify(
      {
        environment: base,
        identity: 'mock Clerk, including SSO callback component; not genuine OAuth',
        database: 'isolated PGlite',
        payments: 'external request intercepted; no real payment',
        checks,
        errors,
      },
      null,
      2,
    ),
  );
  console.log(checks.length + '/' + checks.length + ' browser checks passed');
})()
  .catch(async (error) => {
    if (lastPage) {
      await lastPage.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }).catch(() => {});
      fs.writeFileSync(
        path.join(out, 'failure-page.txt'),
        lastPage.url() +
          '\n' +
          (await lastPage
            .locator('body')
            .innerText()
            .catch(() => '')),
      );
    }
    console.error(error.stack);
    fs.writeFileSync(
      path.join(out, 'failure.json'),
      JSON.stringify({ checks, errors, message: error.message }, null, 2),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
  });
