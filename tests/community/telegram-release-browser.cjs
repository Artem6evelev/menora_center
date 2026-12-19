/* Real local UI/API/SQL. Synthetic Telegram SDK and identity; zero external navigation/sends/payments. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const{chromium}=require('playwright');const{installSdk,openEventRegistration}=require('./miniapp-ui-sdk.cjs');
const { base, out, clarifyStage } = require('./miniapp-questionnaire.cjs');
const checks=[],shots=[],errors=[];let browser,id=780500;
async function test(name,fn){await fn();checks.push({name,status:'PASS'});console.log('PASS '+name);}
async function shot(page,name){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});shots.push(name+'.png');}
async function fit(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');}
async function setup(width,kind='home',language='ru',query=''){const context=await browser.newContext({viewport:{width,height:900},locale:language==='he'?'he-IL':language==='en'?'en-US':'ru-RU'}),subject=id++;await installSdk(context,{id:subject,language});await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());assert.equal((await context.request.post(base+'/api/test-miniapp-state',{data:{id:subject,kind,language}})).status(),200);const page=await context.newPage();page.setDefaultTimeout(45000);page.on('pageerror',error=>errors.push(error.message));if(kind==='giyur-unknown'){
 await page.goto(base+'/miniapp');await clarifyStage(page);
}
await page.goto(base+'/miniapp'+query);await page.locator('[data-screen=home],[data-screen=events]').waitFor();if(query.includes('event='))await openEventRegistration(page);return{context,page,subject};}
(async()=>{fs.mkdirSync(out,{recursive:true});browser=await chromium.launch({headless:true});assert.equal((await(await fetch(base+'/api/test-miniapp-state')).json()).testDatabase,'isolated-pglite');await fetch(base+'/api/test-state',{method:'POST'});assert.equal((await(await fetch(base+'/api/test-release-state',{method:'POST'})).json()).testDatabase,'isolated-pglite');
 for(const [name,width] of [['320',320],['390',390],['desktop',1000]]){
 const{context,page}=await setup(width);
 await test(name+' home and five navigation tabs fit and remain touch accessible',async()=>{await page.locator('.miniapp-nav').waitFor();assert.equal(await page.locator('.miniapp-nav button').count(),5);await fit(page);await shot(page,name+'-release-home');});
 await test(name+' event list follows existing site community access and displays real event data',async()=>{await page.locator('.miniapp-nav button').nth(1).click();await page.getByRole('heading',{name:'Мероприятия',exact:true}).waitFor();await page.getByRole('heading',{name:'SYNTHETIC_PAID_EVENT',exact:true}).waitFor();assert.equal(await page.getByText('PRIVATE_MEN_EVENT',{exact:true}).count(),1);await fit(page);await shot(page,name+'-release-events');});
 await test(name+' event details and family participant selection display correctly',async()=>{await page.getByRole('button').filter({has:page.getByRole('heading',{name:'SYNTHETIC_PAID_EVENT',exact:true})}).click();await openEventRegistration(page);await page.getByText('Кто идёт?',{exact:true}).waitFor();assert.equal(await page.getByRole('checkbox').count(),2);await fit(page);await shot(page,name+'-release-detail');await shot(page,name+'-release-participants');});
 await test(name+' displayed total changes only after backend calculation, including child price',async()=>{await page.locator('[data-calculated-total]').waitFor();assert.match(await page.locator('[data-calculated-total]').innerText(),/100[,.]10/);await page.getByRole('checkbox').nth(1).check();await page.getByRole('status').filter({hasText:'Рассчитываем стоимость'}).waitFor();await page.locator('[data-calculated-total]').waitFor();assert.match(await page.locator('[data-calculated-total]').innerText(),/125[,.]35/);await fit(page);await shot(page,name+'-release-total');});
 await test(name+' payment handoff opens official bridge link with server amount and remains pending',async()=>{await page.locator('[data-calculated-total] button').click();await page.locator('[data-payment-handoff]').waitFor();await shot(page,name+'-release-payment');await page.getByRole('button',{name:'Оплатить участие',exact:true}).click(); await page.waitForFunction(()=>window.__miniappFixture.calls.links.length>0);const links=await page.evaluate(()=>window.__miniappFixture.calls.links);assert.equal(links.length,1);const url=new URL(links[0]);assert.equal(url.searchParams.get('price'),'125.35');assert.equal(url.searchParams.get('cur'),'ILS');assert.equal(await page.locator('iframe').count(),0);});
 await test(name+' reload and registrations show pending without paid promotion and support resume',async()=>{await page.reload();
  await page.locator('[data-screen=events]').waitFor();
  await page.locator('[data-event-card]').first().waitFor();
  assert.equal(await page.locator('.miniapp-nav [aria-current=page]').innerText(),'Мероприятия');
  await page.locator('.miniapp-nav button').nth(2).click();await page.getByText('🟡 Ожидает оплаты',{exact:true}).waitFor();await fit(page);await shot(page,name+'-release-registrations');await page.getByRole('button').filter({has:page.getByRole('heading',{name:'SYNTHETIC_PAID_EVENT',exact:true})}).click();await page.locator('[data-payment-handoff]').waitFor();await page.getByRole('button',{name:'Оплатить участие',exact:true}).waitFor();const state=await(await context.request.get(base+'/api/test-release-state')).json();assert.ok(state.attempts.length>0);assert.ok(state.attempts.every(a=>a.status==='pending'&&!a.confirmed_at));});
 await context.close();
 }
 for(const [kind,children] of [['male',false],['giyur-unknown',false],['giyur-advanced',false],['giyur-completed',true],['giyur-male',false]])await test(kind+' participant UI matches server child rights',async()=>{const{context,page}=await setup(390,kind,'ru','?event=fixture-paid');await page.getByText('Кто идёт?',{exact:true}).waitFor();assert.equal(await page.getByRole('checkbox').count(),children?2:1);if(kind==='giyur-unknown'){await page.getByRole('button',{name:'Уточнить стадию гиюра для записи детей',exact:true}).click();await page.getByRole('radio').nth(1).check();await page.getByRole('button',{name:'Сохранить',exact:true}).click();await page.getByRole('checkbox').nth(1).waitFor();}await fit(page);await context.close();});
 for(const [language,width] of [['he',320],['he',390],['he',1000],['en',320],['en',390],['en',1000]])await test(language+' '+width+' Telegram metadata keeps Russian events/detail/total fitting LTR',async()=>{const{context,page}=await setup(width,'home',language,'?event=fixture-paid');await page.locator('fieldset').first().waitFor();assert.equal(await page.locator('.miniapp').getAttribute('dir'),'ltr');await fit(page);await shot(page,language+'-'+width+'-release-detail');await page.locator('[data-calculated-total]').waitFor();await fit(page);await shot(page,language+'-'+width+'-release-total');await context.close();});
 await test('events network failure has retry and does not lose selected children on registration retry',async()=>{const{context,page}=await setup(390,'home','ru','?event=fixture-paid');await page.getByRole('checkbox').nth(1).waitFor();await page.getByRole('checkbox').nth(1).check();await page.locator('[data-calculated-total]').waitFor();let fail=true,pendingRoute;await context.route('**/api/telegram/miniapp/events',route=>{if(route.request().method()==='POST'&&fail){fail=false;pendingRoute=route;return;}return route.continue();});await page.locator('[data-calculated-total] button').click();for(let i=0;!pendingRoute&&i<100;i++)await new Promise(r=>setTimeout(r,20));assert.ok(pendingRoute);await page.evaluate(()=>window.__miniappFixture.back());assert.equal(await page.locator('[data-calculated-total]').count(),1);await pendingRoute.fulfill({status:503,contentType:'application/json',body:'{"ok":false,"error":"temporarily_unavailable"}'});await page.locator('[data-miniapp-events] [role=alert]').waitFor();assert.equal(await page.getByRole('checkbox').nth(1).isChecked(),true);await page.locator('[data-calculated-total] button').click();await page.locator('[data-payment-handoff]').waitFor();await context.close();});
 await test('free event confirms directly without payment UI',async()=>{const{context,page}=await setup(390,'home','ru','?event=fixture-event');await page.locator('[data-calculated-total]').waitFor();await page.locator('[data-calculated-total] button').click();await page.getByRole('heading',{name:'✅ Вы зарегистрированы',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Оплатить участие',exact:true}).count(),0);await context.close();});
 await test('CRM select all filtered includes records past page one and preview/enqueue send nothing',async()=>{const context=await browser.newContext({viewport:{width:1280,height:1000}});await context.addCookies([{name:'_community_fixture',value:'fixture-admin',url:base}]);await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());const page=await context.newPage();page.setDefaultTimeout(60000);await page.goto(base+'/dashboard/telegram');await page.locator('[data-telegram-audience]').waitFor();await page.getByRole('textbox',{name:'Имя / username',exact:true}).fill('synthetic_');
 const select=page.getByRole('button',{name:'Выбрать все доступные чаты (25)',exact:true});
 await select.click();
 await page.getByRole('status').filter({hasText:'Получателей: 25'}).waitFor();
 assert.equal(await page.locator('[data-telegram-audience] tbody tr').count(),20);
 await shot(page,'crm-release-audience');
 await page.getByRole('textbox',{name:'Сообщение',exact:true}).fill('Синтетический анонс — только локальный preview.');
 await page.getByRole('button',{name:'Предпросмотр',exact:true}).click();
 await page.locator('[data-broadcast-validated]').filter({hasText:'25 получателей'}).waitFor();
 await shot(page,'crm-release-composer');
 const state=async()=> (await context.request.get(base+'/api/test-release-state')).json();
 const before=await state();
 assert.equal(before.testDatabase,'isolated-pglite');
 assert.equal(before.broadcasts.length,0);
 // Today's single CTA enqueues then requests delivery in a second server action.
 // Hold the latter at the browser boundary (the fixture also disables the Bot API).
 const dispatched=page.waitForRequest(r=>r.method()==='POST' && /^\["[a-f0-9-]{36}"\]$/.test(r.postData()||''));
 await page.route('**/dashboard/telegram',route=>{
   const body=route.request().postData()||'';
   return /^\["[a-f0-9-]{36}"\]$/.test(body)?route.abort():route.continue();
 });
 page.once('dialog',async dialog=>{
   if(dialog.type()==='confirm'&&dialog.message().includes('25 получателям'))await dialog.accept();
   else await dialog.dismiss();
 });
 await page.locator('[data-broadcast-send]').click();
 const [id]=(await dispatched).postDataJSON();
 const queued=await state();
 assert.equal(queued.broadcasts.length,1);
 assert.equal(queued.broadcasts[0].id,id);
 assert.equal(queued.broadcasts[0].recipient_count,25);
 assert.equal(queued.deliveries.length,25);
 assert.ok(queued.deliveries.every(d=>d.broadcast_id===id&&d.status==='queued'));
 await context.close();});
 assert.deepEqual(errors,[]);console.log('TOTAL '+checks.length+' PASS');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await browser?.close();fs.writeFileSync(path.join(out,'telegram-release-browser-results.json'),JSON.stringify({environment:'Chromium, isolated PGlite + actual UI/API; synthetic Telegram SDK; blocked external requests',checks,screenshots:shots,errors,realTelegramWebView:'NOT VERIFIED',exitCode:process.exitCode||0},null,2)+'\n');});
