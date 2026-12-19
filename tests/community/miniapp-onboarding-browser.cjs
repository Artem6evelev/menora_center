/* Actual UI -> HTTP -> canonical SQL. Synthetic Telegram proof only; no production access. */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { installSdk, signedInitData } = require('./miniapp-ui-sdk.cjs');
const { base, out, chooseStage, home } = require('./miniapp-questionnaire.cjs');
const checks = [], errors = [];
let browser;
async function test(name, run) { await run(); checks.push({ name, status: 'PASS' }); console.log('PASS ' + name); }
async function setup(id, language, mode) {
  const context = await browser.newContext({ viewport: { width: language === 'en' ? 1280 : 390, height: 844 } });
  await installSdk(context, { id, language });
  await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  await context.route('**/api/telegram/miniapp/{profile,filter}', async route => {
    const headers = { ...route.request().headers() }; delete headers['if-match'];
    const response = await route.fetch({ headers });
    const outgoing = { ...response.headers() };
    if (mode === 'missing') delete outgoing.etag;
    else outgoing.etag = mode === 'weak' ? 'W/' + outgoing.etag : '"transport-representation-tag"';
    await route.fulfill({ response, headers: outgoing });
  });
  const page = await context.newPage(); page.setDefaultTimeout(45000);
  page.on('pageerror', error => errors.push(error.message));
  return { context, page };
}
async function fill(page, firstName = 'Synthetic Mini App') {
  for (const [key, value] of Object.entries({ firstName, lastName: 'Onboarding', phone: '+972501234567', dateOfBirth: '1990-01-01' }))
    await page.locator('#profile-' + key).fill(value);
  await page.locator('#profile-city').fill('Ришон');
  await page.getByRole('option').filter({ hasText: 'Ришон ле-Цион' }).first().click();
  await page.locator('#profile-marital').selectOption('single');
  await page.locator('input[type=checkbox][required]').check();
}
async function filter(page) {
  await page.goto(base + '/miniapp'); await page.locator('[data-screen=filter]').waitFor();
  await page.locator('[name=affiliation][value=giyur]').check();
  await page.locator('[name=gender][value=male]').check();
  await chooseStage(page);
  await page.locator('[data-miniapp-form=filter] button[type=submit]').click();
  await page.locator('[data-screen=profile]').waitFor();
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const probe = await (await fetch(base + '/api/test-miniapp-state')).json();
  assert.equal(probe.testDatabase, 'isolated-pglite');
  const reset = await (await fetch(base + '/api/test-state', { method: 'POST' })).json();
  assert.equal(reset.testDatabase, 'isolated-pglite'); assert.equal(reset.reset, true);
  browser = await chromium.launch({ headless: true });
  for (const [index, language, mode] of [[0, 'ru', 'missing'], [1, 'he', 'weak'], [2, 'en', 'replaced']]) {
    await test(`${language}/${mode}: first giyur male saves advance filter -> profile -> home and survive reload`, async () => {
      const { context, page } = await setup(785100 + index, language, mode);
      try {
        const bootstraps = []; page.on('request', r => { if (r.url().endsWith('/start')) bootstraps.push(r.url()); });
        await filter(page); assert.equal(await page.locator('.miniapp').getAttribute('lang'), 'ru');
        assert.equal(await page.locator('.miniapp').getAttribute('dir'), 'ltr');
        assert.equal(await page.locator('[name=giyurStage]').count(), 0);
        await fill(page); await page.locator('[data-screen=profile] button[type=submit]').click();
        await page.locator('[data-screen=home]').waitFor();
        const response = await context.request.get(base + '/api/telegram/miniapp/profile');
        const saved = await response.json(); assert.equal(saved.summary.nextStep, 'home');
        assert.equal(saved.profile.giyurStage, 'advanced'); assert.equal(saved.profile.affiliation, 'giyur'); assert.equal(saved.profile.gender, 'male');
        assert.equal(saved.profile.cityId, '8300'); assert.equal(saved.profile.agreedToPrivacy, true);
        assert.equal(saved.permissions.canEditChildren, false); assert.equal(saved.profile.firstName, 'Synthetic Mini App');
        await page.locator('.miniapp-nav button').last().click();
        await page.locator('#profile-firstName').fill('Versioned update');
        await page.locator('[data-miniapp-form=profile] button[type=submit]').click();
        await home(page);
        assert.equal((await (await context.request.get(base + '/api/telegram/miniapp/profile')).json()).profile.firstName, 'Versioned update');
        assert.equal(bootstraps.length, 1, 'StrictMode must issue one unified startup before reload');
        await page.reload(); await page.locator('[data-screen=home]').waitFor();
        assert.equal(bootstraps.length, 2, 'reload performs one additional startup');
        assert.equal(await page.locator('.miniapp [role=alert]').count(), 0);
      } finally { await context.close(); }
    });
  }
  await test('a real competing request remains a conflict and preserves both the winning profile and unsaved UI input', async () => {
    const { context, page } = await setup(785103, 'ru', 'missing');
    try {
      await filter(page); await fill(page, 'Unsaved local input');
      assert.equal((await context.request.get(base + '/api/telegram/miniapp/profile')).status(), 401);
      const response = await context.request.post(base + '/api/telegram/miniapp/profile', { headers: { origin: base }, data: {
        initData: signedInitData(785103), answers: { affiliation:'giyur', gender:'male', giyurStage:'advanced' }, profile: { firstName: 'Concurrent winner', lastName: 'Onboarding', phone: '+972501234567',
        dateOfBirth: '1990-01-01', city: 'Ришон ле-Цион', cityId: '8300', maritalStatus: 'single', spouseName: null,
        hasChildren: false, agreedToPrivacy: true },
      } }); assert.equal(response.status(), 200);
      await page.locator('[data-screen=profile] button[type=submit]').click();
      await page.getByRole('alert').filter({ hasText: 'Профиль изменился' }).waitFor();
      assert.equal(await page.locator('#profile-firstName').inputValue(), 'Unsaved local input');
      assert.equal((await (await context.request.get(base + '/api/telegram/miniapp/profile')).json()).profile.firstName, 'Concurrent winner');
    } finally { await context.close(); }
  });
  const storageKey = 'menorah:questionnaire:v1';
  const savedDraft = page => page.evaluate(key => sessionStorage.getItem(key), storageKey);
  await test('a verified reload resumes explicit answers and unsaved fields but grants no access before save', async () => {
    const {context, page} = await setup(785104, 'ru', 'weak');
    try {
      await filter(page);
      await fill(page, 'Unsaved test data');
      await page.waitForFunction(key => !!sessionStorage.getItem(key), storageKey);
      const stored = await savedDraft(page);
      assert.ok(stored && !/Unsaved|giyur|advanced|Onboarding|auth_date|hash=/.test(stored));
      assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), null);
      await page.reload();
      await page.locator('#profile-firstName').waitFor();
      assert.equal(await page.locator('#profile-firstName').inputValue(), 'Unsaved test data');
      assert.equal(await page.locator('#profile-lastName').inputValue(), 'Onboarding');
      assert.equal(await page.locator('#profile-marital').inputValue(), 'single');
      assert.equal(await page.locator('input[required][type=checkbox]').isChecked(), true);
      assert.equal((await context.request.get(base + '/api/telegram/miniapp/profile')).status(), 401);
      await page.locator('[data-miniapp-form=profile] button[type=submit]').click();
      await home(page);
      const result = await (await context.request.get(base + '/api/telegram/miniapp/profile')).json();
      assert.equal(result.profile.giyurStage, 'advanced');
      assert.equal(result.profile.cityId, '8300');
      assert.equal(result.profile.firstName, 'Unsaved test data');
      assert.equal(await savedDraft(page), null);
    } finally { await context.close(); }
  });
  for (const [index, mode] of ['switch','tampered','expired','stop'].entries()) {
    await test('draft rejected after ' + mode + ', with no sensitive preselection or visitor session', async () => {
      const {context,page} = await setup(785105 + index, 'ru', 'missing');
      try {
        await filter(page);
        await page.locator('#profile-firstName').waitFor();
        await page.waitForFunction(key => !!sessionStorage.getItem(key),storageKey);
        if (mode === 'switch') {
          await page.evaluate(raw => {
            window.Telegram.WebApp.initData = raw;
            window.__miniappFixture.emit('activated');
          }, signedInitData(785110));
        } else if (mode === 'stop') {
          await page.getByRole('button', {name:'Изменить ответы',exact:true}).click();
          await page.locator('[name=affiliation][value=none]').click();
          await page.locator('[data-registration-stopped]').waitFor();
          assert.equal(await savedDraft(page), null);
          await page.getByRole('button', {name:'Изменить ответ',exact:true}).click();
        } else {
          if (mode === 'tampered') await page.addInitScript(key => sessionStorage.setItem(key,'tampered'),storageKey);
          if (mode === 'expired') await page.addInitScript(() => {const now=Date.now; Date.now=()=>now()+16*60_000;});
          await page.reload();
        }
        await page.locator('[data-screen=filter]').waitFor();
        assert.equal(await savedDraft(page), null);
        assert.equal(await page.locator('[data-miniapp-form=filter] input:checked, .miniapp-nav').count(),0);
        assert.equal((await context.request.get(base+'/api/telegram/miniapp/kids')).status(),401);
      } finally { await context.close(); }
    });
  }
  await test('an existing incomplete profile resumes only edited fields and exits without a draft', async () => {
    const {context,page} = await setup(785111,'ru','missing');
    try {
      assert.equal((await context.request.post(base+'/api/test-miniapp-state',{data:{id:785111,kind:'profile'}})).status(),200);
      await page.goto(base + '/miniapp');
      await page.locator('#profile-firstName').fill('Edited draft');
      await page.locator('#profile-city').fill('Invalid city');
      await page.locator('input[required][type=checkbox]').check();
      await page.reload();
      const form=page.locator('[data-miniapp-form=profile]');
      await form.waitFor();
      assert.equal(await form.locator('#profile-firstName').inputValue(),'Edited draft');
      assert.equal(await form.locator('#profile-city').inputValue(),'Invalid city');
      assert.equal(await form.locator('#profile-lastName').inputValue(),'Community');
      assert.equal((await context.request.get(base+'/api/telegram/miniapp/kids')).status(),403);
      let submissions=0;
      page.on('request',request=>{if(request.method()==='POST'&&request.url().endsWith('/miniapp/profile'))submissions++;});
      await form.locator('button[type=submit]').click();
      await form.getByRole('alert').filter({hasText:'Выберите город из справочника'}).waitFor();
      assert.equal(submissions,0);
      await page.getByRole('button',{name:'Выйти',exact:true}).click();
      await page.locator('[data-screen=logout]').waitFor();
      assert.equal(await savedDraft(page),null);
      assert.equal((await context.request.get(base+'/api/telegram/miniapp/profile')).status(),401);
    } finally { await context.close(); }
  });
  await test('a stale edit cannot overwrite a second request after a fresh registration', async () => {
    const {context,page} = await setup(785112,'ru','replaced');
    try {
      await filter(page); await fill(page);
      const save = page.locator('[data-miniapp-form=profile] button[type=submit]');
      await save.click(); await home(page);
      await page.locator('.miniapp-nav button').last().click();
      await page.locator('#profile-firstName').fill('Stale UI');
      const api = base+'/api/telegram/miniapp/profile';
      const snapshot = await (await context.request.get(api)).json();
      const {affiliation,gender,giyurStage,...fields} = snapshot.profile;
      const winner = await context.request.post(api,{headers:{origin:base},data:{
        ...fields,profileVersion:snapshot.profileVersion,firstName:'Concurrent winner',
      }});
      assert.equal(winner.status(),200);
      const failure = page.waitForResponse(r=>r.url()===api && r.request().method()==='POST');
      await save.click();
      assert.equal((await failure).status(),409);
      await page.getByRole('alert').filter({hasText:'Профиль изменился'}).waitFor();
      assert.equal(await page.locator('#profile-firstName').inputValue(),'Stale UI');
      assert.equal((await (await context.request.get(api)).json()).profile.firstName,'Concurrent winner');
    } finally { await context.close(); }
  });
  await test('unavailable tab storage leaves required profile validation and registration usable', async () => {
    const {context,page} = await setup(785113,'ru','missing');
    try {
      await page.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{
        configurable:true,get(){throw new DOMException('Storage blocked','SecurityError');}
      }));
      await filter(page);
      await page.getByRole('status').filter({hasText:'Черновик недоступен'}).waitFor();
      assert.equal(await page.locator('input[required][type=checkbox]').isChecked(),false);
      await fill(page);
      await page.locator('[data-miniapp-form=profile] button[type=submit]').click();
      await home(page);
    } finally { await context.close(); }
  });
  assert.deepEqual(errors, []); console.log(`${checks.length}/${checks.length} onboarding browser checks passed`);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await browser?.close(); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'miniapp-onboarding-browser-results.json'), JSON.stringify({
    environment: 'Local Chromium + real HTTP/API/SQL, synthetic Telegram HMAC/SDK; cache-header transformations explicit',
    realTelegramWebView: 'NOT VERIFIED', checks, errors, exitCode: process.exitCode || 0,
  }, null, 2) + '\n');
});
