"use client";

import { useState } from "react";

import { usePhotoCrop } from "@/components/PhotoCrop";
import { EVERYONE_TAG, forgetFamilyMember, MAX_CHORE_PEOPLE, MAX_FAMILY_PEOPLE, personTag, syncChorePeople } from "@/lib/familyPeople";
import { PHOTO_ACCEPT } from "@/lib/photoUpload";

import { Colour, ConfirmButton, Range, Section, Select, Text, Toggle } from "./fields";
import { shrink } from "./LibraryAlbum";
import { newId, useAdmin } from "./store";

const COLOURS = ["#e8590c", "#1c7ed6", "#2f9e44", "#ae3ec9", "#f08c00", "#0ca678", "#d6336c", "#4263eb"];
const AVATAR_SIDE = 256;

async function uploadFace(file: Blob): Promise<string | null> {
  const { blob, w, h } = await shrink(file, AVATAR_SIDE);
  const r = await fetch("/api/household/avatar-photo/", {
    method: "POST",
    headers: { "Content-Type": "image/jpeg", "x-photo-width": String(w), "x-photo-height": String(h) },
    body: blob,
  });
  if (!r.ok) return null;
  const body = (await r.json()) as { id?: string };
  return body.id ?? null;
}

export function PersonSelect({ value, onChange }: { value: string | undefined; onChange: (id: string | undefined) => void }) {
  const people = useAdmin((s) => s.config.familyPeople.people);
  if (!people.length) return null;
  return (
    <Select
      label="Person"
      value={value ?? ""}
      options={[{ value: "", label: "No One" }, ...people.map((p) => ({ value: p.id, label: p.name }))]}
      onChange={(v) => onChange(v || undefined)}
    />
  );
}

