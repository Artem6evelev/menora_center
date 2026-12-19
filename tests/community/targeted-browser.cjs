/* Targeted local Chromium checks. Real Next/actions/PGlite; mocked identity.
 * Shutafim requests are intercepted: no provider traffic or real payments. */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.COMMUNITY_BROWSER_BASE || 'http://127.0.0.1:3331';
assert.match(base,/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/);
const output = process.env.COMMUNITY_TEST_OUTPUT || path.resolve(__dirname, '../../docs/targeted-fixes-2026-10-21/evidence/browser');
fs.mkdirSync(output, { recursive: true });
const checks = [], errors = [], paymentRequests = [];
const hint = 'Укажите этап гиюра *';
let browser;
async function check(name, fn) {
  await fn(); checks.push({ name, status: 'PASS' }); console.log('PASS ' + name);
}
async function login(context, id) {
  await context.clearCookies();
  await context.addCookies([{ name: '_community_fixture', value: id, url: base, sameSite: 'Lax' }]);
}
async function state(context) { return (await context.request.get(base + '/api/test-state')).json(); }
async function noOverflow(page) { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
async function fields(page) {
  await page.locator('#profile-firstName').fill('Browser');
  await page.locator('#profile-lastName').fill('Synthetic');
  await page.locator('#profile-phone').fill('+972501234567');
  await page.locator('#profile-dateOfBirth').fill('1990-02-03');
  await page.locator('#profile-city').fill('Ришон');
  await page.getByRole('option').filter({hasText:'Ришон ле-Цион'}).first().click();
  await page.locator('#profile-marital').selectOption('single');
  await page.getByRole('checkbox', { name: /Я соглашаюсь/ }).check();
}
async function iframePrice(page, price) {
  const iframe = page.locator('iframe[title="Оплата Shutafim"]');
  await iframe.waitFor({ state: 'visible' });
  const url = new URL(await iframe.getAttribute('src'));
  assert.equal(url.origin, 'https://shutaf.im');
  assert.equal(url.pathname, '/donate/menorah_rishon');
  for (const [key, value] of Object.entries({ price, quantity: '1', cur: 'ILS', payments: '1', lang: 'ru', campaign: 'synthetic' })) assert.equal(url.searchParams.get(key), value);
  assert.ok(url.searchParams.get('custom1'));
  await page.frameLocator('iframe[title="Оплата Shutafim"]').getByText('Synthetic payment window').waitFor();
  return url.searchParams.get('custom1');
}
(async () => {
  browser = await chromium.launch({ headless: true });
  for (const [viewport, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height } });
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === base) return route.continue();
      if (url.origin === 'https://shutaf.im') {
        paymentRequests.push(url.toString());
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Synthetic payment</title><p>Synthetic payment window</p>' });
      }
      return route.abort('blockedbyclient');
    });
    assert.equal((await state(context)).testDatabase,'isolated-pglite');
    const page = await context.newPage(); page.setDefaultTimeout(20000);
    page.on('pageerror', error => errors.push({ viewport, message: error.message }));
    for (const gender of ['female', 'male']) for (const affiliation of ['maternal', 'giyur']) {
      for (const stage of affiliation === 'giyur' ? [null, 'advanced', 'completed'] : [null]) {
        await check(`${viewport} ${gender} ${affiliation}/${stage}: stage validation, dashboard redirect, refresh and persistence`, async () => {
          const id = `fixture-target-${viewport}-${gender}-${affiliation}-${stage}`;
          await login(context, id); await page.goto(base + '/register?returnTo=%2Fevents%2Ffixture-paid');
          await page.locator(`[name=affiliation][value=${affiliation}]`).check();
          await page.locator(`[name=gender][value=${gender}]`).check();
          assert.equal(await page.locator('[name=affiliation]').count(), 3);
          if (affiliation === 'giyur') {
            assert.ok(await page.getByText(hint, { exact: true }).isVisible());
            assert.equal(await page.locator('[name=giyurStage]').count(), 2);
            assert.equal(await page.locator('[name=giyurStage][required]').count(), 2);
            if (stage) await page.locator(`[name=giyurStage][value=${stage}]`).check();
          }
          await fields(page); await noOverflow(page);
          await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
          if (affiliation === 'giyur' && !stage) {
            assert.equal(await page.locator('[name=giyurStage]:invalid').count(),2);
            assert.equal((await state(context)).users.some(u=>u.id===id),false);
            assert.equal(new URL(page.url()).pathname,'/register');
            await page.getByRole('checkbox',{name:'Есть дети',exact:true}).check();
            assert.equal(await page.getByRole('button',{name:'Добавить ребёнка',exact:true}).count(),0);
            return;
          }
          await page.waitForURL(base + '/dashboard');
          await page.reload(); assert.equal(page.url(), base + '/dashboard');
          const saved = (await state(context)).users.find(user => user.id === id);
          assert.equal(saved.affiliation, affiliation); assert.equal(saved.giyurStage, stage);
          await page.getByRole('heading',{name:'Мой Профиль'}).waitFor();
          await page.getByRole('heading',{name:'Мой Профиль'}).locator('..').getByRole('button').click();
          await page.locator('#profile-firstName:enabled').waitFor();
          assert.equal(await page.locator('[name=giyurStage]:checked').count(), stage ? 1 : 0);
          if (stage) assert.equal(await page.locator('[name=giyurStage]:checked').inputValue(), stage);
          await page.getByRole('checkbox', { name: 'Есть дети', exact: true }).check();
          assert.equal(await page.getByRole('button', { name: 'Добавить ребёнка', exact: true }).count(), gender === 'female' && (affiliation === 'maternal' || stage === 'completed') ? 1 : 0);
        });
      }
    }
    await check(viewport + ' Shutafim calculates family prices, reopens identical selection and locks pending amount', async () => {
      await login(context, 'fixture-mom'); await page.goto(base + '/events/fixture-paid');
      await page.getByRole('button', { name: 'Хочу прийти', exact: true }).first().click();
      await page.getByRole('checkbox', { name: /Synthetic child/ }).check();
      await page.getByRole('button', { name: 'Увеличить количество взрослых', exact: true }).click();
      await page.getByText('225.45 ₪', { exact: true }).waitFor();
      await noOverflow(page);
      await page.getByRole('button', { name: 'Оплатить', exact: true }).click();
      const firstId = await iframePrice(page, '225.45');
      assert.equal((await state(context)).participants.find(row => row.id === firstId).status, 'pending');
      await page.screenshot({ path: path.join(output, viewport + '-iframe.png'), fullPage: true });
      await page.getByRole('button', { name: 'Закрыть окно оплаты', exact: true }).click();
      assert.equal(await page.locator('iframe[title="Оплата Shutafim"]').count(), 0);
      assert.equal((await state(context)).participants.find(row => row.id === firstId).status, 'pending');
      await page.getByRole('button', { name: 'Хочу прийти', exact: true }).first().click();
      await page.getByText('100.1 ₪', { exact: true }).waitFor();
      const conflict = page.waitForEvent('dialog').then(async dialog => {
        const message=dialog.message();await dialog.dismiss();return message;
      });
      await page.getByRole('button',{name:'Оплатить',exact:true}).click();
      assert.match(await conflict,/ожидающая оплаты запись с другим составом/);
      assert.equal(await page.locator('iframe[title="Оплата Shutafim"]').count(),0);
      const pending=(await state(context)).participants.find(row=>row.id===firstId);
      assert.equal(pending.status,'pending');assert.equal(pending.extraData.amountAgorot,22545);
      assert.deepEqual(pending.extraData.childIds,['fixture-child']);
      await page.getByRole('checkbox',{name:/Synthetic child/}).check();
      await page.getByRole('button',{name:'Увеличить количество взрослых',exact:true}).click();
      await page.getByText('225.45 ₪',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Оплатить',exact:true}).click();
      assert.equal(await iframePrice(page,'225.45'),firstId);
      await page.getByRole('button',{name:'Закрыть окно оплаты',exact:true}).click();
      // A changed family cannot overwrite another pending order. Use an
      // independent, fully validated profile to exercise spouse repricing.
      const spouseActor='fixture-target-'+viewport+'-female-maternal-null';
      await login(context,spouseActor);await page.goto(base+'/events/fixture-paid');
      await page.getByRole('button',{name:'Хочу прийти',exact:true}).first().click();
      await page.getByRole('button',{name:'Указать супруга/у',exact:true}).click();
      await page.getByPlaceholder('Имя супруга/и').fill('Added spouse');
      await page.getByText('200.2 ₪',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Оплатить',exact:true}).click();
      const spouseId=await iframePrice(page,'200.2');
      assert.notEqual(spouseId,firstId);
      assert.equal((await state(context)).participants.find(row=>row.id===spouseId).userId,spouseActor);
      await page.getByRole('button',{name:'Закрыть окно оплаты',exact:true}).click();
      await page.getByRole('button',{name:'Хочу прийти',exact:true}).first().click();
      await page.getByText('100.1 ₪',{exact:true}).waitFor();
      await page.getByRole('checkbox', { name: /Added spouse/ }).check();
      await page.getByText('200.2 ₪', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Отмена', exact: true }).click();
      await page.reload();
      const rows = (await state(context)).participants.filter(row => row.eventId === 'fixture-paid' && row.userId === 'fixture-mom');
      assert.equal(rows.length, 1); assert.equal(rows[0].status, 'pending');
      assert.equal(rows[0].id,firstId);assert.equal(rows[0].extraData.amountAgorot,22545);
      assert.equal((await state(context)).users.find(user=>user.id===spouseActor).spouseName,'Added spouse');
    });
    await check(viewport + ' existing advanced woman can select self, sees no old child or child creation', async () => {
      await login(context, 'fixture-advanced'); await page.goto(base + '/events/fixture-paid');
      await page.getByRole('button', { name: 'Хочу прийти', exact: true }).first().click();
      await page.getByText('Ваша семья:', { exact: true }).waitFor();
      assert.equal(await page.getByText(/Advanced existing child/).count(), 0);
      assert.equal(await page.getByRole('button', { name: /Добавить ребёнка/ }).count(), 0);
      await page.getByRole('button', { name: 'Оплатить', exact: true }).click();
      const id = await iframePrice(page, '100.1');
      assert.equal((await state(context)).participants.find(row => row.id === id).status, 'pending');
      await page.getByRole('button', { name: 'Закрыть окно оплаты', exact: true }).click();
    });
    await check(viewport + ' third category stays informational and cannot register', async () => {
      await login(context, 'fixture-none-father'); await page.goto(base + '/register');
      assert.equal(await page.locator('#profile-firstName').count(), 0);
      await page.locator('[data-registration-stopped]').waitFor();
      await page.goto(base + '/events/fixture-paid');
      assert.equal(await page.getByRole('button',{name:'Оплатить',exact:true}).count(),0);
      await page.getByRole('heading',{name:'SYNTHETIC_PAID_EVENT',exact:true}).waitFor();
      await page.getByRole('button',{name:'Хочу прийти',exact:true}).first().click();
      await page.locator('[data-event-interest-form]').waitFor();
      assert.equal(await page.getByRole('button',{name:'Оплатить',exact:true}).count(),0);
      assert.equal((await state(context)).participants.some(row=>row.userId==='fixture-none-father'),false);
      await noOverflow(page);
    });
    await check(viewport + ' unverified payment callback cannot mark a pending registration paid', async () => {
      const before = (await state(context)).participants.find(row => row.userId === 'fixture-mom' && row.eventId === 'fixture-paid');
      const response = await context.request.post(base + '/api/webhooks/shutafim', { data: { custom1: before.id, status: 'paid' } });
      assert.equal(response.status(), 503);
      assert.equal((await state(context)).participants.find(row => row.id === before.id).status, 'pending');
    });
    await context.close();
  }
  assert.deepEqual(errors, []); assert.ok(paymentRequests.length >= 6);
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ environment: base, identity: 'mock Clerk', database: 'disposable PGlite', provider: 'intercepted iframe response; no real Shutafim requests or payments', checks, errors, paymentRequests }, null, 2) + '\n');
  console.log(checks.length + '/' + checks.length + ' targeted browser checks passed');
})().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); });
