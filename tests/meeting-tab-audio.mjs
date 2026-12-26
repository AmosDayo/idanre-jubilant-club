import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const ui=readFileSync("src/components/MeetingLiveCapture.tsx","utf8");
assert.match(ui,/getDisplayMedia\(/);assert.match(ui,/surface&&surface!=="browser"/);assert.match(ui,/shared\.getAudioTracks\(\)\.length/);assert.match(ui,/new MediaStream\(\[track\]\)/);assert.match(ui,/display\.current\?\.getTracks\(\)\.forEach/);assert.match(ui,/!consent\|\|disabled/);
assert.doesNotMatch(ui,/MediaRecorder|\.storage\.from|indexedDB|canvas\.drawImage/);
console.log("Consent and tab audio-only transport structural checks passed; physical browser test still required.");