export function PeoplePanel() {
  const people = useAdmin((s) => s.config.familyPeople.people);
  const familyPersonId = useAdmin((s) => s.config.familyPeople.familyPersonId);
  const edit = useAdmin((s) => s.edit);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const crop = usePhotoCrop();
  const onChart = people.filter((p) => p.doesChores).length;

  return (
    <Section id="settings-people" title="Family Members">
      <p className="text-sm text-soft">
        Add each person once. Calendars, task lists, family events and the chore chart all use this list. On a shared calendar, put their
        tag in the event title, such as Dentist @Sam, or {EVERYONE_TAG} for everyone.
      </p>
      {people.map((p) => (
        <div key={p.id} className="grid gap-2 rounded-xl border border-line p-3">
          <div className="flex items-center gap-3">
            {p.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- a private photo through our own proxy
              <img
                src={`/api/display/avatar-photo/?i=${encodeURIComponent(p.photo)}`}
                alt=""
                className="h-11 w-11 rounded-full object-cover"
              />
            ) : (
              <span className="grid h-11 w-11 place-items-center rounded-full text-sm font-bold text-white" style={{ background: p.color }}>
                {p.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <Text
                label="Name"
                value={p.name}
                maxLength={30}
                onChange={(v) =>
                  edit((c) => {
                    const person = c.familyPeople.people.find((x) => x.id === p.id);
                    if (person) person.name = v;
                  })
                }
              />
            </div>
          </div>
          <p className="text-sm text-soft">Tag {personTag(p, people)}</p>
          <div className="grid grid-cols-2 gap-3">
            <Colour
              label="Colour"
              value={p.color}
              onChange={(v) =>
                edit((c) => {
                  const person = c.familyPeople.people.find((x) => x.id === p.id);
                  if (person) person.color = v;
                })
              }
            />
            <Select
              label="Face"
              value={p.face}
              options={[
                { value: "photo", label: "Photo" },
                { value: "initials", label: "Initials" },
              ]}
              onChange={(v) =>
                edit((c) => {
                  const person = c.familyPeople.people.find((x) => x.id === p.id);
                  if (person) person.face = v;
                })
              }
            />
          </div>
          <label className="btn-ghost w-fit cursor-pointer">
            {p.photo ? "Change Photo" : "Add Photo"}
            <input
              type="file"
              accept={PHOTO_ACCEPT}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setError("");
                void crop.ask(file, { aspect: 1, title: "Crop Photo" }).then(async (cropped) => {
                  if (!cropped) return;
                  const id = await uploadFace(cropped);
                  if (!id) return setError("That photo couldn't be added.");
                  edit((c) => {
                    const person = c.familyPeople.people.find((x) => x.id === p.id);
                    if (person) {
                      person.photo = id;
                      person.face = "photo";
                      if (person.doesChores) person.choreFace = "photo";
                    }
                  });
                });
              }}
            />
          </label>
          <Toggle
            label="On the Chore Chart"
            checked={p.doesChores === true}
            hint={onChart >= MAX_CHORE_PEOPLE && !p.doesChores ? "The chore chart holds eight people." : undefined}
            onChange={(on) => {
              if (on && onChart >= MAX_CHORE_PEOPLE) return;
              edit((c) => {
                const person = c.familyPeople.people.find((x) => x.id === p.id);
                if (!person) return;
                person.doesChores = on;
                syncChorePeople(c);
              });
            }}
          />
          {p.doesChores && (
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Text
                  label="Chore Icon"
                  value={p.emoji ?? ""}
                  maxLength={8}
                  placeholder="🦊"
                  onChange={(v) =>
                    edit((c) => {
                      const person = c.familyPeople.people.find((x) => x.id === p.id);
                      if (person) person.emoji = v;
                    })
                  }
                />
                <Select
                  label="Chore Face"
                  value={p.choreFace ?? "icon"}
                  options={[
                    { value: "icon", label: "Icon" },
                    { value: "photo", label: "Photo" },
                    { value: "initials", label: "Initials" },
                  ]}
                  onChange={(v) =>
                    edit((c) => {
                      const person = c.familyPeople.people.find((x) => x.id === p.id);
                      if (person) person.choreFace = v;
                    })
                  }
                />
              </div>
              <Range
                label="Weekly Star Goal"
                value={p.goal ?? 0}
                min={0}
                max={500}
                step={1}
                format={(n) => (n === 0 ? "None" : String(n))}
                hint="0 for none."
                onChange={(v) =>
                  edit((c) => {
                    const person = c.familyPeople.people.find((x) => x.id === p.id);
                    if (person) person.goal = v;
                  })
                }
              />
            </div>
          )}
          <ConfirmButton label="Remove" onConfirm={() => edit((c) => forgetFamilyMember(c, p.id))} />
        </div>
      ))}
      {people.length < MAX_FAMILY_PEOPLE && (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const next = name.trim();
            if (!next) return;
            edit((c) => {
              if (c.familyPeople.people.length >= MAX_FAMILY_PEOPLE) return;
              const color = COLOURS[c.familyPeople.people.length % COLOURS.length] ?? "#1c7ed6";
              c.familyPeople.people.push({
                id: newId("person"),
                name: next,
                color,
                face: "initials",
                emoji: "",
                goal: 0,
                doesChores: false,
                choreFace: "icon",
              });
            });
            setName("");
          }}
        >
          <div className="min-w-0 flex-1">
            <Text label="Add a Person" value={name} maxLength={30} placeholder="Name" onChange={setName} />
          </div>
          <button className="btn-primary" disabled={!name.trim()}>
            Add
          </button>
        </form>
      )}
      {people.length > 0 && (
        <Select
          label="Family Calendar Belongs To"
          value={familyPersonId ?? ""}
          options={[{ value: "", label: "No One" }, ...people.map((p) => ({ value: p.id, label: p.name }))]}
          onChange={(v) => edit((c) => void (c.familyPeople.familyPersonId = v || undefined))}
        />
      )}
      {error && <p className="text-sm text-bad">{error}</p>}
      {crop.dialog}
    </Section>
  );
}
