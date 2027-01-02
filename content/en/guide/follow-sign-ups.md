---
summary: The table of an event's sign-ups: contact details, status, actions on several people, and adding someone by hand.
meta_title: Follow the sign-ups of an event
---

# Follow sign-ups

**Events**, then the event, then the **Sign-ups** tab

A table of the sign-ups, in four columns:

- **Volunteer**: their name, then below it their email, phone number, answers to the questions, availability, comment and, if need be, the **Heavy workload** warning;
- **Shift**: role, label, day and times;
- **Source**: **Form** (signed up from the sign-up page) or **By hand** (added from the organisers' area);
- **Status**: **Waiting list** (with the position in the queue, for example “position 2”), **Place offered**, **Request to deal with** or **Waiting for email confirmation** (with the deadline, for example “Until Wednesday 11 November at 11:00”); nothing for a confirmed sign-up.

![An event's sign-ups page: counts (active, waiting list, requests to deal with), search and filters, then the table with the volunteer and their contact details, shift and source](/doc-img/admin-registrations.png)

When the event asks people to **confirm their email address** (an option in the event's information, off by default), the requests waiting for that click appear under **Waiting for email confirmation**, with their deadline. The count keeps them apart from confirmed sign-ups. So does the schedule, below the shift's places. While they wait, these places are held like places taken, but they don't get reminders, targeted messages or a badge, and aren't in the attendance export. You can remove them with **Remove from their shift**, like any sign-up; you can't confirm on the volunteer's behalf. At the deadline, the places are freed and the waiting list is told, as after a cancellation.

Above the table are the search (name, email) and the filters by role and by shift. When the event has [group links](share-the-event-link.md#one-link-per-group), a filter (**All group links**) shows the sign-ups that came from one link (“Link: …”), or those with **No group link**.

In an event organised by sector (see [Manage roles, in French](../../guide/gerer-les-postes.md#organiser-les-postes-par-secteurs)), the **Sector** field, above the filters, limits the page to one sector's roles, or to “Other roles” for the roles without a sector: the table, the counts, the recent cancellations and the **Export attendance (CSV)** link. The choice is part of the page's address, which you can pass on to another organiser. A sector limits what you see, not what you can do. The **Write to the sector Parking** button then opens [writing to volunteers, in French](../../guide/ecrire-aux-benevoles.md) for that sector; a role or shift chosen in the filters comes first (**Write to this role**, **Write to this shift**).

Only requests for a shift that needs approval have their own buttons, **Accept** and **Refuse**, on the line (see [Sign-ups that need approval](sign-ups-that-need-approval.md)). Everything else works by selection: ticking one or more sign-ups (the box in the header selects them all at once) brings up a toolbar that applies to the whole selection, even to a sign-up hidden in the meantime by a filter or a search:

- **Mark present** and **Undo present**, **Mark absent** and **Undo absent**, **Mark as left before the end** and **Undo departure**: see [Attendance on the day](attendance-on-the-day.md).
- **Mark as not volunteering** and **Count as volunteering**: see [Places that aren't volunteering](#places-that-aren-t-volunteering).
- **Put in charge** of their role. With a single line selected, a window opens where you choose the role (if the volunteer has several sign-ups) and adjust the name and email before sending. With several lines, each volunteer is put in charge of their own shift's role directly, with no step in between (see [Sector leaders, in French](../../guide/responsables-de-secteur.md)).
- **Send the link again**: emails each selected volunteer their personal link (`/my/[token]`) again, useful if they've lost it or deleted it by mistake. The link gives access to all the volunteer's active sign-ups for this event, not just the shift on that line. Each volunteer gets a single email, even if several of their lines are ticked; it appears in “Emails sent” and waits its turn if a sending limit has been reached. A second click within ten minutes doesn't send another one.
- **Remove from their shift**: cancels each confirmed sign-up in the selection; a sign-up on the waiting list, with an offered place or with a request to deal with stays as it is. Each person removed gets a single cancellation email, even if several of their sign-ups are removed. It lists the shifts concerned and gives their personal link if they still have other shifts at the event, otherwise the link to the sign-up page; someone without an email address receives nothing. The lines leave the list straight away, but nothing is saved or sent for 10 seconds: **Undo the removal** puts them back (no email is sent), and **Remove now** doesn't wait. The countdown stops while the pointer or the keyboard focus is on this bar. Leaving the page confirms the removal; confirming a second removal during the wait joins it to the first and restarts the 10 seconds.

**Put in charge**, **Send the link again** and **Remove from their shift** first ask you to confirm, with a summary of what will happen: people concerned, emails sent, places offered to the waiting list, and the fact that the action is logged. Once it's done, the **See this action in the log** link opens the [event log, in French](../../guide/journal-de-l-evenement.md) on today's date so you can find it.

An **In charge** badge appears on a line when that volunteer is already in charge of their shift's role.

**Heavy workload**: a line says so, in full, when that volunteer has more than 8 hours of shifts in a day, or more than 6 hours in a row without a break of at least 30 minutes (a shorter break counts as continuous time). A shift that goes past midnight counts for the day it starts on; time in a row carries over from one day to the next. Only confirmed sign-ups count, not the waiting list. It's information: nothing is blocked. When you add someone by hand, the form warns you beforehand if this shift would take them over these thresholds, when the person is already signed up (same email). In a protected event (see [Protecting breaks and workload](#protecting-breaks-and-workload-beta)), these warnings give way to the event's limits: the line says **Over the limit**, and the form warns you that adding will be refused.

## Restore a cancelled sign-up

Below the list, **Recent cancellations** shows the places and requests cancelled for shifts that haven't started yet: who cancelled (the person or the organisation) and when. **Restore** puts the sign-up back as it was, a confirmed place or a request waiting for your answer, as long as the shift hasn't started. If the shift is full or its sign-ups are closed, the confirmation window says so (for example “This shift is full: 5 places out of 5 are taken. There will be 6 people for 5 places.”) and the button becomes **Restore anyway**; going over the number of places is noted in the log. If the person has signed up for this shift again, the line says so instead of showing the button. Sign-ups for a cancelled shift don't appear here. The person gets an email with their personal link, and the action is recorded in the event log. In an event that collects availability, restoring someone at times when they said they weren't available requires you to tick **Restore anyway: I know …** in the confirmation window.

You can't restore a sign-up after someone has left the waiting list or turned down an offered place: add the person by hand.

If someone replies “it wasn't me” after the email confirming a cancellation, their personal link is in someone else's hands. Tick **Someone else used the link: send a new link** in the confirmation: all their links for the event are replaced, the old one no longer opens anything, and the new one goes out with the email. The withdrawal email sent to the organisation also contains a link to this list.

## Shift swaps between volunteers (beta)

For an organisation taking part in the beta, the **Shift swaps** card in the event's information offers **Allow shift swap requests**. Two volunteers confirmed for two shifts of the same role, or of two roles in the same sector if the event sorts its roles by sector (see [Sort roles by sector, in French](../../guide/gerer-les-postes.md#organiser-les-postes-par-secteurs)), can then swap their shifts from their “My sign-ups” page: one posts their request, another offers one of their shifts, and the first accepts. Each keeps their sign-up and their personal link; only the shifts are swapped, in one go, and both get an email to say the swap is done. New events take the value chosen in the Settings; existing events stay without swaps until you turn them on.

A swap follows the rules of a sign-up (overlaps, unless the event allows them, number of shifts per person, minimum age, reserved roles) and the event's cancellation limit for each shift given up; it has to be made before the first of the two shifts starts. A role that only the organisation assigns can't be swapped.

If either shift needs approval, or if you turn on **Approve each swap**, the swap waits for your agreement: you get an email, and the **Shift swaps** section of this page shows it under **To approve**, with what each person gives up and receives and the deadline. **Approve the swap** checks all the rules again and then makes it (in an event that collects availability, if someone would receive a shift at a time when they said they weren't available, you have to tick **Approve anyway: I know …**); **Refuse** ends it, and both people are told. Nothing changes in the schedule before you approve. Turning off **Approve each swap** doesn't approve the swaps already waiting: they still need your approval.

A request ends by itself, and the people are told, when one of the places is cancelled, when one of the shifts is cancelled or changes its time, day, place, role or conditions, when a role changes sector or its sector is archived and the two roles are no longer in the same one, when someone is erased or merged, or when their personal links are renewed. Turning swaps off for the event cancels the requests in progress, after a confirmation that says how many; swaps already made stay. Every step is recorded in the event log.

## Protecting breaks and workload (beta)

This protection and the **Heavy workload** warnings don't apply to an activity (see [Run classes or workshops, in French](../../guide/organiser-des-cours-ou-des-ateliers.md#ce-qui-n-existe-pas-pour-une-activite)).

For an organisation taking part in the beta, the **Break and workload protection** card in the event's information sets limits that nobody can go over, neither a volunteer signing up nor an organiser adding someone:

- **Longest time without a real break**, and **Shortest length of a real break**: a shorter gap doesn't count as a break;
- **Longest time on shift per service day**, and **Longest time on shift over the whole event**;
- **Minimum rest between two service days**;
- **Longest wait between two shifts of the same day**, for example to avoid a shift from 14:00 to 20:00 followed by a night task at 01:00;
- **Days without a shift**: at least a certain number of service days with no shift at all in any period of days in a row, for example 1 day out of 6. Choose **Apply this rule** or **Do not apply this rule**: nothing is chosen for you;
- **Meal break**: a length (30 min, for example), one to three **Meal periods** (for example from 11:30 to 14:00 and from 18:00 to 21:00) and the **Days concerned** (every day of the event, or some days you tick). Here too, whether to apply it is your choice;
- **Under 18**: stricter limits for minors (time without a real break, shortest break, time per service day, rest between two days), never less strict than the event's;
- **Travel between two places**: a margin of 0 to 15 minutes between two shifts in different places of the event. You choose the place for each shift (**Place of the shift**) from the [places of the shifts](set-up-the-shifts.md#places-of-the-shifts-beta).

You choose each value, in hours and minutes. None is imposed, and an empty field never means “no limit”: the protection is only turned on once everything is filled in. **Use the existing warning settings** fills in three fields with the thresholds of the **Heavy workload** warnings (6 hours without a real break, a 30-minute break, 8 hours per day): these are neither legal thresholds nor recommendations, so change them if need be.

**Reference points and suggestions**, which you can open below that button, offers values with their source, each with its own button that fills in only its fields: 10 hours per service day (French Labour Code), 11 hours of rest between two days (European directive 2003/88/EC, French Labour Code, Swiss Labour Act), a 20-minute break before 6 hours of shifts in a row (an approximation of the French Labour Code; Swiss law provides for 15 minutes beyond 5 h 30, 30 minutes beyond 7 hours, 1 hour beyond 9 hours), 1 day without a shift out of 7 service days (an approximation of the weekly rest in the European directive), a 30-minute meal break between 11:30 and 14:00 and between 18:00 and 21:00, every day, and 15 minutes between two places (two suggestions for events, not labour law rules), and for under-18s 8 hours per day, a 30-minute break before 4 h 30 in a row and 12 hours of rest (French Labour Code for young workers; 14 hours of rest under 16). These reference points come from employees' labour law: none of it is binding for volunteers.

The **Start of the service day** says at what time a day begins: with 08:00, a night task at 01:00 counts in the previous day, and the gap since an evening shift is a wait, not a rest. Examples are shown below the field, and a summary in words below the limits. Times are read in the organisation's time zone, fixed when you turn the protection on.

The limits cover all of a person's shifts in the event, across all roles, including requests waiting for approval; two shifts at the same time count once. A “standby” shift (staying available on site) is a role like any other: it counts as work, never as a break.

For **days without a shift**, a service day with any shift at all counts as worked, including a standby shift or a night task; a night shift that runs past the start of the next day counts in both. Every complete period within the event's dates is checked, including the days without any shift. An event shorter than the period contains none: with 6 days of festival, “1 day out of 7” would check nothing, while “1 day out of 6” requires a day without a shift for everyone. The field for the period says so, based on the event's dates. A change to those dates is refused, and the previous dates are kept, if the new period would take someone's schedule over this rule; the message says whose.

For the **meal break**, a period applies to someone as soon as one of their shifts overlaps it (a shift that ends exactly at the start of the period doesn't). The period must then leave them at least the length of the meal in a row without a shift, before, between or after their shifts. A shift marked **Meal on the go possible** (in the shift form, or for all of a role's shifts in “Manage roles”) doesn't take that time away: the meal is taken during the shift, which still counts as work. A wait between two shifts that contains a meal can go over the longest wait by the length of the meal, once per period. A period can't run past the start of the service day; a period after midnight stays in the previous service day. Removing **Meal on the go possible** from a shift or a role is refused if someone signed up for it would lose their meal break; the message says who.

For **travel between two places**, a person's two shifts in different places must leave at least the margin between the end of one and the start of the other, and they can never be at the same time (for a role that can be combined with another shift, for example); with a margin of 0, only this last check remains. The travel of a shift without a place isn't checked: the card says how many shifts have no place, with a link to the places. The margin isn't work: it doesn't count in the hours or in the time in a row. Changing a shift's place is refused if someone signed up would be left too short of time; the message says who.

For **under-18s**, the age is the one on the day of each shift, based on the date of birth: someone who turns 18 during the event moves to the event's limits from that day. The date of birth is then asked for at sign-up, and in the form for adding someone by hand (a date already saved is never replaced): without it, the person can't be signed up for anything new. People already signed up without a date of birth are checked as adults; the card says how many there are.

**Personal limits**: below the limits, once the protection is on, you can set limits for someone signed up that are stricter than the event's, with no reason to give (leave empty to keep the event's), edit them or remove them. The person can also ask for some from their **My sign-ups** page: you see them, marked “Asked for by the person”, and you can't loosen them. The strictest one applies, always at least as strict as the event's. Limits that the person's current schedule goes over are refused, with the details. The event log notes that they've changed, without the values.

**Preview** shows, without saving anything, the current schedules that would go over these limits. **Turn on the protection** checks them again: as long as a schedule goes over, nothing is turned on and the card lists the people concerned, whose schedules you need to change first. Once it's on, any sign-up, any adding by hand, any shift swap, any acceptance of a request, any **Restore**, any waiting-list place accepted and any change of time for a shift or a series that would go over these limits is refused, with the limit, day, times and length at issue. There is no **Add anyway**. Someone on the waiting list who couldn't accept the place is skipped, and the place goes to the next person. A cancellation is always possible: if it leaves too long a wait, the person's line and the dashboard point it out. You can always loosen the limits; tightening them requires every schedule to respect them. **Turn off the protection** keeps the values for later.

The protection only covers this event's shifts: those of other events aren't known here.

## Add someone by hand

**+ Add by hand** opens the **Add a sign-up by hand** form.

- **Existing member**: search by name or email for someone already in the list of members, yourself included, then **Choose**. Their details are taken as they are, with nothing to retype, even without an email, and the sign-up is attached to their record. **Choose someone else** goes back to the search.
- For a new person: first and last name (required), email, phone. If the email belongs to someone already signed up to the event, their availability is shown below the field.
- Then the shift (required). **+ Add another shift** adds a line, “Shift 2”, “Shift 3”…, to place the same person on several shifts at once; **Remove** takes a line away. A line left empty is ignored. All the shifts are added together, or none if one of them is a problem.
- An optional note (for example “Signed up by phone”).
- The **Not volunteering** box, for an employee, an intern or someone doing civic service: see [Places that aren't volunteering](#places-that-aren-t-volunteering). It applies to all the shifts added.

- The sign-up is confirmed directly, even for a shift that needs approval: there's no request to deal with.
- The public form's conditions don't apply: required phone number, minimum age, reserved access.
- For a shift that's full or whose sign-ups are closed, a window asks you to confirm before adding, for example “This shift is full: 5 places out of 5 are taken. Add Emma anyway?”, then “There will be 6 people for 5 places.” **Add anyway** adds them; **Cancel** adds nothing. Once confirmed, this is noted in the event log, with the state of the shift. If someone else is added in the meantime, the window comes back with the new count. A cancelled shift refuses anyone new: reopen the shift first. The same confirmation applies to **Sign up now** in the availability you've collected.
- For someone already signed up to the event (a member you've chosen, or the same email), the form points out that they already have a shift at the same time, and whether this shift would give them a heavy workload; you can still add them. A second sign-up of the same person for the same shift is refused, including when the first one is on the waiting list, has an offered place or is a request to deal with.
- Two chosen shifts that overlap are flagged below the line concerned; you can still add them. A shift of a role that can be combined with another shift is never flagged this way, nor is any shift when the event allows overlaps.
- In the list, someone signed up for two shifts at the same time has **Overlaps another shift** on both lines, whether the overlap comes from a role that can be combined, an event that allows overlaps or a setting turned off since then.
- If the person has already reached the role's limit of shifts per person (counting the shifts added together), adding is refused with the reason and an **Add despite the limit** button; going over the limit is noted in the log.
- The person gets a confirmation email: who signed them up, their shifts, and their personal link to see them, change them or withdraw. The email goes out about ten minutes after the last time you add something for this person: several shifts added one after the other make a single email, and a shift removed in the meantime isn't in it. The form says so below the button beforehand. No email is sent if the person has no address, if you're signing yourself up, or if the shift has already started (entered afterwards); the event log notes that it was sent, or why not. To send them their link again later, select their line, then **Send the link again**.

To give a place to someone on the waiting list ahead of the people before them (for example to replace someone who agrees to give up their place):

1. The person first leaves the waiting list, from their **My sign-ups** page (**Leave the waiting list**): as long as they're on it, adding them to this shift by hand is refused.
2. Add them to the shift by hand, then **Add anyway**: the shift has one person more than its places.
3. Select the person they're replacing, then **Remove from their shift**. The shift is back to its number of places: no place is offered to the waiting list.

Removing someone only offers a place to the waiting list if the shift drops back below its number of places. The other way round (removing first, adding afterwards), the freed place is offered to the first person in the queue, following the rules of the [waiting list](waiting-list.md).

## Places that aren't volunteering

Is an employee, an intern or someone doing civic service covering a shift alongside the volunteers? Mark their place **Not volunteering**: it's still taken, but its hours aren't counted as volunteering. An activity doesn't have this mark: its hours never count as volunteering.

- **When you add them**: in the **Add a sign-up by hand** form, tick **Not volunteering**.
- **For a confirmed sign-up**, even after the event: select the line or lines, then **Mark as not volunteering**. **Count as volunteering** undoes it.

The mark is on the sign-up, not the person: someone can be at work on Thursday and volunteer on Saturday.

- **What doesn't change**: the place counts in the shift's numbers, attendance, reminders and **Event day**, where **Not volunteering** is shown.
- **Where the hours no longer count**: members' hours and their export, the hours and number of volunteers in the event summary, the report on volunteer activity, the estimated value, and the [volunteering certificate, in French](../../guide/gerer-les-membres.md#attestation-de-benevolat).
- **Who sees it**: the organisers, and the person themselves on their “My sign-ups” page. The printed attendance sheet and the attendance export show it too, so keep them among organisers. The other printed documents don't say it.

benevol.app doesn't replace a staff management tool: no contracts, no working time, no payroll.
