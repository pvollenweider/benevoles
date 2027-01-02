---
summary: Delete an inactive record that has no sign-ups, or erase the personal data of a member who asks for it.
meta_title: Erase or delete a member's record
---

# Erase or delete a member

## Delete a record

You can permanently delete a record when it's **inactive** and has **no sign-ups**, whatever their status (confirmed, on the waiting list, offered, requested, cancelled, refused): nothing in any event's history points to it any more. A record with sign-ups can't be deleted: you erase its personal data instead (next section); nor is a record merged into another one (see [Duplicate records and merging](duplicates-and-merging.md)) ever offered for deletion: it's deleted automatically 30 days after the merge.

The **Delete** button only appears, on the record's line in the list of members and on its **Activity** page, when it meets both conditions; otherwise the **Activity** page explains in words why it can't be deleted (the record is still active, or has sign-ups to keep). The confirmation names the person, says that this **can't be undone** and lists what goes with the record: their invitations, their answers to the events' questions, their browser notification subscriptions, the email delivery records about them and the dismissed possible duplicates that mentioned them. No email is sent. The action is recorded in the organisation's activity log; the other records' activity isn't affected.

![“Delete Antoine Bovard?” window: the sentence “This cannot be undone”, the list of what goes with the record, “No email is sent”, then the Cancel and Delete buttons](/doc-img/en/admin-member-delete.png)

## Delete several records at once

To remove members imported by mistake in one go, tick them in the list of members. The **Select all** box takes every member in the current filter (search, tag, status), including those that don't fit on the screen. The **N members selected** counter follows the selection; it's cleared as soon as the filter changes. The **Deactivate the selection** and **Delete the selection** buttons only appear once at least one member is selected.

The confirmation says how many members will be deleted, reminds you that this **can't be undone** and that members who have sign-ups won't be deleted. Unlike when you delete a single record, an **active member without sign-ups** is deleted directly: the explicit confirmation replaces the deactivation step. Records with sign-ups stay, because those sign-ups have to remain in the events' history; merged records stay too, since the merge deletes them automatically after a while. No email is sent, and each deletion is recorded in the organisation's activity log.

When some of the members selected have sign-ups, the confirmation says how many records will be deleted and how many kept, and offers a box, unticked by default, to **deactivate** the members who are kept (for example “Deactivate the 3 members who have sign-ups: they cannot be deleted”). The box doesn't appear when none of the members selected has any sign-ups. If you tick it, the same action deactivates the members who are kept and still active; those already inactive stay as they are. Video: [removing extra records after an import](/en/videos/MEMBERS_IMPORT).

![“Delete 2 members?” confirmation: one record will be permanently deleted and one member, who has sign-ups, will be kept; the unticked box “Deactivate the member who has sign-ups: they cannot be deleted”, no email is sent, then the Cancel and Delete buttons](/doc-img/en/admin-members-bulk-delete.png)

Afterwards, the list refreshes and the result is announced: for example “198 members deleted. 3 kept because they have sign-ups: Anne Favre, Marc Rochat, Léa Dubois. You can erase their data from their record.” With the box ticked, it says “198 members deleted. 3 deactivated because they have sign-ups: Anne Favre, Marc Rochat, Léa Dubois.” instead, and members who were already inactive are counted as left as they are. The focus moves to this message, or to the page's title if there are no members left. A selection of more than 500 members is handled in several goes, without you having to do anything.

## Deactivate several records at once

To take several people off the list without deleting anything, tick them, then choose **Deactivate the selection**, next to **Delete the selection**. The confirmation says how many members will be deactivated, that no email is sent and that you can reactivate them by showing the inactive ones: this can be undone, and nothing is erased.

Afterwards, the list refreshes and the result is announced: for example “12 members deactivated. 2 already inactive.” Records that are already inactive aren't deactivated a second time, and merged records are skipped. The focus moves to this message. A selection of more than 500 members is handled in several goes.

## Erase a member's personal data

When someone asks for their data to be erased, open their **Activity** page (from the list of members) and choose **Erase the personal data**. Owners and organisers can do this for any record, active or not, with or without sign-ups. Only a record already merged into another one doesn't offer it: erase the data of the record that was kept instead.

The confirmation window sums it up, with this record's numbers:

- **Erased**: last name, first name (the record is now called “Erased volunteer” and is deactivated), email, phone, date of birth, notes, tags and availability; the comment and phone number left with their sign-ups (their personal links stop working); their invitations (and their “not available” answers), their answers to the events' questions (including those the event log noted when they changed them from their **My sign-ups** page), their notification subscriptions, their appointments as sector leader made with their address, the old records merged into theirs, the pending or sent emails about them or that name them, and the email delivery records.
- **Kept**: their sign-ups (shift, status, attendance), without identity, so that the numbers, the hours and the events' history stay right; the activity logs, where they appear as “Erased volunteer”. Volunteering certificates and exports of hours no longer name them.

![“Erase the personal data of Camille Rochat?” window: the warning that this can't be undone, the “Erased” list (name, email, phone, date of birth, notes, tags and availability, comments and phone numbers from sign-ups, invitations, answers to questions, emails) and the “Kept” list (sign-ups without identity and activity logs), the field where you type “effacer”, then the Cancel and Erase the data buttons](/doc-img/en/admin-member-erase.png)

If the person still has sign-ups to come, the summary says so: they're still counted in the numbers, so remove them first if the person isn't coming. No email is sent.

To confirm, type the word **effacer** (French for “erase”), then **Erase the data**. This **can't be undone**: nothing can be recovered. The page stays open and says that the data has been erased; the record can't be edited, merged or erased a second time. The organisation's activity log says that data was erased, without saying whose; the event logs keep their entries, where the person appears as “Erased volunteer”.

Erasing only applies to your organisation: if the same person is also a member of another organisation on benevol.app, their record there stays as it is. If they sign up again later, a new record is created.

### Why the erased record stays in the list

An erased record isn't deleted, because its sign-ups still count: without it, the numbers of past shifts, the hours given to the organisation and the events' history would be wrong. Nothing in it lets anyone recognise the person any more. It isn't counted in the number of members, and only appears in the list if you tick **Include merged or erased records**, with the words “Data erased · kept for the history (numbers and hours)”. It stays as long as the organisation exists.
