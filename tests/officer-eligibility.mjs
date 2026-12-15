import assert from "node:assert/strict";
import test from "node:test";
import { eligibleOfficerCandidates } from "../src/app/dashboard/office/officer-eligibility.js";

const offices = [
  "President",
  "Treasurer",
  "Auditor",
  "Welfare Officer",
  "General Secretary",
];
const roster = [
  {
    id: "president",
    name: "President Member",
    role: "member",
    membership_status: "Active",
  },
  {
    id: "treasurer",
    name: "Treasurer Member",
    role: "member",
    membership_status: "Active",
  },
  {
    id: "auditor",
    name: "Auditor Member",
    role: "member",
    membership_status: "Active",
  },
  {
    id: "welfare",
    name: "Welfare Member",
    role: "member",
    membership_status: "Active",
  },
  {
    id: "secretary-general",
    name: "General Secretary Member",
    role: "member",
    membership_status: "Active",
  },
  {
    id: "financial-secretary",
    name: "Financial Secretary Member",
    role: "member",
    membership_status: "Active",
  },
  {
    id: "available",
    name: "Available Member",
    role: "member",
    membership_status: "Active",
  },
];
const assignments = {
  President: "president",
  Treasurer: "treasurer",
  Auditor: "auditor",
  "Welfare Officer": "welfare",
  "General Secretary": "secretary-general",
};

for (const office of offices) {
  test(`${office} shows every active member, including current office holders`, () => {
    const choices = eligibleOfficerCandidates(
      roster,
      assignments,
      "financial-secretary",
      office,
    );
    assert.deepEqual(
      choices.map((person) => person.id),
      roster.map((person) => person.id),
    );
  });
}

test("clearing an office does not remove its former member from other choices", () => {
  const vacant = { ...assignments, President: "" };
  const choices = eligibleOfficerCandidates(
    roster,
    vacant,
    "financial-secretary",
    "President",
  );
  assert.ok(choices.some((person) => person.id === "president"));
});

test("an inactive current office holder stays identifiable for cleanup", () => {
  const activeRoster = roster.filter((person) => person.id !== "president");
  const formerHolder = {
    id: "president",
    full_name: "Former President",
    role: "member",
    membership_status: "Suspended",
  };
  const choices = eligibleOfficerCandidates(
    activeRoster,
    assignments,
    "financial-secretary",
    "President",
    [formerHolder],
  );
  assert.deepEqual(
    choices.find((person) => person.id === "president"),
    {
      id: "president",
      name: "Former President · No longer eligible",
      role: "member",
      membership_status: "Suspended",
      assignable: false,
    },
  );
});

test("every active member stays available even when already appointed elsewhere", () => {
  const conflicting = { ...assignments, Treasurer: "president" };
  const choices = eligibleOfficerCandidates(
    roster,
    conflicting,
    "financial-secretary",
    "Treasurer",
  );
  assert.ok(choices.some((person) => person.id === "president"));
});

test("active administrators and members can both be assigned to office roles", () => {
  const directory = [
    {
      id: "directory-member",
      name: "Directory Member",
      role: "member",
      membership_status: "Active",
    },
    {
      id: "directory-admin",
      name: "Directory Admin",
      role: "admin",
      membership_status: "Active",
    },
  ];
  const choices = eligibleOfficerCandidates(directory, {}, null, "President");
  assert.deepEqual(
    choices.map(({ id }) => id),
    directory.map(({ id }) => id),
  );
  assert.equal(choices.find(({ id }) => id === "directory-member").assignable, true);
  assert.equal(choices.find(({ id }) => id === "directory-admin").assignable, true);
});

test("an inactive administrator already holding an office stays visible but unavailable", () => {
  const formerHolder = {
    id: "former-admin",
    full_name: "Former Admin",
    role: "admin",
    membership_status: "Suspended",
  };
  const choices = eligibleOfficerCandidates(
    [],
    { President: "former-admin" },
    null,
    "President",
    [formerHolder],
  );
  assert.equal(choices[0].id, "former-admin");
  assert.equal(choices[0].assignable, false);
});

console.log("Officer candidate filtering tests passed");
