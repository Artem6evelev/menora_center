import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import sharp from "sharp";
import fs from "node:fs";
// Resolve the same extensionless TypeScript imports as the project's bundler.
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(/^\.\/(lesson-cover-policy|normalize-lesson-cover)$/.test(specifier)
      ? specifier + ".ts" : specifier, context);
  },
});
const {prepareLessonCover: prepare} = await import("../../lib/media/prepare-lesson-cover.ts");
hook.deregister();
const file = new File([fs.readFileSync(new URL("../../public/logos/menorah-cover-mark.png",import.meta.url))],
    "../../outside.png",{ type:"image/png" });
const actor={id:"lecturer",role:"author",identityDisabledAt:null};
const scope={ mode:"edit",actor,authorProfile:{id:"profile",userId:actor.id,isActive:true},
  video:{id:"video",authorProfileId:"profile",authorId:null,status:"draft"} };
test("omission preserves the original, including raw URL supplied by client",async()=>{
  const form=new FormData();
  form.set("imageUrl","https://invalid.example/");
  assert.deepEqual(await prepare(form,scope),{kind:"keep"});
});
test("authorized reset, no conflicting fields and no malformed values", async()=>{
  const form=new FormData();
  form.set("removeLessonCover","1");
  assert.deepEqual(await prepare(form,scope),{kind:"remove"});
  form.set("lessonCover",file);
  await assert.rejects(prepare(form,scope));
  form.delete("removeLessonCover");
  form.append("lessonCover",file);
  await assert.rejects(prepare(form,scope));
  form.set("lessonCover","/absolute/string");
  await assert.rejects(prepare(form,scope));
  form.delete("lessonCover");
  form.set("removeLessonCover","true");
  await assert.rejects(prepare(form,scope));
});
test("forged role cannot replace or remove another author's cover",async()=>{
  const form=new FormData();
  form.set("role","superadmin");
  form.set("lessonCover",file);
  const other={...scope, video:{...scope.video,authorProfileId:"other"}};
  await assert.rejects(prepare(form,other),/доступа/);
  form.delete("lessonCover");
  form.set("removeLessonCover","1");
  await assert.rejects(prepare(form,other),/доступа/);
});
test("fresh object key, normalized jpeg, no user-controlled path",async()=>{
  const form=new FormData();
  form.set("lessonCover",file);
  const out=await prepare(form,scope);
  assert.equal(out.kind,"replace");
  assert.match(out.fileName,/^[a-f\d-]{36}\.jpg$/);
  assert.notEqual(out.fileName,(await prepare(form,scope)).fileName);
  assert.equal(out.contentType,"image/jpeg");
  const m=await sharp(out.bytes).metadata();
  assert.deepEqual([m.width,m.height,m.format],[1280,720,"jpeg"]);
});
