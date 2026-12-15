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
  { id: "president", name: "President Member" },
  { id: "treasurer", name: "Treasurer Member" },
  { id: "auditor", name: "Auditor Member" },
  { id: "welfare", name: "Welfare Member" },
  { id: "secretary-general", name: "General Secretary Member" },
  { id: "financial-secretary", name: "Financial Secretary Member" },
  { id: "available", name: "Available Member" },
];
const assignments = {
  President: "president",
  Treasurer: "treasurer",
  Auditor: "auditor",
  "Welfare Officer": "welfare",
  "General Secretary": "secretary-general",
};

for (const office of offices) {
  test(`${office} shows its current holder and available members only`, () => {
    const choices = eligibleOfficerCandidates(
      roster,
      assignments,
      "financial-secretary",
      office,
    );
    const ids = choices.map((person) => person.id);
    assert.ok(ids.includes(assignments[office]), "current holder stays visible");
    assert.ok(ids.includes("available"), "unassigned active member is selectable");
    assert.ok(!ids.includes("financial-secretary"), "Financial Secretary is excluded");
    for (const otherOffice of offices) {
      if (otherOffice !== office) {
        assert.ok(!ids.includes(assignments[otherOffice]), `${otherOffice} holder excluded`);
      }
    }
  });
}

test("clearing an office makes its former active member available to another office", () => {
  const vacant = { ...assignments, President: "" };
  const choices = eligibleOfficerCandidates(
    roster,
    vacant,
    "financial-secretary",
    "President",
  );
  assert.ok(choices.some((person) => person.id === "president"));
});

test("an inactive current office holder stays identifiable but is marked ineligible", () => {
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
    { id: "president", name: "Former President · No longer eligible" },
  );
});

test("an already-appointed member cannot be selected for a second office", () => {
  const conflicting = { ...assignments, Treasurer: "president" };
  const choices = eligibleOfficerCandidates(
    roster,
    conflicting,
    "financial-secretary",
    "Treasurer",
  );
  assert.ok(choices.some((person) => person.id === "president"));
  assert.ok(
    !eligibleOfficerCandidates(
      roster,
      conflicting,
      "financial-secretary",
      "Auditor",
    ).some((person) => person.id === "president"),
  );
});

console.log("Officer candidate filtering tests passed");
