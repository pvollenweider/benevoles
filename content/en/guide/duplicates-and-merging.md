---
summary: Spot member records that probably belong to the same person, then merge two of them with a full preview first.
meta_title: Duplicate member records and merging
---

# Duplicate records and merging

<!-- video: MEMBERS_DUPLICATES_MERGE -->

## Possible duplicates

The **Possible duplicates (N)** link, in the header of the **Members** page, only appears if there's at least one pair to look at. Each pair shows the two records and the reasons, in words, why they look alike: same first and last name (ignoring capitals, accents, spaces, hyphens and apostrophes), same phone number (once the usual Swiss and French formats are made the same), email addresses very close to each other (a probable typing mistake on the same domain, or a misspelt domain; two addresses that only differ by their digits, such as `benevole1` and `benevole2`, don't count, and a short address can only differ by one letter), one of the two records has an address to check that's close to the other, or same date of birth. An identical name alone is always presented as uncertain (two people can have the same name); a shared number or address alone is never presented as probably the same person (a family or a common switchboard explains a shared number just as well). **Nothing is merged or changed from this page**: these are only suggestions.

![“Possible duplicates” page: a “Sofia Martin and Sofia Martin” pair with its four reasons (same first and last name, same phone number, email addresses very close to each other, same date of birth), then the “Dismiss” and “Compare and merge” actions](/doc-img/en/admin-duplicates.png)

For each pair: **Dismiss** takes it off the list (it doesn't come back, unless a new kind of sign appears later between these two records, for example a date of birth added afterwards); **Compare and merge** opens the merge preview below, for owners only (organisers see the pair and a message saying that an owner has to deal with it). The **Duplicate?** link of a record with an address to check (see [Manage members](manage-members.md)) opens that record's pairs directly.

Records that have already been merged (absorbed by another one) are never suggested. Only your own organisation's members are compared.

## Merge two duplicate records

When two records in the list are really the same person (a mistyped email address, someone entered twice), the **Merge with another member** link on a member's **Activity** page, or **Compare and merge** from **Possible duplicates**, opens the merge. It's for the organisation's owners only (organisers can spot a duplicate but not merge it).

1. **Choose the record to absorb**: search by name or email for the second record, the one that will disappear.
2. **Preview**: for each field where the two records differ (first name, last name, email, phone, date of birth, availability note), choose the value to keep; for internal notes, keep those of one record, take those of the other, or put both one after the other. The tags and availability of the two records are always combined, with no choice to make. A table shows what will be moved: sign-ups (by status), invitations, answers to questions, and what won't be (browser notification subscriptions, never moved).
![Preview of the merge of the two “Sofia Martin” records: the profile fields to keep with the Keep or Take choice, the internal notes, the “What will be moved” table (sign-ups, invitations, answers to questions, subscriptions never moved), the “Send the new personal links to the address that is kept” box, then the summary and the “Merge the two records” button](/doc-img/en/admin-merge-preview.png)
3. **Points to check**: if the two records were signed up for the same shift, the sign-up that is furthest along is kept and the other is cancelled (with an entry in the event log); the other points (overlapping shifts, unless the role can be combined with another shift or the event allows overlaps, limit of shifts per role, minimum age, reserved role) are only flagged, not blocked, since you've already placed these people knowingly. If the two records gave different answers to the same question, or were both invited to the same event, you have to choose before you can confirm. For invitations, there's nothing to choose when only one of the two has been used: that one is kept.
4. **Confirm**: a merge **can't be undone**. The absorbed record is deactivated and emptied of its personal information (name, email, phone, notes, date of birth, tags). The personal links (sign-ups, invitations) moved from the absorbed record are renewed: a box lets you also send the new links to the address that is kept. The old links stop working: the page says that the link is invalid.

The absorbed record isn't deleted straight away: it's kept for **30 days** after the merge, so that the history saved under its old identifier (event log, organisation log) stays attached to the record that is kept; the automatic daily clean-up then deletes it. During those 30 days, it doesn't count in the number of members and only appears in the list if you tick **Include merged or erased records**, with the words “Merged into *name of the record that is kept* · deleted automatically from *date*” and a link to that record. There's nothing for you to do: it can't be edited or deleted by hand.

The history (event log, organisation log) is never rewritten; the **Activity** page of the record that is kept still shows what was saved under the old one. Sector leaders are identified by email and aren't moved automatically: if they use the address you've dropped, update them by hand.

## Frequently asked questions

### I merged two records, but the absorbed one still appears.

That's normal: it's kept for 30 days after the merge, then deleted automatically. You only see it if you tick **Include merged or erased records** in the list of members, where it says which record it was merged into and from when it will be deleted.

### Someone signed up with a mistyped email address and now has two records.

When an email to them is permanently refused, either straight away or later, once our sending server has accepted it, their record is marked **Address to check**: correct the address from their record. If a second record was created, the **Possible duplicates** page shows it next to the first one, with the reasons why they look alike; the organisation's owner can then **merge** the two records, with a preview of everything that will be moved before confirming.
