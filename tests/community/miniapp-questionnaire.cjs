/* Real UI only. Never infer questionnaire answers from a launch or an event's intake. */
const assert = require('node:assert/strict');

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const base = process.env.MINIAPP_BROWSER_BASE || 'http://127.0.0.1:3342';
const target = new URL(base);
assert.ok(target.origin === base && target.protocol === 'http:' &&
  ['127.0.0.1', 'localhost'].includes(target.hostname), 'Local Mini App test fixture only');
const out = process.env.COMMUNITY_TEST_OUTPUT || fs.mkdtempSync(path.join(os.tmpdir(), 'menora-miniapp-'));

async function home(page) {
  await page.locator('[data-screen=home]').waitFor();
  const current = page.locator('.miniapp-nav button[aria-current=page]');
  assert.equal(await current.innerText(), 'Главная');
  assert.equal(await page.locator('.miniapp-nav button').count(), 5);
  for (const key of ['event', 'campaign', 'section', 'view'])
    assert.equal(new URL(page.url()).searchParams.has(key), false);
}

async function chooseStage(page, stage = 'advanced') {
  const filter = page.locator('[data-miniapp-form=filter]');
  await filter.locator('[name=giyurStage]').first().waitFor();
  assert.equal(await filter.locator('[name=giyurStage][required]').count(), 2);
  assert.equal(await filter.locator('[name=giyurStage]:checked').count(), 0);
  assert.equal(await filter.evaluate(form => form.checkValidity()), false);
  await filter.locator('[name=giyurStage][value=' + stage + ']').check();
}

async function clarifyStage(page, stage = 'advanced') {
  await chooseStage(page, stage);
  assert.equal(await page.locator('.miniapp-nav, [data-miniapp-kids], #miniapp-participants').count(), 0);
  const denied = await page.request.get(new URL('/api/telegram/miniapp/kids', page.url()).href);
  assert.equal(denied.status(), 403);
  await page.locator('[data-miniapp-form=filter] button[type=submit]').click();
  await home(page);
}

async function eventQuestionnaire(page, onQuestion) {
  const entry = page.locator('[data-event-entry]');
  await entry.locator('[data-event-access=idle]').getByRole('button', {name:'Хочу прийти', exact:true}).click();
  const question = entry.locator('[data-event-access=question] fieldset');
  await question.waitFor();
  assert.equal(await question.locator('input:checked').count(), 0);
  assert.equal(await question.getByRole('button').isDisabled(), true);
  if (onQuestion) await onQuestion();
  await question.locator('[value=giyur]').check();
  await question.getByRole('button').click();
  const form = page.locator('[data-miniapp-form=filter]');
  await form.waitFor();
  assert.equal(await form.locator('[name=affiliation]:checked').count(), 0);
  await form.locator('[name=affiliation][value=giyur]').check();
  await form.locator('[name=gender][value=male]').check();
  await chooseStage(page);
  await form.locator('button[type=submit]').click();
}

async function stopped(page) {
  const panel = page.locator('[data-screen=resources] [data-registration-stopped]');
  await panel.waitFor();
  assert.equal(await page.locator('.miniapp-nav,[data-miniapp-form],[data-event-detail],[data-miniapp-kids]').count(), 0);
  assert.equal(await panel.getByRole('link',{name:'На главную'}).getAttribute('href'), '/');
  assert.equal(await panel.getByRole('link',{name:'Открытые мероприятия'}).getAttribute('href'), '/events?open=1');
  assert.match(await panel.getByRole('link',{name:'Связаться с администратором'}).getAttribute('href'), /^https:\/\/wa\.me\//);
  await panel.getByRole('button',{name:'Изменить ответ', exact:true}).waitFor();
}

module.exports = { base, out, home, chooseStage, clarifyStage, eventQuestionnaire, stopped };
