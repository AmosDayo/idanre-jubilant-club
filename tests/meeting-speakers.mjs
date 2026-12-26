import assert from "node:assert/strict";import {readFileSync} from "node:fs";import ts from "typescript";
const source=readFileSync("src/lib/meeting-speakers.ts","utf8");
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {formatSpeakerTranscript}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
assert.equal(formatSpeakerTranscript({results:{utterances:[{start:3,speaker:0,transcript:"Welcome."},{start:65,speaker:1,transcript:"Thank you."}]}}),"[0:03] Speaker 1 (unconfirmed): Welcome.\n[1:05] Speaker 2 (unconfirmed): Thank you.");
assert.equal(formatSpeakerTranscript({results:{utterances:[{start:0,transcript:"No label"}]}}),"[0:00] No label");
assert.equal(formatSpeakerTranscript({results:{channels:[{alternatives:[{transcript:"Fallback transcript"}]}]}}),"Fallback transcript");
assert.equal(formatSpeakerTranscript({}),"");
const worker=readFileSync("src/lib/server/meeting-worker.ts","utf8"),live=readFileSync("src/lib/server/meeting-live.ts","utf8");assert.doesNotMatch(worker,/storage\.from\("meeting-recordings"\)/);assert.match(live,/audio\/transcriptions/);assert.match(worker,/deadline-Date.now/);console.log("Speaker separation contracts passed");
