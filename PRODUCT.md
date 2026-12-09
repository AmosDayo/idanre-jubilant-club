# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Idanre Jubilant Club members use the portal to manage their membership and view the progress of fellow members. Club administrators manage membership, content, events, and recorded progress. Prospective members can learn about the club and request membership through the public website.

## Product Purpose

The portal is the club's digital home for membership records, club activity, events, and community updates. Members can manage their own membership, RSVP to events, follow club updates, and choose which profile details, activity milestones, and contribution details to share with fellow members.

## Operating Context

Members sign in to view their dashboard, maintain their profile, review their financial ledger, and browse the member directory. Administrators invite and manage members and maintain the club website and activity records.

## Capabilities and Constraints

- The member directory, updates, resources, notifications, and member portals require authentication; private member records are not public to anonymous visitors.
- Member-to-member profiles show membership standing and years in the club, plus selected profile fields. Members can separately opt in to share non-financial activity milestones and contribution titles, dates, statuses, and amounts. Receipt references, contact, emergency, and demographic details remain private to the member and administrators.
- Club events may be publicly listed; only signed-in members can RSVP. Announcements and resources are member-only.
- In-app notifications are available to active members. Email delivery and scheduled reminders require server-side Resend and Vercel Cron configuration.
- Database row-level security must enforce the same access boundary as the application routes.
- Only administrators manage membership roles and statuses or create and update club progress records.
