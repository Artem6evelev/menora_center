/* Real Next HTTP SSR/RSC over disposable synthetic fixture. No browser/OAuth/payment claim. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=process.env.COMMUNITY_HTTP_URL||'http://127.0.0.1:3327';const checks=[];
async function get(route,actor,headers={}){const r=await fetch(base+route,{redirect:'manual',headers:{...(actor?{cookie:'_community_fixture='+actor}:{}),...headers},signal:AbortSignal.timeout(60000)});return{status:r.status,location:r.headers.get('location'),html:await r.text()};}
async function check(name,fn){await fn();checks.push({name,status:'PASS'});console.log('PASS '+name);}
(async()=>{
 assert.match(base,/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/);
 assert.equal(JSON.parse((await get('/api/test-state')).html).testDatabase,'isolated-pglite');
 function publicOnly(r){
   assert.equal(r.status,200);
   assert.ok(r.html.includes('PRIVATE_SYNTHETIC_EVENT_TITLE'));
   for(const privateValue of ['DO_NOT_EXPOSE_HIDDEN_TITLE','fixture-mom','Synthetic child','mom@example.invalid','shutaf.im/donate'])assert.ok(!r.html.includes(privateValue),privateValue);
 }
 await check('guest SSR exposes planned event details and CTA only; cancelled events stay private',async()=>{
   const event=await get('/events/fixture-event');
   publicOnly(event);
   assert.ok(event.html.includes('PRIVATE_SYNTHETIC_EVENT_DESCRIPTION'));
   assert.ok(event.html.includes('Хочу прийти'));
   assert.ok(!event.html.includes('Один шаг до записи!'));
   const hidden=await get('/events/fixture-hidden');
   assert.equal(hidden.status,404);
   assert.ok(!hidden.html.includes('DO_NOT_EXPOSE_HIDDEN_TITLE'));
 });
 await check('guest homepage includes public events and one login link without personal or payment data',async()=>{
   const r=await get('/');
   publicOnly(r);
   assert.equal((r.html.match(/href="\/sign-in"/g)||[]).length,1);
   assert.ok(r.html.includes('href="/register"'));
 });
 await check('registration route initially hides full fields and contains three required main answers',async()=>{
   const r=await get('/register?returnTo=%2Fevents%2Ffixture-event');
   assert.equal(r.status,200);
   assert.equal((r.html.match(/name="affiliation"/g)||[]).length,3);
   assert.ok(!r.html.includes('id="profile-firstName"'));
   assert.ok(r.html.includes('Пожалуйста, укажите Вашу связь с еврейством:'));
   assert.ok(r.html.includes('PRIVATE_SYNTHETIC_EVENT_TITLE'));
 });
 await check('known mother receives event; following guest HTML and RSC requests receive no cached identity',async()=>{
   const a=await get('/events/fixture-event','fixture-mom');
   assert.equal(a.status,200);assert.ok(a.html.includes('PRIVATE_SYNTHETIC_EVENT_TITLE'));assert.ok(a.html.includes('fixture-mom'));
   for(const headers of [{},{RSC:'1'}]) publicOnly(await get('/events/fixture-event',null,headers));
 });
 await check('new Google identity and legacy identity require questionnaire with event context but can browse event',async()=>{
   for(const actor of ['fixture-google','fixture-legacy']){
     const r=await get('/auth/complete?returnTo=%2Fevents%2Ffixture-event',actor);
     assert.equal(r.status,307);assert.equal(r.location,'/register?returnTo=%2Fevents%2Ffixture-event');
     const event=await get('/events/fixture-event',actor);
     assert.ok(event.html.includes('PRIVATE_SYNTHETIC_EVENT_TITLE'));
     assert.ok(!event.html.includes('Synthetic child'));
   }
 });
 await check('existing member goes to dashboard; new identity with registration flag must complete questionnaire',async()=>{
   let r=await get('/auth/complete?returnTo=%2Fevents%2Ffixture-event','fixture-mom');
   assert.equal(r.location,'/dashboard');
   r=await get('/auth/complete?returnTo=%2Fevents%2Ffixture-event&registration=1','fixture-google');
   assert.equal(r.location,'/register?returnTo=%2Fevents%2Ffixture-event');
 });
 await check('unclarified giyur can view event, but Kids requires a mandatory stage before access',async()=>{
   const e=await get('/events/fixture-event','fixture-giyur');assert.equal(e.status,200);
   assert.ok(e.html.includes('PRIVATE_SYNTHETIC_EVENT_TITLE'));
   const k=await get('/dashboard/kids','fixture-giyur');assert.equal(k.status,307);assert.equal(k.location,'/register?returnTo=%2Fdashboard%2Fkids');
   const q=await get(k.location,'fixture-giyur');assert.equal(q.status,200);
   assert.equal((q.html.match(/<input(?=[^>]*name="giyurStage")(?=[^>]*required="")[^>]*>/g)||[]).length,2);
   assert.ok(!q.html.includes('Добавить ребёнка'));
 });
 await check('father retains old child without self-service; mother sees her own child only',async()=>{
   const f=await get('/dashboard/kids','fixture-father');assert.equal(f.status,200);
   assert.ok(f.html.includes('Existing child'));assert.ok(!f.html.includes('Добавить ребёнка'));assert.ok(!f.html.includes('Synthetic child'));
   const m=await get('/dashboard/kids','fixture-mom');assert.equal(m.status,200);
   assert.ok(m.html.includes('Synthetic child'));assert.ok(!m.html.includes('Existing child'));
 });
 await check('ordinary user cannot open manual exception; administrator can',async()=>{
   const u=await get('/dashboard/kids/manual','fixture-mom');
   // Next can stream a redirect after the dashboard shell has sent 200.
   if(u.status===200)assert.ok(u.html.includes('NEXT_REDIRECT;replace;/dashboard;307;'));
   else{assert.equal(u.status,307);assert.equal(u.location,'/dashboard');}
   assert.ok(!u.html.includes('manual-child-form'));
   const a=await get('/dashboard/kids/manual','fixture-admin');assert.equal(a.status,200);assert.ok(a.html.includes('manual-child-form')&&a.html.includes('PRIVATE_SYNTHETIC_EVENT_TITLE'));
 });
 await check('third branch signed profile SSR contains stopped notice, resources and no full form',async()=>{
   const n=await get('/register','fixture-none-father');assert.equal(n.status,200);
   assert.ok(n.html.includes('data-registration-stopped'));assert.ok(n.html.includes('/events?open=1'));
   assert.ok(n.html.includes('Связаться с администратором'));assert.ok(!n.html.includes('id="profile-firstName"'));
 });
 await check('unsafe return target cannot escape application; dark logo resolves',async()=>{
   const r=await get('/auth/complete?returnTo=https%3A%2F%2Fexample.invalid','fixture-mom');assert.equal(r.location,'/dashboard');
   const logo=await get('/logos/menora-logo-dark.svg');assert.equal(logo.status,200);assert.ok(logo.html.trim().startsWith('<svg'));
 });
 const out=path.join(process.env.COMMUNITY_TEST_OUTPUT||path.resolve(__dirname,'../../docs/implementation-2026-10-20'),'http-results.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify({method:'Next.js development HTTP SSR/RSC with mocked Clerk identity and synthetic PostgreSQL/WASM; no browser or OAuth',checks},null,2)+'\n');console.log(checks.length+'/'+checks.length+' HTTP scenarios passed.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
