---
summary: Describe a shift that comes back every week or month once: all its dates are created, without public holidays and closures.
---

# Repeating shifts

<!-- video: SHIFT_RECURRENCE -->

For an activity that comes back all year round (the welcome desk on Wednesday afternoons, the food distribution on Saturday mornings, the till of a community shop, a repair café on the 2nd Saturday of the month), click **Repeat a shift** on the shifts page: you describe the shift once, and all its dates are created.

The event sets the period: for a season from September to June, give the event those start and end dates, then add your repeating shifts to it.

## Start from an example

Four templates for regular openings create a one-year event already filled with repeating shifts, which you then adjust (when you create an event, choose **Regular openings**, then the template under **How do you want to start?**):

| Template | Shifts |
|--------|-------------|
| Cooperative grocery shop | Till and welcome on Tuesdays and Thursdays from 17:00 to 19:30 and on Saturdays from 09:00 to 12:00; stocking shelves on Saturdays from 08:00 to 09:00; receiving deliveries on Wednesdays from 18:00 to 19:30 |
| Food distribution | Sorting the food on Fridays from 14:00 to 17:00; transport on Saturdays from 08:00 to 09:00; distribution on Saturdays from 09:00 to 12:00 |
| Drop-in welcome desk | Welcome desk on Mondays, Wednesdays and Fridays from 14:00 to 17:00 |
| Repair café | Welcome and repairs every other Saturday, in the afternoon |

Public holidays follow the organisation's country (France or Switzerland, depending on its time zone). For a longer season, extend the event, then add a repeating shift with **Repeat a shift** from the next date.

