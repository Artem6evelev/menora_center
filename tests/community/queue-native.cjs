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
const host = "www.menorah-rishon.com";
process.env.NEXT_PUBLIC_APP_URL = "https://" + host;
const original = Module._load;
Module._load = function(id,...args) {
  if (id === "server-only") return {};
  if (id === "@/lib/db") return {db};
  return original.call(this,id,...args);
};
const calls = [], faults = [];
const secret = randomUUID();
process.env.CRON_SECRET = secret;
delete process.env.TELEGRAM_VIDEO_WORKER_MODE;
global.fetch = async (url, options) => {
  assert.ok(String(url).startsWith("https://api.telegram.org/botstub/"));
  calls.push(JSON.parse(options.body));
  const fault = faults.shift();
  if (fault === "timeout") throw new Error("network");
  if (fault === "opaque") return Response.json({ok:false}, {status:502});
  if (fault === "conflict") return Response.json({ok:false,error_code:400}, {status:503});
  return Response.json(fault ? {ok:false, error_code:fault, parameters: {retry_after:40}} : {ok:true,result:{message_id:1}});
};
const test = async (name, check) => {
  await check();
  console.log("PASS", name);
};
(async () => {
  const [local] = await control.unsafe("select current_user as role, inet_server_addr() as addr");
  assert.equal(local.role, "menora_test");
  assert.equal(local.addr, null);
  await control.unsafe("CREATE DATABASE " + dbName);
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  const { drainBroadcasts, broadcastProgress } = require("../../lib/telegram/broadcast.ts");
  const { enqueueVideo } = require("../../lib/telegram/video-notifications.ts");
  const { handleTelegramUpdate } = require("../../lib/telegram/bot.ts");
  const { miniAppSubscription } = require("../../lib/telegram/subscription.ts");
  const actor = "staff";
  await sql`insert into users (id,role) values (${actor},'superadmin')`;
  const [a] = await sql`insert into author_profiles(display_name, slug, is_active) values ('<Автор & Ко>', 'lecturer', true) returning id`;
  const publish = async (sequence) => {
    const key = "LessonTest" + sequence;
    const [v] = await sql`insert into videos(author_profile_id,title,link,youtube_id,status,is_published,first_published_at)
      values (${a.id}, 'Свет <b> & покой', ${"https://youtu.be/"+key}, ${key},'published',true,now()) returning id`;
    const cid = await db.transaction(tx => enqueueVideo(tx,actor,v.id,"Тест"));
    return { id:v.id, cid };
  };
  const command = async (text,id) => handleTelegramUpdate({update_id:id,message:{text,chat:{type:"private",id:700001},from:{first_name:"Test",id:700001}}});
  const consent = async () => (await sql`select video_notifications as enabled from telegram_contacts where telegram_user_id='700001'`)[0].enabled;
  await test("Private bot commands, separate off by default, duplicate webhook, unsubscribe and resubscribe",async()=>{
    await command("/start",41); assert.equal(await consent(),false);
    await command("/videos_on",42); assert.equal(await consent(),false);
    await command("/subscribe",43);
    await command("/videos_on",44); assert.equal(await consent(),true);
    assert.ok(calls.at(-1).reply_markup.inline_keyboard.flat().some(b=>b.callback_data==="videos_off"));
    await command("/videos_off",45); assert.equal(await consent(),false);
    await command("/videos_on",45); assert.equal(await consent(),false);
    await command("/videos_on",46); await command("/unsubscribe",47);
    await command("/subscribe",48); assert.equal(await consent(),false);
    calls.length=0;
  });
  await sql`insert into users(id, affiliation) select n::text,'none' from generate_series(1001,1014) n`;
  await sql`insert into user_identities(user_id,provider,provider_user_id,verified_at)
    select id,'telegram',id,now() from users where id ~ '^10[0-9]{2}$'`;
  await sql`insert into telegram_contacts(user_id,telegram_user_id,telegram_chat_id,language_code,marketing_status,video_notifications,marketing_opt_in_at)
    select id,id,id,'ru','subscribed',id!='1014',now() from users where id ~ '^10[0-9]{2}$'`;
  const first = await publish(1);
  const due = async()=>sql`update telegram_broadcast_deliveries set next_attempt_at=now()-interval '1 second',claimed_at=null where status='queued'`;
  const worker = require("../../app/api/internal/telegram/broadcast-worker/route.ts");
  const retired = require("../../app/api/telegram/remind/route.ts");
  const invoke = (host="www.menorah-rishon.com", suffix="", bearer=secret) => worker.GET(new Request(
    "https://"+host+"/api/internal/telegram/broadcast-worker"+suffix, {
      headers: {host, authorization:"Bearer "+bearer},
    }));
  const run = async (direct=false) => {
    await new Promise(resolve=>setTimeout(resolve,90));
    if (direct) return drainBroadcasts({kind:"videos"});
    const response = await invoke();
    assert.equal(response.status,200);
    return response.json();
  };
  await test("Automatic processing is opt-in, canonical GET only, no HEAD or retired alias", async()=>{
    assert.equal((await invoke()).status,403);
    await assert.rejects(()=>drainBroadcasts({kind:"videos"}));
    await assert.rejects(()=>drainBroadcasts({kind:"manual"}));
    process.env.TELEGRAM_VIDEO_WORKER_MODE = "cron";
    process.env.VERCEL = "1";
    process.env.VERCEL_PROJECT_ID = "prj_test";
    process.env.MENORAH_PRIMARY_PROJECT_ID = "prj_test";
    process.env.TELEGRAM_VIDEO_START_AT = new Date(0).toISOString();
    process.env.VERCEL_PROJECT_PRODUCTION_URL = host;
    process.env.VERCEL_ENV = "preview";
    assert.equal((await invoke()).status,403);
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "another-project.vercel.app";
    assert.equal((await invoke()).status,403);
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    assert.equal((await invoke()).status,403);
    process.env.VERCEL_PROJECT_PRODUCTION_URL = host;
    process.env.VERCEL_PROJECT_ID="prj_other";
    assert.equal((await invoke()).status,403);
    process.env.VERCEL_PROJECT_ID="prj_test";
    delete process.env.TELEGRAM_VIDEO_START_AT;
    assert.equal((await invoke()).status,403);
    process.env.TELEGRAM_VIDEO_START_AT="bad";
    assert.equal((await invoke()).status,403);
    process.env.TELEGRAM_VIDEO_START_AT=new Date(Date.now()+86400000).toISOString();
    assert.equal((await run()).processed,0);
    assert.equal(calls.length,0);
    process.env.TELEGRAM_VIDEO_START_AT=new Date(0).toISOString();
    assert.equal((await invoke(host,"",randomUUID())).status,401);
    assert.equal((await invoke("old.example.invalid")).status,400);
    for(const query of ["?scope=videos","?scope=all","?scope=videos&scope=videos"])
      assert.equal((await invoke(host,query)).status,400);
    assert.equal((await worker.HEAD()).status,405);
    assert.equal((await retired.GET()).status,410);
    assert.equal((await drainBroadcasts({kind:"manual",id:first.cid})).processed,0);
    assert.equal((await broadcastProgress(first.cid)).isVideo,true);
    assert.equal(calls.length,0);
  });
  await test("Opt-in on enqueue and again at delivery through canonical GET",async()=>{
    assert.equal((await broadcastProgress(first.cid)).count,13);
    await db.transaction(tx=>miniAppSubscription(tx,{id:"1001"},{subscribed:true,videoNotifications:false}));
    faults.push(429);
    await run();
    const state = await broadcastProgress(first.cid);
    assert.ok(state.nextAttemptAt>Date.now()+35000);
    assert.equal((await run(true)).processed,0);
    assert.equal(calls.length,1);
  });
  await test("429 deferred, definitive 5xx retried, 403 blocked, ambiguous result terminal, parallel workers",async()=>{
    await due();
    faults.push("timeout",403,503);
    await Promise.all([run(true),run(false)]);
    const state=await broadcastProgress(first.cid);
    assert.equal(state.unknown,1);assert.equal(state.failed,1);
    assert.equal((await sql`select count(*)::int n from telegram_contacts where blocked_at is not null and not video_notifications`)[0].n,1);
    assert.equal((await sql`select count(*)::int n from telegram_broadcast_deliveries where status='queued' and error_class='temporary' and next_attempt_at>now()`)[0].n,1);
    await due();
    for(let i=0;i<6 && (await broadcastProgress(first.cid)).queued;i++)await run(i%2===0);
    const done=await broadcastProgress(first.cid);
    assert.deepEqual([done.delivered,done.failed,done.skipped,done.unknown,done.queued,done.sending,done.status],[10,1,1,1,0,0,"completed"]);
    assert.equal((await run()).processed,0);
    assert.equal(calls.slice(1).filter(c=>c.chat_id===calls[1].chat_id).length,1);
    assert.equal(calls.filter(c=>c.chat_id==='1001'||c.chat_id==='1014').length,0);
    const accepted=calls.slice(4);
    assert.equal(new Set(accepted.map(c=>c.chat_id)).size,10);
    assert.equal(calls[0].parse_mode,undefined);
    assert.ok(calls[0].caption.includes("<Автор & Ко>"));
    const urls=calls[0].reply_markup.inline_keyboard.flat().map(b=>b.url);
    assert.deepEqual(urls,["https://"+host+"/lessons/"+first.id,"https://"+host+"/authors/lecturer?tab=videos"]);
  });
  await test("Hidden author or unpublished lesson is skipped by the cron and its delivery loop",async()=>{
    for(const hide of [true,false]) {
      const v=await publish(hide?2:3);
      if(hide) await sql`update author_profiles set is_active=false where id=${a.id}`;
      else await sql`update videos set is_published=false where id=${v.id}`;
      const before=calls.length;
      for(let i=0;i<4;i++)await run(hide);
      assert.equal(before,calls.length);
      const done=await broadcastProgress(v.cid);
      assert.ok(done.skipped>5 && done.skipped===done.count);
      await sql`update author_profiles set is_active=true where id=${a.id}`;
    }
  });
  await test("Finite retry limit, terminal interrupted delivery, explicit photo rejection fallback",async()=>{
    await sql`update telegram_contacts set video_notifications=false where user_id not in ('1007','1008','1009','1010')`;
    const v=await publish(4);
    await sql`update telegram_broadcast_deliveries set status='sending',claimed_at=now()-interval '3 minutes',attempts=1 where id=(select min(id::text)::uuid from telegram_broadcast_deliveries where broadcast_id=${v.cid})`;
    await sql`update telegram_broadcast_deliveries set attempts=4 where broadcast_id=${v.cid} and status='queued'`;
    faults.push(503,400);
    await run(true);
    const done=await broadcastProgress(v.cid);
    assert.equal(done.failed,1);assert.equal(done.unknown,1);assert.equal(done.queued,0);
    assert.ok(calls.some(c=>c.text?.includes("Свет <b>")));
  });
  await test("Manual continuation is scoped to one existing ordinary campaign, cron never sends it",async()=>{
    const manual = async audience => {
      const [item]=await sql`insert into telegram_broadcasts(request_key,created_by,audience,message,recipient_count)
        values (${randomUUID()},${actor},${JSON.stringify(audience)}::jsonb,'ordinary',1) returning id`;
      await sql`insert into telegram_broadcast_deliveries(broadcast_id,contact_id)
        select ${item.id},id from telegram_contacts where user_id='1014'`;
      return item.id;
    };
    const one=await manual({allFiltered:true}), two=await manual({allFiltered:false});
    const malformed=await manual({kind:"video_opt_in"});
    await due();
    const count=calls.length;
    assert.equal((await run()).processed,0);
    assert.equal(calls.length,count);
    delete process.env.TELEGRAM_VIDEO_WORKER_MODE;
    assert.equal((await drainBroadcasts({kind:"manual",id:one})).delivered,1);
    assert.equal((await broadcastProgress(one)).isVideo,false);
    assert.equal((await broadcastProgress(two)).queued,1);
    assert.equal((await drainBroadcasts({kind:"manual",id:malformed})).processed,0);
    assert.equal(calls.length,count+1);
    await new Promise(resolve=>setTimeout(resolve,90));
    assert.equal((await drainBroadcasts({kind:"manual",id:two})).delivered,1);
    process.env.TELEGRAM_VIDEO_WORKER_MODE="cron";
    assert.equal((await run()).processed,0);
    assert.equal(calls.length,count+2);
  });
  await test("Ambiguous gateway responses do not allow a retry or plain-text fallback", async()=>{
    const v=await publish(5);
    faults.push("opaque","conflict");
    const before=calls.length;
    await run();
    await due();
    await run();
    const done=await broadcastProgress(v.cid);
    assert.equal(done.unknown,2);
    assert.equal(done.queued,0);
    assert.equal(calls.length,before+done.count);
  });
  await test("Manually queued exhausted and uncertain outcomes remain terminal",async()=>{
    const v=await publish(6), before=calls.length;
    await sql`update telegram_broadcast_deliveries set attempts=5 where broadcast_id=${v.cid}`;
    await sql`update telegram_broadcast_deliveries set error_class='interrupted' where id=(select id from telegram_broadcast_deliveries where broadcast_id=${v.cid} limit 1)`;
    await run();
    const done=await broadcastProgress(v.cid);
    assert.equal(done.unknown,1);
    assert.equal(done.failed,done.count-1);
    assert.equal(calls.length,before);
  });
})().catch(error=>{console.error(error.message.slice(0,160),error.stack?.split("\n").filter(s=>s.includes("queue-native.cjs")).join(" "));process.exitCode=1;})
.finally(async()=>{await sql.end();await control.end()});