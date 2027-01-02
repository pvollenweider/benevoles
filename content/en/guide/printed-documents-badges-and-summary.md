---
summary: Schedules and lists to print, volunteers' badges, the summary to look back on an event, and its complete archive.
---

# Printed documents, badges and summary

<!-- video: EVENT_REPORTS -->

## Documents to print

**Events**, then the event, then the **Documents** tab. Documents to print or save as PDF from the browser, each opened in a new tab; the event archive is downloaded:

![An event's “Documents to print” page: the schedules to hand to volunteers (per day, per role, per week and its CSV version, individual), then the section for organisers, which starts with the full export](/doc-img/en/admin-print.png)

| Document | Content | For whom |
|---|---|---|
| Schedule per day | for each day, the timeline of the roles with first names in the shifts, then the details with the free places; a day with many short shifts is split into 6-hour parts with an overview, without a details table | display, volunteers |
| Schedule per role | one page per role: its shifts, its volunteers, its sector leader; a timeline only when shifts overlap or have several labels, and a busy day split into 6-hour parts | each leader |
| Week schedule | one page per week: the days that have a shift in columns, the times in rows, each preceded by its role when there are several, and in each cell the first name and initial of confirmed volunteers, with the number signed up out of the places (“1/3”) at the bottom right when the shift isn't full; also available as CSV, the same table for a spreadsheet | display, regular openings |
| Individual schedule | one page per volunteer: their contacts together once at the top (the shift's contact or the contact on the day with the sentence about emergency numbers, the role's leader), then one table per day with the time, the role and their team mates; shifts that follow each other for the same role are joined | to hand out on arrival |
| Full export | the schedule as a timeline per day, the summary per role and the list of volunteers with their contact details (in colour); a day with many short shifts is split as in the Schedule per day, and its summary per role isn't included | organisers only (phone numbers and emails) |
| Attendance sheet | per shift, a box to tick per volunteer (already ticked if their attendance has been recorded in the application), their phone number, arrival time, a note, and empty lines for people who turn up unexpectedly | organisers |
| List with phone numbers | a table with one row per volunteer (name in bold, phone, email) and one column per day of the event; shifts that follow each other for the same role are joined on one line | organisers only |
| Summary of answers | for each question asked to volunteers, the number of answers from confirmed people and people waiting, without names or contact details (see [Summary of answers](questions-for-volunteers.md#summary-of-answers)) | organisers, or to place an order |
| Event archive (JSON) | one downloaded file with all the event's data: settings, shifts, sign-ups, pages, leaders, milestones and log | your records, or to move to another tool |

In the schedules per day and per role, the **Numbers** column adds “below the minimum (2)” or “minimum reached” to shifts that have a minimum number of people, with a sentence that explains it below the table. Apart from the full export, these documents are designed for black and white; the organisation's logo, if there is one, is in grey next to the title. You download the attendance sheet as CSV from the sign-ups (see [Attendance on the day](attendance-on-the-day.md)). Members' planned hours never appear in them; the list with phone numbers is marked “Do not display or hand it out”.

On a day with many short shifts (at least twelve shifts of an hour or less over more than eight hours, or a shift too narrow to print), the **Schedule per day**, the **Schedule per role** (when it shows a timeline) and the **Full export** are split into 6-hour parts: an overview gives the number signed up out of the places for each shift, then each part shows the first names on a wide enough axis and, for a shift with free places, its numbers. In the Schedule per day and the Full export, that day's details table isn't included, and neither is the full export's summary per role; the Schedule per role keeps its details table. In the Schedule per day, boxes are white when the shift is full, lightly hatched when there are places left and densely hatched when nobody is signed up, with a key; you can still read this in black and white.

In the **Schedule per role**, the timeline is only printed when it tells you something the table doesn't: shifts that overlap, or several labels on the same day. A role whose shifts follow each other with a single label only shows its details table. The **Shift** column disappears there when all the labels repeat the role's name, and the sector leader's name stays at the top of the page.

The **Week schedule** is made for regular openings: it shows a whole week on one A4 landscape page. Each row is a time for a role, each column a day with at least one shift: a day with nothing planned has no column. A dash marks a day without that time. As in the Schedule per day, a cell is white when the shift is full, lightly hatched when there are places left and densely hatched when nobody is signed up; a cell that isn't full also says so with the number signed up out of the places, “1/3”, at the bottom right. A night shift appears on the day it starts. For a poster, the **Hide the number of people signed up** button, at the top of the sheet, keeps only the names: no more numbers, hatching or key, and a cell without anyone signed up shows a dash; **Show the number of people signed up** brings them back. This button isn't printed. For an event that spans several calendar weeks (from Saturday 17 to Sunday 25 April, for example), the sheet has one page per week, from Monday to Sunday: the **All the days in a single table** link, next to it, puts all the days in a single table, with one column per day and one row per role and time, without a page break between weeks; **One page per week** goes back to the original layout. This link is offered up to 14 days: beyond that, the table becomes too wide and the sheet keeps one page per week. With many rows, the table may not fit on one A4 page: the **Lay out for A3** link sets the sheet to A3 landscape, with text 15% larger, and a sentence above the table reminds you to choose A3 in the print window too; **Lay out for A4** goes back to the original format. A role with several rows is never split between two pages. **Week schedule (CSV)** downloads the same table for a spreadsheet: for each week, a title row, the dated days in columns, then one row per role and time, each cell with the names and the number signed up out of the places. It contains no phone numbers or emails.

Numbers in a frame point out a shift below its minimum. The key explains the frame, which disappears in poster view along with the numbers. In the CSV, the same cell says so after the numbers.

The sheet and the CSV only count confirmed sign-ups. **Where are people needed?** also counts pending requests that hold a place. With three places, a minimum of two, one confirmed sign-up and one pending request, the sheet therefore frames `1/3` while the dashboard says “minimum reached”.

![Week schedule for a season of regular openings, with the days in columns and the times per role in rows. The cells give first names and initials. A frame around the numbers 1/2 for Stocking shelves points out a shift below its minimum, as the key explains. A dash marks a day without a shift at that time.](/doc-img/en/admin-print-week.png)

The same week with **Hide the number of people signed up**, for a poster: only the names, and a dash in a cell without anyone signed up, as for a day without that time.

![Week schedule in poster view: the same week of regular openings, with only the volunteers' first names and initials in the cells, without numbers, hatching or key, and a dash in the cells without anyone signed up](/doc-img/en/admin-print-week-names.png)

The **Week schedule (CSV)** file opens in a spreadsheet, with columns separated by semicolons. Each week starts with its own title row, after an empty row. An empty cell means that the day doesn't have that time; a shift without anyone signed up says so, with its numbers (0/2).

In the **Individual schedule**, contacts are only written once: the shift's contact, or else the event's contact on the day with the sentence about emergency numbers, and the name of the role's leader. The meeting point, the instructions and the pages to read before the shift are grouped by role when they're the same for all its shifts; if they differ from one shift to another of the same role, they're written next to the shift concerned. Each day's table joins the shifts that follow each other for the same role and gives, for each one, the time, the role and the team mates signed up for the same time.

The **List with phone numbers** is read in landscape: one column per day of the event, and in the first column the volunteer's name, phone number and email. Each day shows its shifts, with the time in a separate column and the role next to it; a long role name wraps within its column, without ever going back under the time. Two shifts that follow each other for the same role on the same day are joined on one line, for example “10:00–14:00”.

In an event organised by sector, the **Sector** field at the top of the **Documents** tab limits the documents above, the badges and the event summary to the roles of one sector, or to “Other roles”; each limited document says so below its title (“Sector: Car park”). The event archive is always complete. A role moved to another sector follows its new sector from the next document on.

## Badges

In the **Documents** tab, the **Badges** section prints a name badge for each volunteer signed up: first name in large letters and role(s), always printed; last name and shifts, ticked by default, can be removed. **Colour of the band**: the role's (or the event's if it has none), the event's, or black and white. The organisation's logo, if there is one, is in a corner of each badge (in grey with the black and white band). Ten badges per A4 sheet, to cut along the dotted lines. Filter by **Role**, and use the **Volunteer (reprint)** list to reprint a lost badge (two people with the same name are told apart by their email); when you choose a role, only the person's shifts for that role are on the badge. No photo and no QR code: a badge can be photographed or lost, so it doesn't carry any link to the volunteer's data.

## Event summary

Still in the **Documents** tab, the **Event summary** section (just before the archive, and the button that opens the summary at the top of the event's pages once it's over, as long as it isn't archived) gives you what you need to look back and prepare the next edition:

- the number of different volunteers with a confirmed shift, including those who came back and those for whom it's the first time (no active sign-up for an earlier event of the organisation);
- the number of confirmed shifts with recorded attendance out of the total, with a clear sentence if attendance wasn't taken or was only partly taken;
- planned hours (the total of confirmed shifts) and, among them, certified hours (attendance recorded), for example “46 h planned, of which 38 h certified”; when someone left before the end, the time they gave is unknown: their shift stays in the planned hours, adds no certified hours and is counted separately, as a sign-up that ended early; for each volunteer, the time of two shifts done at once (a role that can be combined with another shift) is only counted once;
- if your organisation has set an hourly rate (see [Value of volunteer work](customise-your-organisation.md#value-of-volunteer-work)), the estimated value of these hours, for example CHF 1,311.00 for the planned hours, of which CHF 1,083.00 for the certified hours, with the rate and the date it was set; without a rate, this line doesn't appear;
- the share of places filled, overall and then per role, with the figures (“46 places filled out of 52”);
- the list of shifts that stayed incomplete, including those that stayed below their minimum number of people.

Until the event is over, a banner reminds you that these figures are provisional. The counting rules are the same as for the volunteering certificate and the “Hours per volunteer” export (see [Manage members](manage-members.md)): only active sign-ups for a shift that was never cancelled count, without the [places that aren't volunteering](follow-sign-ups.md#places-that-aren-t-volunteering).
