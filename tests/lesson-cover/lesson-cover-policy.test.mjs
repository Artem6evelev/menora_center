import assert from "node:assert/strict";
import { test } from "node:test";
import { canManageLessonCover as allowed } from "../../lib/media/lesson-cover-policy.ts";

const author = { id: "user-1", role: "author", identityDisabledAt: null };
const superadmin = { ...author, id: "staff-1", role: "superadmin" };
const profile = { id: "author-1", userId: author.id, isActive: true };
const independent = { ...profile, id: "author-2", userId: null };
const draft = {
  id: "video-1",
  authorProfileId: profile.id,
  authorId: author.id,
  status: "draft",
};
const create = { mode: "create", actor: author, authorProfile: profile };
const edit = { ...create, mode: "edit", video: draft };

test("superadmin can manage independent and unlinked lecturers at any publication stage", () => {
  assert.equal(allowed({ mode: "create", actor: superadmin }), true);
  for (const status of ["draft", "rejected", "pending", "published"]) {
    const video = { ...draft, authorProfileId: independent.id, authorId: null, status };
    assert.equal(allowed({ mode: "edit", actor: superadmin, video, authorProfile: independent }), true);
    assert.equal(allowed({ mode: "edit", actor: superadmin, video }), true);
  }
});

test("missing, disabled, incomplete and non-editor identities fail closed", () => {
  for (const actor of [
    null, undefined, { ...author, role: "admin" }, { ...author, role: "client" },
    { ...author, role: null }, { ...author, id: "" },
    { ...author, identityDisabledAt: new Date() },
    { ...superadmin, identityDisabledAt: "2026-12-18" },
    { ...superadmin, identityDisabledAt: undefined },
  ]) {
    assert.equal(allowed({ ...create, actor }), false);
    assert.equal(allowed({ ...edit, actor }), false);
  }
});

test("invalid mode or missing edit target never becomes an authorized creation", () => {
  for (const actor of [author, superadmin]) {
    for (const video of [null, undefined, {}, { ...draft, id: " " }]) {
      assert.equal(allowed({ ...edit, actor, video }), false);
    }
    assert.equal(allowed({ ...edit, actor, mode: "create" }), false);
    assert.equal(allowed({ ...edit, actor, mode: "other" }), false);
  }
});

test("authors must have their own active linked profile even for new drafts", () => {
  assert.equal(allowed(create), true);
  for (const authorProfile of [
    null, undefined, independent, { ...profile, userId: "user-2" },
    { ...profile, isActive: false }, { ...profile, id: "" },
  ]) {
    assert.equal(allowed({ ...create, authorProfile }), false);
    assert.equal(allowed({ ...edit, authorProfile }), false);
  }
});

test("only drafts and rejected submissions are editable by their author", () => {
  for (const status of ["draft", "rejected", "pending", "published", null, "other"]) {
    const video = { ...draft, status };
    assert.equal(allowed({ ...edit, video }), status === "draft" || status === "rejected");
  }
});

test("canonical profile overrides stale user links in both directions", () => {
  assert.equal(allowed({ ...edit, video: { ...draft, authorId: "user-2" } }), true);
  assert.equal(allowed({ ...edit, video: { ...draft, authorProfileId: independent.id } }), false);
});

test("legacy ownership fallback requires SQL NULL and a matching user id", () => {
  const legacy = { ...draft, authorProfileId: null };
  assert.equal(allowed({ ...edit, video: legacy }), true);
  for (const authorId of [null, "user-2"]) {
    assert.equal(allowed({ ...edit, video: { ...legacy, authorId } }), false);
  }
  for (const authorProfileId of [undefined, ""]) {
    assert.equal(allowed({ ...edit, video: { ...legacy, authorProfileId } }), false);
  }
});
