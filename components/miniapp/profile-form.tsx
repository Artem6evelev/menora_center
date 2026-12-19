"use client";
import { useEffect, useRef, useState } from "react";
import ProfileFields, { type CommunityFields } from "@/components/community/profile-fields";
import ChildEditor, { type ChildValue } from "@/components/community/child-editor";
import type { MiniAppCopy } from "@/lib/telegram/miniapp-i18n";
import type { MiniAppProfileData } from "@/lib/telegram/miniapp-profile";
import type { DraftFields } from "@/lib/telegram/miniapp-draft";
import { requestMessage } from "./request-message";

export default function MiniAppProfileForm({ data, copy, onSave, onDirty, openRegistration = false, draft, onDraft }: {
  draft?: DraftFields; onDraft?: (fields: DraftFields) => void;
  data: MiniAppProfileData; copy: MiniAppCopy; onSave: (input: unknown) => Promise<void>; onDirty: (value: boolean) => void; openRegistration?: boolean;
}) {
  const initial = { ...data.profile, ...draft };
  const [gender, setGender] = useState(initial.gender ?? "");
  const [fields, setFields] = useState<CommunityFields>({ ...initial, maritalStatus: initial.maritalStatus as CommunityFields['maritalStatus'] });
  const [cityId, setCityId] = useState(initial.cityId);
  const [children, setChildren] = useState<ChildValue[]>(initial.childrenData);
  const [childrenChanged, setChildrenChanged] = useState(!!draft?.childrenData), [childEditing, setChildEditing] = useState(false);
  const [agreed, setAgreed] = useState(initial.agreedToPrivacy), [pending, setPending] = useState(false), [error, setError] = useState("");
  const baseline = useRef(JSON.stringify({ fields, cityId, children, agreed, gender }));
  const dirty = baseline.current !== JSON.stringify({ fields, cityId, children, agreed, gender }) || childEditing;
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  useEffect(() => {
    if (!onDraft) return;
    // Persist edits only. Never copy server identity, version, permissions or
    // existing family records into a fresh draft merely by viewing the form.
    const edited: DraftFields = {};
    for (const name of ["firstName", "lastName", "dateOfBirth", "phone", "city"] as const)
      if (fields[name] !== data.profile[name]) edited[name] = fields[name];
    if (fields.maritalStatus !== data.profile.maritalStatus) edited.maritalStatus = fields.maritalStatus;
    if (fields.maritalStatus === "married" && fields.spouseName !== data.profile.spouseName)
      edited.spouseName = fields.spouseName;
    if (cityId !== data.profile.cityId) edited.cityId = cityId;
    if (fields.hasChildren !== data.profile.hasChildren) edited.hasChildren = fields.hasChildren;
    if (childrenChanged && data.permissions.canEditChildren) edited.childrenData = fields.hasChildren ? children : [];
    if (agreed !== data.profile.agreedToPrivacy) edited.agreedToPrivacy = agreed;
    onDraft(edited);
  }, [onDraft, fields, agreed, cityId, children, childrenChanged, data]);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError("");
    if (childEditing) { setError(copy.errors.childUnsaved); return; }
    if (!cityId && (data.profile.cityId || !data.profile.city || fields.city !== data.profile.city)) { setError(copy.errors.cityRequired); return; }
    setPending(true);
    try {
      await onSave({ firstName: fields.firstName, lastName: fields.lastName, phone: fields.phone,
        dateOfBirth: fields.dateOfBirth, city: fields.city, cityId, maritalStatus: fields.maritalStatus,
        spouseName: fields.maritalStatus === "married" ? fields.spouseName : null, hasChildren: fields.hasChildren,
        agreedToPrivacy: agreed, ...(openRegistration ? { gender } : {}),
        ...(data.permissions.canEditChildren && (fields.hasChildren || (childrenChanged && !children.length)) ? { childrenData: children } : {}) });
    } catch (failure) { setError(requestMessage(failure, copy)); }
    finally { setPending(false); }
  }
  return <form onSubmit={submit} className="space-y-6" data-miniapp-form="profile">
    <fieldset disabled={pending} className="space-y-6 min-w-0">
      {openRegistration && <fieldset><legend>{copy.filter.gender}</legend>{(["male", "female"] as const).map(value => <label className="inline-flex gap-2 p-3" key={value}><input required type="radio" name="open-profile-gender" checked={gender === value} onChange={() => setGender(value)} />{copy.filter[value]}</label>)}</fieldset>}
      <ProfileFields fields={fields} onChange={setFields} cityId={cityId} copy={copy.fields} cityCopy={copy.city}
        onCityChange={(city, id) => { setFields(previous => ({ ...previous, city })); setCityId(id); }} />
      {data.permissions.canEditChildren && fields.hasChildren ? <>
        <ChildEditor items={children} copy={copy.children} disabled={pending} onEditingChange={setChildEditing}
          onSave={async next => { setChildren(next); setChildrenChanged(true); if (!next.length) setFields(previous => ({ ...previous, hasChildren: false })); }} />
        <p className="miniapp-muted text-sm">{copy.childHint}</p>
      </> : null}
      <label className="flex gap-3 items-start min-h-11"><input type="checkbox" required checked={agreed} onChange={event => setAgreed(event.target.checked)} className="mt-1 accent-[#FFB800]" />
        <span>{copy.privacy} <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{copy.privacyLink}<span className="sr-only">{copy.external}</span></a>.</span>
      </label>
      {error && <p role="alert" className="miniapp-error">{error}</p>}
      <div className="miniapp-form-actions"><button type="submit" className="miniapp-primary w-full" disabled={pending}>
        {pending ? copy.saving : data.summary.nextStep === "home" ? copy.saveEdit : copy.save}</button></div>
    </fieldset>
  </form>;
}
