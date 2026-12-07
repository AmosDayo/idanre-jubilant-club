# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Idanre Jubilant Club members use the portal to manage their membership and view the progress of fellow members. Club administrators manage membership, content, events, and recorded progress. Prospective members can learn about the club and request membership through the public website.

## Product Purpose

The portal is the club's digital home for membership records, club activity, events, and community updates. Members can track their own membership and, after signing in, view the full member portals and progress of other club members.

## Operating Context

Members sign in to view their dashboard, maintain their profile, review their financial ledger, and browse the member directory. Administrators invite and manage members and maintain the club website and activity records.

## Capabilities and Constraints

- The member directory and member portals require authentication; member records are not public to anonymous visitors.
- The confirmed member-sharing experience exposes each member's full portal to other signed-in members, including profile details, emergency contacts, activity records, and contribution history.
- Database row-level security must enforce the same access boundary as the application routes.
- Only administrators manage membership roles and statuses or create and update club progress records.
