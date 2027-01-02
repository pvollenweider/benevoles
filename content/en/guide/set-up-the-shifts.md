---
summary: Add an event's shifts to the schedule: role, times, places, practical information and internal notes.
meta_title: Set up the shifts of an event
---

# Set up the shifts

**Events**, then the event, then the **Shifts** tab

A shift is a role held by a volunteer or a staff member over a given time slot.

![An event's shifts page: Timeline or List choice, “Create a series”, “Repeat a shift” and “+ Add a shift” buttons, then the timeline, one block per day, with the roles as rows and the shifts as bars coloured by role](/doc-img/admin-shifts.png)

A bar shows the shift's times, its label if it differs from the role, then the people signed up. For a short shift, of about half an hour, the bar shows the label first (“Km 12”, for example), then the times, so a run of short shifts for the same role stays readable. Hover to see the full text, and click to open the shift.

## Add a shift

| Field | Description |
|-------|-------------|
| Role | A general name (e.g. `Welcome desk`). Shifts with the same role are grouped on the same row of the schedule. The field first suggests the event's roles that still have a shift that isn't cancelled, on any day, then examples. If you choose an existing role (capitals and spaces don't matter), the shift joins it and takes its settings: a sentence below the field says so (see [Manage roles, in French](../../guide/gerer-les-postes.md)). If the event sorts its roles by sector, a **Sector** field comes first: it follows the existing role you type, and once a sector is chosen, only its roles are suggested (see [Sort roles by sector, in French](../../guide/gerer-les-postes.md#organiser-les-postes-par-secteurs)). |
| Label | A specific name (e.g. `Main entrance`). Leave empty if it's the same as the role. |
| Date | The day of the shift |
| Times | Start and end times, from `00:00` to `23:59` (see [Times and night shifts, in French](../../guide/horaires-et-nuit.md)) |
| Places | Maximum number of volunteers |
| Minimum (optional) | The number of people below which the shift can't run, from 1 to the number of places (e.g. `2` for a bar planned for 4). Empty: the shift needs all its places filled. See [Minimum number of people](#minimum-number-of-people). |
| Description | A short text, shown on the sign-up page, under **Details**, to anyone who has the link; it isn't repeated in the emails. For what must stay within the organisation, use the internal notes; for what people signed up should also find in their emails, the practical information |
| Practical information for volunteers | Meeting place and practical instructions, visible on the sign-up page and in the emails; contact person (name, phone), sent only to the people signed up (confirmation email, reminders, **My sign-ups** page), never shown publicly, under the label “Contact for this shift”. If the shift has no contact, confirmed volunteers see the event's **Contact on the day**, if there is one. Optional and short: this isn't a job description. |
| Place of the shift (beta) | For an organisation that uses the [protection of breaks and workload](follow-sign-ups.md#protecting-breaks-and-workload-beta): where the shift happens, chosen from the event's **Places of the shifts** (a stage, a marquee, a depot), or **No place (travel not checked)**. It's used for the travel margin; volunteers always read the meeting place. |
| Internal notes | Never shown to volunteers |
| Minimum age (optional) | An age condition for this role (e.g. `18` for a role that needs a driving licence). Shown as information on the public schedule, and checked at sign-up: see [Minimum age for a role](minimum-age.md). |
| Turn on the waiting list | Once the shift is full, volunteers can join a waiting list: see [Waiting list](waiting-list.md) |
| Needs approval | Each sign-up becomes a request to accept or refuse: see [Sign-ups that need approval](sign-ups-that-need-approval.md) |
| Meal on the go possible (beta) | Same condition: the meal can be taken during this shift, which still counts as work (see the meal break in the protection). It can also be set for all of a role's shifts in “Manage roles”. |

## Places of the shifts (beta)

For an organisation that uses the protection of breaks and workload, the **Places of the shifts** section of the Shifts page lists the event's places, such as “Main Stage”, “The Dome” or “Marquee”. **Add the place** creates one; **Rename** changes it; **Archive** removes it from the choices for other shifts, without changing the shifts that have it: they keep it and are still checked. **Restore** offers it again. Two active places can't have the same name. Volunteers don't see these places. A copy of the event takes its active places along with the shifts.

## Minimum number of people

A shift can run with fewer people than planned: a bar shift planned for 4 people can run with 2. The **minimum** says so, which shows you the shifts that are really at risk. Every shift that has one is in one of these three states, always written out in full next to the figures:

- **below the minimum**: fewer people than the minimum, for example “1/4 · below the minimum (2)”; this is the most urgent;
- **minimum reached**: the shift can run, without being full, for example “2/4 · minimum reached”;
- **full**: every place is taken.

Confirmed sign-ups count, and so do pending requests for shifts that need approval, because they hold their place; the waiting list doesn't count. On the shift schedule, a request only counts once it's accepted, like the people “signed up”.

The minimum goes from 1 to the number of places. To bring the places below the minimum, lower the minimum first (a message reminds you). A shift without a minimum is shown without these words.

The minimum appears on the shift schedule (with a dotted outline around a shift below its minimum), in [Where are people needed?, in French](../../guide/ou-manque-t-il-du-monde.md), in **Find volunteers**, on the dashboard, on the sector leaders' page, in the event summary and in the schedules printed by day and by role. The sign-up page doesn't mention it: volunteers only see the free places. You set it in the shift form, in [Create a series of shifts, in French](../../guide/creer-une-serie-de-creneaux.md) and from the schedule (see [Make quick changes from the schedule, in French](../../guide/modifier-vite-depuis-le-planning.md), where **Apply to the role** applies it along with the places, for that day or the whole event). It's copied when you duplicate the shift or the event.

## Get an alert below the minimum

To know in time that a shift won't be able to run, open the event's **Settings** tab, **Information** page, and choose a time under **Alert below the minimum**: the day before, 2 days before or 3 days before. Unless you choose one, no alert is sent.

The organisation's administrators then get a single email listing the shifts still below their minimum, with the number of confirmed sign-ups and the pending requests. It leads to [Where are people needed?, in French](../../guide/ou-manque-t-il-du-monde.md), to look for volunteers. Volunteers receive nothing.

- The alert only covers open shifts **that have a minimum**, in a published event.
- Only **confirmed sign-ups** count: a pending request isn't enough to secure the shift.
- Each shift is reported **once**. If it reaches its minimum and then drops below it again before it starts, it's reported again.
- The emails go out between 07:00 and 21:00. At night, only a shift that starts within 12 hours is reported.

If you include the settings when you duplicate the event, this choice is kept.

A shift is created open; you then change its state (sign-ups open, closed, full, shift cancelled) from the schedule (see [Make quick changes from the schedule, in French](../../guide/modifier-vite-depuis-le-planning.md)).

To cover a stretch of time with shifts that follow one another, see [Create a series of shifts, in French](../../guide/creer-une-serie-de-creneaux.md); for a shift that comes back every week, see [Repeating shifts, in French](../../guide/permanences-recurrentes.md). To rename, reorder or colour the roles, see [Manage roles, in French](../../guide/gerer-les-postes.md).

## Frequently asked questions

### I'm organising an event over several days with different roles each day: how do I structure it?

One event, one schedule: the shift timeline shows each day of the event one below the other. Create one role per type of work (“Security”, “Bar”…) just once: it automatically groups all its shifts, even on different days and with times or numbers of places that change from day to day.
