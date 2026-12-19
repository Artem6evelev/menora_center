/* Real Chromium, Next actions and isolated PGlite. Mock Clerk only. */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('playwright');
const out = process.env.COMMUNITY_TEST_OUTPUT || path.resolve(__dirname, '../../docs/production-readiness-2026-10-20/evidence/browser');
const base = process.env.COMMUNITY_BROWSER_BASE || 'http://127.0.0.1:3327';
assert.match(base, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/);
const checks = [];
let browser;
(async () => {
  browser = await chromium.launch();
  const context = await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  const state = async () => {
    const db = await (await context.request.get(base+'/api/test-state')).json();
    assert.equal(db.testDatabase,'isolated-pglite');
    return db;
  };
  await state();
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const button = name => page.getByRole('button',{name,exact:true});
  const report = name => { checks.push({name,status:'PASS'}); console.log('PASS '+name); };
  async function fill(name) {
    await page.locator('[name=affiliation][value=maternal]').check();
    await page.locator('[name=gender][value=female]').check();
    for (const [key,value] of Object.entries({firstName:name,lastName:'Synthetic',phone:'+972501234567',dateOfBirth:'1990-01-01'}))
      await page.locator('#profile-'+key).fill(value);
    await page.locator('#profile-city').fill('Ришон');
    await page.getByRole('option').filter({hasText:'Ришон ле-Цион'}).first().click();
    await page.locator('#profile-marital').selectOption('single');
    await page.getByRole('checkbox',{name:/Я соглашаюсь/}).check();
  }
  const sign = (name,value) => context.addCookies([{name,value,url:base}]);
  await sign('_community_fixture','fixture-google');
  await page.goto(base+'/register');
  await fill('Original account');
  await button('Сохранить изменения').click();
  await page.waitForURL(base+'/dashboard');
  for(const stop of [false,true]) {
    const before=(await state()).users.find(u=>u.id==='fixture-google');
    await button('Выйти из системы').click();
    await page.waitForURL(base+'/');
    await page.goto(base+'/register');
    const anonymousName=stop?'Other browser':'Reviewed browser';
    await fill(anonymousName);
    await button('Продолжить с Google').click();
    await page.waitForURL(base+'/dashboard');
    const snapshot=await state();
    assert.deepEqual(snapshot.users.filter(u=>u.id==='fixture-google'),[before]);
    const pending=snapshot.drafts.find(d=>d.payload.ready&&d.payload.form.firstName===anonymousName);
    assert.equal(pending.payload.identityId,'fixture-google');
    assert.equal(pending.consumedAt,null);
    await page.getByRole('heading',{name:'Мой Профиль'}).locator('..').getByRole('button').click();
    assert.equal(await page.locator('#profile-firstName').inputValue(),before.firstName);
    if(stop) {
      await button('Изменить ответы').click();
      await page.locator('[name=affiliation][value=none]').click();
      await page.locator('[data-registration-stopped] button:enabled').waitFor();
      await page.goto(base+'/dashboard');
      await page.waitForURL('**/register?**');
      await page.locator('[data-registration-stopped]').waitFor();
    } else {
      await page.locator('#profile-firstName').fill(anonymousName);
      await button('Сохранить изменения').click();
      await page.getByRole('heading',{name:'Мой Профиль'}).waitFor();
    }
    const saved=await state();
    const rows=saved.users.filter(u=>u.id==='fixture-google');
    assert.equal(rows.length,1);
    assert.equal(rows[0].affiliation,stop?'none':'maternal');
    assert.equal(rows[0].firstName,'Reviewed browser');
    assert.equal(rows[0].filterRevision,before.filterRevision+1);
    assert.equal(rows[0].filterCompletedAt===null,stop);
    assert.equal(saved.drafts.find(d=>d.id===pending.id).consumedAt,null);
    report(stop?'Explicit stop preserves stored fields, blocks dashboard and cannot consume anonymous submission':'Existing profile wins over anonymous draft until an explicit edit');
  }
  // Unlike a complete account, an outdated member must review and consume
  // the protected draft before dashboard access. The previous server values win.
  await context.clearCookies();
  await sign('_community_login_as','fixture-v1');
  await page.goto(base+'/register');
  await fill('Review pending');
  await button('Продолжить с Google').click();
  await page.waitForURL(url=>url.pathname==='/register'&&url.searchParams.has('draft')&&url.searchParams.has('returnTo'));
  const id=new URL(page.url()).searchParams.get('draft');
  await page.locator('#profile-firstName:enabled').waitFor();
  assert.equal(await page.locator('#profile-firstName').inputValue(),'Synthetic');
  await page.locator('#profile-firstName').fill('Review accepted');
  await button('Сохранить изменения').click();
  await page.waitForURL(base+'/dashboard');
  const saved=await state(),draft=saved.drafts.find(d=>d.id===id);
  assert.equal(draft.ownerId,'fixture-v1');
  assert.ok(draft.consumedAt);
  assert.deepEqual(draft.payload,{returnTo:'/dashboard/events'});
  assert.equal(saved.users.find(u=>u.id==='fixture-v1').firstName,'Review accepted');
  assert.equal(saved.users.filter(u=>u.id==='fixture-v1').length,1);
  report('Explicit review by an outdated account consumes and scrubs the restored draft');
})().catch(error=>{
  checks.push({name:'review suite',status:'FAIL',reason:error.message});
  console.error(error.stack);process.exitCode=1;
}).finally(async()=>{
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'review-results.json'),JSON.stringify({method:'Local Chromium with mocked Clerk and PGlite, no real OAuth',checks},null,2)+'\n');
  await browser?.close();
});
