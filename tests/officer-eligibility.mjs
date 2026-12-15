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
    { id: "president", name: "Former President · No longer eligible" },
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

console.log("Officer candidate filtering tests passed");
