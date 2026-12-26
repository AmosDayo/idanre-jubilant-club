import assert from "node:assert/strict";
import {meetingUrl,meetingStatus,meetingCalendar} from "../src/lib/meeting-centre.mjs";
assert.equal(meetingUrl("https://teams.microsoft.com/l/meetup-join/a","Teams"),"https://teams.microsoft.com/l/meetup-join/a");
for(const url of ["https://teams.microsoft.com.evil.example/a","http://teams.microsoft.com/a","https://user@teams.microsoft.com/a","https://teams.microsoft.com:81/a","javascript:alert(1)","https://127.0.0.1/a"])assert.equal(meetingUrl(url,"Teams"),null);
assert.ok(meetingUrl("https://us02web.zoom.us/j/123","Zoom"));assert.ok(meetingUrl("https://meet.google.com/abc-defg-hij","Google Meet"));
const s={meeting_id:"00000000-0000-0000-0000-000000000001",title:"Meeting, annual; test\nAgenda",start_at:"2027-01-10T15:00:00Z",duration_minutes:90,venue:"Idanre",started_at:null,ended_at:null,join_url:"https://meet.google.com/secret"};
const now=Date.parse("2026-12-26T20:00:00Z");assert.equal(meetingStatus(s,"Open",now),"Scheduled");assert.equal(meetingStatus({...s,started_at:s.start_at},"Open",now),"In progress");assert.equal(meetingStatus({...s,ended_at:s.start_at},"Open",now),"Minutes pending");assert.equal(meetingStatus(s,"Closed",now),"Published");assert.equal(meetingStatus(null,"Open",now),"Legacy record");
const ics=meetingCalendar(s,"https://club.example",now);assert.match(ics,/DTSTART:20270110T150000Z/);assert.match(ics,/DTEND:20270110T163000Z/);assert.ok(ics.includes("Meeting\\, annual\\; test\\nAgenda"));assert.ok(!ics.includes("meet.google.com"));assert.match(ics,/\/dashboard\/office\/meetings\//);
console.log("Meeting links, lifecycle status and calendar export passed");
