---
summary: Export an event, your members or the activity log whenever you like, and find out how long each kind of data is kept.
---

# Export and keep your data

<!-- video: DATA_EXPORTS_ARCHIVES -->

Your data belongs to you, and you can take it out of the application at any time, without asking:

| Export | Where | Format |
|---|---|---|
| A complete event (settings, shifts, sign-ups with the volunteers, pages, leaders, milestones, log) | the event's **Documents** tab → **Event archive (JSON)** | JSON |
| All the members (tags, availability, notes, number of sign-ups, deactivated members included) | **Members** → **Export the members (CSV)** | CSV |
| The organisation's activity log | **Settings** → **Activity log** → **Export the whole log (CSV)** | CSV |
| The schedule, the list of volunteers, the sheets to print | the event's **Documents** tab | PDF (from the browser) |
| The attendance sheet | the event's **Sign-ups** → **Export attendance (CSV)** | CSV |

![“Archive” section of an event's “Documents to print” page: the “Event archive (JSON)” link, which downloads its settings, shifts, sign-ups, pages, leaders, milestones and log in one file](/doc-img/en/admin-event-archive.png)

CSV files open as they are in Excel or LibreOffice (UTF-8, semicolon). A value that starts with `=`, `+`, `-` or `@` (a `+41…` number, for example) has an apostrophe in front of it: the spreadsheet shows it as text instead of running it as a formula. Archives never contain a personal link or an access token.

## How long data is kept

In short:

- **Your space is active**: your members, your events and their sign-ups stay.
- **An event ended more than 3 years ago**: the volunteers' names, email addresses and phone numbers disappear from its sign-ups, if the operator of the service applies this rule.
- **You delete an event, or erase a member's data**: it's erased straight away.
- **You have your space deactivated**: everything is erased 30 days later.
- **Backups**: erased data may stay in them for up to 90 days.

For each kind of data and how long it's kept, see [Data retention](/en/legal/privacy#7-data-retention) in the privacy policy.

Erased data stays in the encrypted backups until they're replaced: 30 days on the server, 90 days for the off-site copy.

## Events that ended more than 3 years ago

So that volunteers' personal data isn't kept forever, the sign-ups of an event that ended more than 3 years ago are anonymised, when the operator of the service applies this rule:

- **What goes**: on these sign-ups, the volunteers' names, email addresses and phone numbers, and their comments; the event's answers to questions, invitations and sector leaders.
- **What stays**: the event, its shifts, the numbers, the attendance and the hours. Each volunteer becomes an “Erased volunteer” there, with no link to their member record. Members' records stay too, but these events no longer appear in their history or on their volunteering certificate.

You're told by email 30 days before the first anonymisation, with the list of the events concerned: export what you need before that date (**Documents** tab → **Event archive (JSON)**, members' certificates). After that, every month, the events that reach 3 years are anonymised in the same way, without another message.

A member who hasn't taken part in any event for 3 years keeps their record: you can deactivate them, or erase their data, from **Members** (see [Erase or delete a member](erase-or-delete-a-member.md)).

## A space that's no longer used

So that spaces nobody needs any more aren't kept forever, the operator of the service can turn on a regular check. It only concerns a space that has had no activity for 18 months and has no planned event: an upcoming or current event always stops it.

- **Three messages first**: the organisers receive “Do you want to keep your space?”, then two reminders. A reminder only goes out once the previous message has been accepted by the sending server for at least one organiser, and at the earliest 30 calendar days after it. Each message says by which day to answer; if a reminder goes out later than planned, that day is put back and the reminder says so.
- **To keep it**: open the link in the message, then press “Keep my organisation” on the page that opens. Creating or changing an event, a shift, a member or a setting also counts as an answer. The check then starts again from zero.
- **Without an answer**: the space is deactivated at the earliest 15 days after the last reminder was sent, and never less than 75 days after the first message was sent. Nobody can sign in to it or sign up for its events any more, and the personal links of volunteers and sector leaders only show “Page not available”, but its data is kept. As long as a message hasn't been accepted for any organiser, the space can't be deactivated, and the operator of the service is told.
- **To reactivate it**: on the sign-in page, choose “Space deactivated because it was not used? Reactivate it” and enter your account's address (the message that announces the deactivation leads to the same place). You get a link by email. It works once only, within 24 hours, and only the last link you asked for works: open it, then press “Reactivate the space”. The space comes back just as you left it.

### Will my space be deactivated if I only use it once a year?

No. As long as an event is planned, or you've changed something in the last 18 months, nothing happens. And even after that, you get three messages before any deactivation: to keep the space, just open the link in one of them and confirm.

## Delete an organisation

First export what you want to keep, then ask the platform's administrator to deactivate it (the contact address is on the legal pages, linked at the bottom of the page). The organisation becomes unavailable straight away, including the links of volunteers and sector leaders; its data is permanently erased by the automatic cleanup 30 days later, and from the backups at the end of their own retention period. During those 30 days, it can still be reactivated.
