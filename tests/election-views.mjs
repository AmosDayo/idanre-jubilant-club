import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = path => readFileSync(path, "utf8");
const compiled = ts.transpileModule(read("src/lib/election-views.ts"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { electionView, electionIsInView } = await import("data:text/javascript;base64," + Buffer.from(compiled).toString("base64"));

assert.equal(electionView(undefined), "voting");
assert.equal(electionView("Voting"), "voting");
assert.equal(electionView("Nominations"), "nominations");
assert.equal(electionView("history"), "results");
assert.equal(electionView("Published"), "results");

const phases = ["Voting", "Nominations", "Closed", "Published", "Cancelled", "Insufficient candidates"];
assert.deepEqual(phases.filter(phase => electionIsInView(phase, "voting", false)), ["Voting"]);
assert.deepEqual(phases.filter(phase => electionIsInView(phase, "nominations", false)), ["Nominations"]);
assert.deepEqual(phases.filter(phase => electionIsInView(phase, "nominations", true)), ["Nominations", "Insufficient candidates"]);
assert.deepEqual(phases.filter(phase => electionIsInView(phase, "results", false)), ["Closed", "Published", "Cancelled", "Insufficient candidates"]);
assert.doesNotMatch(read("src/app/dashboard/elections/Elections.tsx"), /localStorage|sessionStorage|indexedDB/);
assert.match(read("src/middleware.ts"), /\/dashboard\/elections[\s\S]*?private, no-store/);
console.log("Election workspace routing and form storage contracts passed");