| Field | Description |
|-------|-------------|
| Role, label | As for a single shift (see [Set up the shifts](set-up-the-shifts.md)). If the event sorts its roles by sector, a **Sector** field comes first (see [Sort roles by sector](manage-roles.md#sort-roles-by-sector)) |
| From, to | The period of the repeating shift, within the event's own period |
| Days | One or more days of the week |
| Rhythm | **Every week**, **Every other week** (from the week of the start date), or **Some days of the month** |
| In the month | With **Some days of the month**: the 1st, 2nd, 3rd, 4th or last of those days in the month, one or more of them (for example the 1st and 3rd Saturdays). **Last** means the last one of the month, whether there are four or five |
| Start, end, split | The time span of each day: a single shift for the whole span, or shifts of one to four hours that follow each other |
| **Places per shift**, **Turn on the waiting list**, **Needs approval** | Applied to every shift |
| Public holidays left out | France (national public holidays) or Switzerland (holidays shared by most cantons); add those of a single canton or region as closures |
| Closures | The dates without a shift (holidays, premises closed) |

The preview gives the number of dates and shifts, the first dates, and each date left out with its reason (public holiday or closure). A repeating shift can have 500 shifts at most: for more, shorten the period or space the shifts out.

![“Repeat a shift” form filled in: Welcome desk role, from 4 January 2027 to 2 January 2028, every Friday from 14:00 to 17:00 in a single shift, 2 people, Swiss public holidays left out and a closure on Friday 15 January 2027; the preview announces 50 dates and 2 dates left out (the closure and Good Friday), above the “Create 50 shifts” button](/doc-img/en/admin-recurrence-form.png)

Once created, they're ordinary shifts: the team signs up for them like any others, reminders go out before each one, and you can edit or delete each date separately.

## Change or stop a repeating shift

The event's repeating shifts are listed under **Repeating shifts**, with their rhythm (“every Tuesday and Thursday”, “the last Wednesday of the month”), their period and the number of dates to come.

![“Repeating shifts” list for a community shop's season, all from 4 January 2027 to 2 January 2028: Till and welcome on Tuesdays and Thursdays, Till and welcome on Saturdays, Stocking shelves on Saturdays and Receiving deliveries on Wednesdays, each with its times, its number of dates to come and the “Change from a date” and “Stop from a date” buttons](/doc-img/en/admin-recurrences.png)

- **Change from a date**: the **Places per shift**, and the times if there's a single shift per day, change on all the dates from the day you choose. Earlier dates and cancelled shifts stay as they are. The volunteers signed up get an email if the time changes. If you enter fewer people than are signed up for a date, it's refused and those dates are listed.
- **Stop from a date**: the dates nobody has signed up for are deleted. If some dates already have people signed up, they're first listed with how many, and nothing changes; they're only cancelled, with an email to each person, if you confirm. Stopping from the first date takes the repeating shift off the list.

Volunteers signed up for all the dates (“Come every Tuesday”) follow these changes: with new times, their next dates are taken at the new times; when the repeating shift stops, their series stops on the same date, and a series that hadn't started yet stops straight away.

To change a single date, edit or delete its shift like any other.

## What volunteers see

An event that lasts four weeks or more (a season) no longer shows the days gone by, and nobody can sign up for a date in the past. From eight dates on, the page shows them month by month, starting with the first month that has dates to come. Each month gives its number of dates: one button per month on a computer, a list of months between two arrows on a phone.

A volunteer signed up for one date of a repeating shift can, from their personal page, sign up for all its dates at once (“Come every Tuesday”) and stop whenever they like; each date is still an ordinary sign-up, which you see and manage like the others. See [Come every week](my-sign-ups.md#come-every-week) in the volunteers' guide.

## Volunteers' series

As soon as an event has a repeating shift, the **Sign-ups** page shows a **Series** section above the list: each person signed up for all the dates of a shift, with the day, role, times, last date and number of dates to come. In the list of sign-ups, their dates are marked **Series**.

**Stop the series** opens a confirmation below the line: no more dates will be added. By default, the dates to come stay in the person's shifts; tick the box that also removes their upcoming dates to take them away, and the person gets the usual removal email, with the place offered to the waiting list. A sign-up on the waiting list or waiting for approval stays in any case: remove it from the list if need be.

To sign someone up for all the dates yourself, for example a loyal volunteer who asked you by phone, first add them to one date of the shift (see [Add someone by hand](follow-sign-ups.md#add-someone-by-hand)). **Sign someone up for all the dates** then lists the people signed up for one date of a repeating shift; **Sign up every Tuesday** (depending on the day) opens the same preview as the volunteers': how many dates have a free place, and how many would put the person on the waiting list. The dates follow the usual rules (places, overlaps, limit per role), with nothing to approve even for a shift that needs approval. The person gets an email listing their dates. Dates added later only send them an email if they have no place left or put them on the waiting list. No acceptance of the agreement is recorded on their behalf. When the event's sign-ups are closed, no series can be started, and the dates of a series in progress are added when they open again.

By default, the dates of a series don't get an automatic reminder; the person can ask for the one the day before or a monthly summary, and you can make that the event's default (see [Reminders for the dates of a series](reminders.md#reminders-for-the-dates-of-a-series)).

## Series handovers

A volunteer signed up for all the dates of a shift can hand their series over to someone else from their page: the other person accepts from the link they get by email, and all the confirmed dates move to them without the place being freed in between (see [Hand your series over to someone else](my-sign-ups.md#hand-your-series-over-to-someone-else)).

If the event has swaps approved (**Approve each swap**), or if one of the dates needs approval, an accepted handover waits for your agreement. You get an email, and the **Series handovers** section of the **Sign-ups** page shows it under **To approve**: who's handing their series over to whom, the role and the times, the dates that would move at the moment you decide, and the deadline. **Approve the handover** checks all the sign-up rules again and then makes it; **Refuse** ends it. Both people are told by email either way. Nothing changes before you decide.

You have two weeks to decide; after that, the handover doesn't take place and both people are told. A date that goes past its cancellation limit while waiting stays with the person who had it, and the section points it out; dates the series gains in the meantime move with the others. If an agreed date is cancelled or changes times while waiting, the approval doesn't go through: the person has to accept a new offer.

Under **Waiting for an answer** are the offers the person hasn't accepted yet; **Recently ended** lists the others, with their outcome.

## Duplicate a season

When you duplicate the event with its shifts, each repeating shift is created again for the new period on the same days of the week, with the new year's public holidays. Closures belong to one particular year and aren't copied: add those of the new season.
