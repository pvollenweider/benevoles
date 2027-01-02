---
summary: One role per task, on top of the shifts when people are there, so the schedule also tells you who does what.
meta_title: Attendance and tasks: who does what
---

# Attendance and tasks: know who does what

With regular openings, volunteers say when they're coming, then share out the work between them. The schedule then tells you who's there, but not who's taking care of what: who places the orders this week, who does the stock check, who prepares the posters.

This page shows how to add that information without changing anything in your usual shifts: one role per task, which people take on top of the shifts when they're there. The example throughout is a community shop run by its members. A workshop, an editorial team or a sorting team works the same way.

## How it works

In benevol.app, the organisation publishes what needs doing and the volunteer chooses. So a task is described as a role, with its places, and not as a note added to a sign-up afterwards.

You keep two kinds of role in the same event:

- **your roles for being there**, with their usual shifts: at the shop, “Till and welcome” on Tuesdays and Thursdays from 17:00 to 19:30 and on Saturday mornings;
- **one role per task**, with a single shift per week, which volunteers take as well: “Supplier orders” (one place), “Fridge stock check” (one place), “Posters and newsletter” (two places).

## Set it up

1. In the event's information, tick **Show volunteers who is signed up** (see [Create an event](create-an-event.md)).
2. Create one role per task, with the number of places you want: a task that's full doesn't accept any more sign-ups.
3. Give each task one shift per week. A shift always has a date and times: a short shift on Monday, with a label such as “Week of 14 December”, reads well. For a whole season, **Repeat a shift** creates these shifts all at once (see [Repeating shifts](repeating-shifts.md)).
4. In **Manage roles**, open “Combine: no” on each task role and tick the box saying that the role can be combined with another shift (see [Manage roles](manage-roles.md)). Otherwise, the sign-up is refused as soon as a task and a shift fall at the same time. Leave your roles for being there on “Combine: no”: that way, nobody covers two of those shifts at once.
![The shop's “Manage roles” panel: “Till and welcome” set to “Combine: no”, then the three tasks “Supplier orders”, “Fridge stock check” and “Posters and newsletter” set to “Combine: yes”, each with its “Limit”, “Access: everyone”, “Rename” and “Delete” buttons](/doc-img/en/admin-tasks-roles.png)
5. If a task refers to documents, put their link in the shift's **Practical information for volunteers** (see [Set up the shifts](set-up-the-shifts.md)). The documents stay where they are, with their own access rights.

To stop one person from taking too many tasks, set a maximum with a role's **Limit** button.

## What volunteers see

A volunteer takes their usual shifts and one or more tasks in the same sign-up, or just a task if they're not coming that week. At the shop, Bastien is at the till on Tuesday evening and takes the week's fridge stock check; Céline isn't at the till, but places the orders. The summary shows the volunteer which shifts take place at the same time.

With **See who is signed up**, every volunteer with a confirmed place sees, shift by shift, the first name and initial of those who've chosen to show their name, and the number of the others.

![“Who is signed up” box on a volunteer's “My sign-ups” page: for each of their confirmed shifts, the first names and initials of the volunteers who show their name and the number of the others, then the “Visibility” choice between their name and “Anonymous volunteer”](/doc-img/en/public-roster-card.png)

One thing to tell your team: choosing your name under **Visibility** in the sign-up form isn't always enough to show it. It only appears once that choice has been saved from the person's **My sign-ups** page, whose link is in their emails. Ask your volunteers to sign up from that page: their name then shows straight away. Otherwise, the others only read “1 other volunteer, no name shown”. That's on purpose: nobody can make someone else's name appear by typing their address (see [Who is signed up](my-sign-ups.md#who-is-signed-up)).

## What you see

The **Week schedule** shows one line per task, with the first names of the people doing it and the number of places taken, next to the lines of your usual shifts. You can print it, or download it as a CSV file (see [Documents to print](printed-documents-badges-and-summary.md#documents-to-print)).

![The shop's week schedule in poster view: at the top, the two “Till and welcome” lines with the first names for Tuesday, Thursday and Saturday; below, one line per task, “Supplier orders” (Céline R.), “Fridge stock check” (Bastien M.) and “Posters and newsletter” (Henri P.), each with the label “Week of 4 January” and a name in the Monday column](/doc-img/en/admin-tasks-week.png)

You can see at a glance who's there and who does what: Bastien is at the till on Tuesday and looks after the stock check this week.

## Before you create your roles

- **A role's name is public.** The sign-up page opens for anyone who has its link, and the names of the roles can be read there. A task's name must never identify a person or a case: a code or a general title is enough.
- **Only organisers create roles.** Volunteers can only change their own sign-ups, which avoids accidental changes. If several people need to add tasks, give them an organiser account (see [Manage the organising team](organising-team.md)).
- **Tasks are shown by week**, not hour by hour: the schedule says who's doing a task this week, and when each person is there.

## What this set-up doesn't do

benevol.app knows who has taken which task. It doesn't follow its progress: no stages, no work notes, no task marked as finished. A role's [task list](manage-roles.md#give-a-role-some-tasks) is something else: a reminder to tick during a shift, the same every time. To follow a piece of work, keep the tool your team already uses.

## Try it without disturbing your team

Try it on a separate event, with a title that says it's a test, three or four tasks and one week of shifts. Sign up with two of your own addresses, then check that:

1. a sign-up that combines a shift and a task at the same time is accepted;
2. a task with all its places taken refuses the next sign-up;
3. the Week schedule shows one line per task;
4. the name of someone signed up appears to the others after a sign-up made from **My sign-ups**.

Then delete the test event (see [Archive or delete an event](archive-or-delete-an-event.md)).

## Frequently asked questions

### Do I need a task shift for every half-day?

No. One shift per week and per task is enough, since the usual shifts already say when everyone's coming. Repeating the whole timetable for every task would multiply the shifts without telling you anything more.

### Can volunteers write their task themselves?

A [question for volunteers](questions-for-volunteers.md), with a text answer or a choice, saves one answer per volunteer for the whole event, which organisers can read. It works well when everyone keeps the same task from start to finish. When tasks change from one week to the next, one role per task is a better fit.

### Can I allow all overlaps rather than setting each role?

Yes. The event's **Overlapping shifts** option allows them for all the roles. Setting it role by role still refuses two usual shifts at the same time.
