import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {presentation,dateGroup,filterNotices,safeNoticeHref,categories,pageSize} from "../src/lib/notification-centre.mjs";
const sample=(title,href,type="announcement",read_at=null)=>({id:title,title,href,type,body:"Sample notice",created_at:"2026-12-28T07:00:00Z",read_at});
const notices=[
 sample("Membership payment reminder","/dashboard/ledger"),
 sample("Meeting invitation","/dashboard/office/meetings/abc"),
 sample("Membership review briefing","/admin/applications"),
 sample("President's message","/updates"),
 sample("Action item reminder","/dashboard"),
 sample("Account security alert","/dashboard/settings"),
 sample("Payment recorded","/dashboard/ledger","announcement","2026-12-28T08:00:00Z"),
 sample("Event cancelled","/events/a","event_cancelled")
];
assert.equal(categories.length,7);
assert.equal(presentation(sample("Celebrate a club birthday","/dashboard/community#birthday-abc","birthday")).category,"Birthdays & Celebrations");
assert.deepEqual(notices.slice(0,6).map(n=>presentation(n).category),["Finance","Meetings & Events","Membership","Announcements","Assigned Responsibilities","Account & Security"]);
assert.equal(presentation(notices[0]).priority,"Action notice");
assert.equal(presentation(notices[6]).priority,"Important");
assert.equal(presentation(notices[7]).priority,"Important");
assert.equal(presentation(sample("Dues","/dashboard/payments?obligation=abc")).label,"Pay now / Submit payment");
assert.equal(presentation(notices[3]).priority,"Informational");
assert.equal(filterNotices(notices,{view:"read"}).length,1);
assert.equal(filterNotices(notices,{view:"unread",category:"Finance"}).length,1);
assert.equal(filterNotices(notices,{query:"  PRESIDENT'S  "}).length,1);
assert.equal(filterNotices(notices,{priority:"Action notice"}).length,4);
for(const href of ["https://example.com","//example.com","/\\example.com","javascript:alert(1)","/hello\nworld"])assert.equal(safeNoticeHref(href),null);
assert.equal(safeNoticeHref("/dashboard/payments?obligation=abc"),"/dashboard/payments?obligation=abc");
const now=Date.parse("2026-12-30T00:30:00Z");
assert.equal(dateGroup("2026-12-29T23:30:00Z",now),"Today");
assert.equal(dateGroup("2026-12-29T12:00:00Z",now),"Yesterday");
assert.equal(dateGroup("2026-12-28T12:00:00Z",now),"This week");
assert.equal(dateGroup("2026-12-27T12:00:00Z",now),"Earlier");
assert.equal(pageSize,40);
const read=p=>readFileSync(p,"utf8"),page=read("src/app/dashboard/notifications/page.tsx"),list=read("src/components/NotificationsList.tsx"),css=read("src/app/dashboard/notifications/notification-centre.css"),prefs=read("src/app/dashboard/notifications/preferences/page.tsx"),email=read("src/components/EmailDeliveryPreference.tsx");
assert.match(page,/auth\.getUser/);
assert.match(page,/count:"exact",head:true/);
assert.match(page,/\.eq\("user_id",user\.id\)/);
assert.match(list,/\.eq\("user_id",userId\)/);
assert.match(list,/\.update\(\{read_at:readAt\}\)/);
assert.match(list,/\.range\(offset,Math\.min/);
assert.match(list,/ijc-notifications-updated/);
assert.match(list,/postgres_changes/);
assert.match(list,/Search and filters apply to loaded history/);
assert.match(list,/Mark shown unread/);
assert.match(css,/var\(--ijc-card-radius\)/);
assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
assert.match(css,/@media\(forced-colors:active\)/);
assert.match(prefs,/auth\.getUser/);
assert.match(prefs,/PushPreferences premium/);
assert.match(prefs,/WhatsAppPreferences premium/);
assert.match(prefs,/MeetingWhatsAppPreferences premium/);
assert.match(email,/\.update\(\{email_notifications_enabled:enabled\}\)\.eq\("id",memberId\)/);
assert.match(email,/user\?\.id!==memberId/);
assert.match(read("src/hooks/useUnreadNotificationCount.ts"),/ijc-notifications-updated/);
console.log("Notification Centre 2.0 classification, date grouping, filters, safe links, scoped read updates and preferences passed.");
