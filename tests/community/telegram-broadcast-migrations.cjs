/* Only isolated SQL; checks additive upgrade on both verified migration families. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHarness}=require('./public-event-harness.cjs'),{migrate}=require('drizzle-orm/pglite/migrator'),{readMigrationFiles}=require('drizzle-orm/migrator');
const out=process.env.COMMUNITY_TEST_OUTPUT||'/tmp/menora-broadcast-evidence/migrations',checks=[];
(async()=>{fs.mkdirSync(out,{recursive:true});const root=path.resolve(__dirname,'../..'),entries=JSON.parse(fs.readFileSync(root+'/drizzle/meta/_journal.json')).entries,prefix=out+'/prefix';fs.mkdirSync(prefix+'/meta',{recursive:true});fs.writeFileSync(prefix+'/meta/_journal.json',JSON.stringify({version:'7',dialect:'postgresql',entries:entries.slice(0,entries.findIndex(e=>e.tag==='20261108180054_telegram_broadcast_images'))}));for(const e of entries.slice(0,entries.findIndex(e=>e.tag==='20261108180054_telegram_broadcast_images')))fs.copyFileSync(root+'/drizzle/'+e.tag+'.sql',prefix+'/'+e.tag+'.sql');const artifact=require('../../scripts/build-telegram-media-sql.cjs').build();
 for(const family of['canonical','adopted-legacy']){const h=await createHarness();try{await migrate(h.db,{migrationsFolder:prefix});if(family==='adopted-legacy'){const rows=[...require('../../scripts/adoption-baseline.json').legacy,...readMigrationFiles({migrationsFolder:prefix}).slice(13).map(m=>({hash:m.hash,created_at:m.folderMillis}))];await h.pg.exec('delete from drizzle.__drizzle_migrations');for(const r of rows)await h.pg.query('insert into drizzle.__drizzle_migrations(hash,created_at)values($1,$2)',[r.hash,r.created_at]);}
 await h.pg.exec("insert into users(id,first_name)values('synthetic','Synthetic');insert into telegram_broadcasts(request_key,created_by,message,audience,recipient_count)values('00000000-0000-4000-8000-000000000001','synthetic','Old text','{}',0)");
 const fp=async()=>(await h.pg.query("select (select jsonb_agg(to_jsonb(t)) from users t) users,(select jsonb_agg(to_jsonb(t)-'image_url'-'video_id') from telegram_broadcasts t) broadcasts,(select jsonb_agg(to_jsonb(t) order by id) from drizzle.__drizzle_migrations t) ledger")).rows[0],before=await fp();
 await h.pg.exec(artifact.manual);await h.pg.exec(artifact.manual);const after=await fp();assert.deepEqual(after.users,before.users);assert.deepEqual(after.broadcasts,before.broadcasts);assert.deepEqual(after.ledger.slice(0,-1),before.ledger);assert.equal(after.ledger.length,before.ledger.length+1);assert.equal((await h.pg.query("select image_url from telegram_broadcasts where created_by='synthetic'")).rows[0].image_url,null);const video=require('../../scripts/build-video-sql.cjs').build();
 await h.pg.exec(`insert into videos(title,link,status,is_published) values
   ('Ambiguous','https://youtu.be/0123456789a','draft',true),
   ('Draft','https://youtu.be/0123456789b','draft',false),
   ('Hidden','https://youtu.be/0123456789c','published',false),
   ('Published','https://youtu.be/0123456789d','published',true);
   insert into telegram_contacts(user_id,telegram_user_id,marketing_status) values ('synthetic','567888','subscribed');`);
 await h.pg.exec(video.precheck);
 await h.pg.exec('create policy fixture_review on videos for select using (false)');
 await assert.rejects(h.pg.exec(video.manual), /Review existing RLS policies/);
 await h.pg.exec('rollback');
 assert.deepEqual(await fp(),after);
 await h.pg.exec('drop policy fixture_review on videos');
 await h.pg.exec(video.manual);await h.pg.exec(video.manual);
 assert.deepEqual((await h.pg.query("select title, status, is_published, first_published_at is not null as marked from videos order by title")).rows,[
   {title:"Ambiguous",status:"draft",is_published:true,marked:true},
   {title:"Draft",status:"draft",is_published:false,marked:false},
   {title:"Hidden",status:"published",is_published:false,marked:true},
   {title:"Published",status:"published",is_published:true,marked:true}
 ]);
 assert.deepEqual((await h.pg.query("select video_notifications from telegram_contacts")).rows,[{video_notifications:false}]);
 assert.equal((await h.pg.query("select count(*)::int n from telegram_broadcast_deliveries")).rows[0].n,0);
 checks.push({name:family+' policy guard, historical publication markers, opt-in default and empty outbox',status:'PASS'});
 const applied=await fp();assert.equal(applied.ledger.length,after.ledger.length+1);assert.deepEqual(applied.ledger.slice(0,-1),after.ledger);assert.deepEqual(applied.users,after.users);assert.deepEqual(applied.broadcasts,after.broadcasts);
 await migrate(h.db,{migrationsFolder:root+'/drizzle'});
 const lecturers=await fp();assert.equal(lecturers.ledger.length,applied.ledger.length+1);
 assert.deepEqual({...lecturers,ledger:lecturers.ledger.slice(0,-1)},applied);
 await migrate(h.db,{migrationsFolder:root+'/drizzle'});assert.deepEqual(await fp(),lecturers);checks.push({name:family+' additive upgrade, old data/grants preserved, repeat/native runner no-op',status:'PASS'});
 await h.pg.exec("update drizzle.__drizzle_migrations set hash=repeat('e',64) where id=(select min(id) from drizzle.__drizzle_migrations)");const drift=await fp();await assert.rejects(h.pg.exec(video.manual),/Unknown migration history/);await h.pg.exec('rollback');await assert.rejects(h.pg.exec(artifact.manual),/Unknown migration history/);await h.pg.exec('rollback');assert.deepEqual(await fp(),drift);checks.push({name:family+' unknown ledger rejected without changes',status:'PASS'});
 }finally{await h.close();}}
 fs.writeFileSync(out+'/results.json',JSON.stringify({environment:'isolated PGlite, no remote connections',checks},null,2));for(const c of checks)console.log('PASS '+c.name);console.log('TOTAL '+checks.length+' PASS');})().catch(e=>{console.error(e);process.exitCode=1;});
