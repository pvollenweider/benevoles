---
summary: Ask members when they're free, prepare draft assignments by hand or from a proposal, then publish them all at once (beta).
---

# Collect availability

“Dated availability” is a beta feature. It's for events where the organisation prepares the shifts itself: each member you ask says, for each date of the event, when they're free or that they're “Not available”. Sign-ups stay open as usual: nothing changes for the volunteers who choose their shifts themselves.

These answers are separate from the general availability in the member's record (“Morning”, “Evening”), which never says whether someone is free on a particular date.

## Turn on collection

**Events**, then the event, then the **Settings** tab, **Information**, **Dated availability** card. The card appears when your organisation is taking part in the beta and the feature is open for testing (see [Beta features](customise-your-organisation.md#beta-features)).

- **Collect availability for this event** turns collection on. Times are in the organisation's time zone at the moment you turn it on: it stays the event's time zone for all the answers, even if you change the organisation's later.
- **Deadline for answers (optional)**, in the event's time (Swiss time for an organisation in Switzerland): after this date, people can't change their answers from their link any more; you can always correct them. A new, later deadline reopens collection. **No deadline** removes it. A deadline that's already passed asks for a confirmation: as soon as it's saved, people can't answer any more.
- Turning collection off asks for a confirmation that says how many links will stop working. Answers already given are kept. If you turn collection on again, you'll need to send new links.

## Ask for availability

**Sign-ups** tab, **Availability** page (it appears once collection is on).

- **Ask for their availability**: choose active members of the organisation (search, filter by tag, or select all the members shown). Each of them gets their personal **Give my availability** link by email. Someone who's already been asked gets the same link; nobody gets two emails within a few minutes. Someone whose link was turned off (collection stopped, then turned on again) gets a new link straight away. If no email could be sent, you see a warning with the reason. A member without an email address is added to the list without an email: you enter their answers yourself.
- **Remind the people who have not answered**: the same link, again, to the people who haven't answered anything, except those contacted less than 48 hours ago. The reminder only sends links that still work: below the button, the page says how many people who haven't answered no longer have a valid link; ask them again with **Ask for their availability**. When you can't send a reminder, the reason is written below the button.
- Emails go through the sending queue, like invitations: each one appears in the [group messages](write-to-volunteers.md#group-messages) of the **Messages** tab.

## See who has answered

The **No answer**, **Partial answer**, **Full answer** and **No date available** filters, each with its number, filter the list; **All** shows the whole list. For each person: their state, the number of dates answered, their last answer (by the person or by the organisation) and the state of their link. On a phone, the list shows this information person by person.

![“Availability” page: the All, No answer, Partial answer, Full answer and No date available filter buttons with their numbers, the “Ask for their availability” and “Remind the people who have not answered” buttons, then the table of the people asked with their name, state, dates answered, last answer, the state of their link and “View and correct”](/doc-img/en/admin-availability.png)

**View and correct** opens their answers date by date. Your correction replaces the answer for the dates you change and is still possible after the deadline; it's marked “by the organisation”. An answer marked “To review” changed after the assignments were published (see below), or comes from merging two records that had answered differently: the answer of the record that was kept stays, never a mix of the two. **Mark as seen** removes the mark once you've read the answer again; if the person changes it once more in the meantime, the mark stays.

Only organisers see the answers. They're never copied when you duplicate the event.

## Assign by availability

**Assign by availability** page, opened from the **Availability** page, from the list of sign-ups filtered on a shift (**See who is available for this shift**) or from a shift to fill in **Where are people needed?** (**See the availability**). Choose a shift, then **Show**: each person appears on a card, grouped by their availability for this shift: first **Available for the whole shift**, then **Available for part of the shift**, **No answer for these hours** and **Not available at these hours**, each group with its number of people. You decide who to add; nobody is placed automatically.

![“Assign by availability” page for the Take-down shift on Sunday from 15:00 to 18:00: the choice of shift, the “To spread the workload” or “By name” sorting, the “Available for the whole shift only” box, then the first group “Available for the whole shift”: for each person, the times they gave, their hours already planned and the “Add as a draft” and “Sign up now” buttons](/doc-img/en/admin-availability-assign.png)

- **Who's listed**: the people asked for their availability and those already planned for the event, if they're active members of the organisation. **See all active members** widens the list. People already on this shift (confirmed place, request, waiting list) aren't listed: the page says how many there are.
- **Availability for this shift**, based on the answers, in the event's time zone: **Available for the whole shift**, **Available for part of the shift** (with the free time and the rest), **No answer for these hours** or **Not available at these hours**, and the times given. For a night shift, the answer for the day before counts too: times from 20:00 to 03:00 cover the start of the next day. As long as the shift's date or the day before has no answer, those hours stay “no answer”, never “not available”.
- **Hours already planned** for the event (confirmed places and requests waiting for approval), including those on the same day (on the same service day when the event protects breaks and workload), the shifts that follow on **without a break** from this one and those that **overlap** it.
- **Breaks and workload**: if the event protects them, someone whose limits prevent you from adding them has no button, and the card says why; otherwise, the usual warnings are shown and you can still add the person.
- **Sort in each group**: **To spread the workload** (by default): first the people who can be added, then those with the fewest hours already planned for the event, then by name; or **By name**. **Available for the whole shift only** hides the other groups.
- **Add as a draft** prepares the assignment without taking a place or sending anything, until it's published (see below).
- **Sign up now** signs the person up straight away, like adding someone by hand in the sign-ups: they get the confirmation email if they have an address, with the same checks. When a draft already exists for this shift, the card no longer offers this button: publish or remove the draft in **Draft assignments**.
- Two people with the same name are told apart by their email address (or “no email”) below their name.

You can still add someone who didn't say they were available during part of the shift: first tick the box **Add anyway: I know … did not say they are available at these hours**. The same box appears in **+ Add by hand** in the sign-ups, below the chosen shift, when you choose a member.

You're asked for the same confirmation, in the confirmation window, when you place someone in another way at hours when they didn't say they were available:

- **Accept** a sign-up request on a shift that needs approval: **Accept anyway: I know …** box;
- **Restore** a cancelled sign-up (place or request): **Restore anyway: I know …** box;
- **Approve the swap** of two volunteers: for each of them, their availability for the shift they would get and, if need be, their own **Approve anyway: I know …** box. Without confirmation, the swap still waits for approval. A swap volunteers make between themselves without the organisation's approval doesn't ask for anything.

A ticked box only counts for the answer shown: if the person's answer changes in the meantime, nothing is saved, the box is unticked, says that their availability has changed and has to be ticked again. A window you close and open again starts without any ticked box. The confirmation never overrides break and workload protection. For each sign-up placed this way, the event log keeps the action, the shift and the time outside the availability given (**confirmed the assignment despite the availability given**). “No answer” never asks for a confirmation.

## Prepare draft assignments

**Draft assignments** page, opened from the **Availability** page or from **Assign by availability**. It lets you prepare the whole schedule before your team sees anything at all, as in a spreadsheet: one row per person, one column per date of the event.

- **Who's listed**: the people asked for their availability, those already planned for the event and those who have a draft. **See all active members** widens the list.
- **To fill**: below each date, the number of places still free once all the drafts are published (“3 places to fill”, “Nothing to fill”). The link opens the **Per day** view of that date, which starts with the shifts to fill and their missing places.
- **Each cell** gives the person's answer for that date (the times they're free, **Not available** or **No answer**), then their shifts and their drafts in order of time. Each of these has a single label: **Confirmed**, **Waiting**, **Draft**, or **Proposed** for a draft that comes from a proposal, and **Locked** with a padlock if it's locked. When a shift falls outside the availability given, a line with a warning triangle says so before these labels (**Not available at these hours** or **Available for part of the shift**). Anything that would block the publication is summed up there in a few words; the full sentence is in the list above the button and in the draft. A night shift appears on the date it starts, and says that it ends the next day.
- **Summary** for each person: their confirmed or waiting hours, their hours in draft, the “To review” marks (with **Mark as seen**) and, in a few words, what would prevent their drafts from being published, for example breaks and workload once all their drafts are published.
- **+ Add** in a cell opens that date's shifts for that person, with their availability, the places taken, the number of drafts already planned by others and what the workload limits would say. **Add as a draft** prepares the assignment; the window stays open so you can add, for example, a night shift as well. For someone who didn't say they were available at these hours, first tick **Add anyway: I know …**.
- **A draft** can be tapped or chosen with the keyboard: it opens the person's draft, shows what blocks it, lets you **Remove this draft** (after a confirmation: nothing was published or sent) and, for a draft “To review” or one that needs a confirmation, **Save the review** (ticking, if need be, the **Keep this draft: I know …** box).
- **View**: **The whole event** (the table) or **Per day** (the list of people for the chosen day). On a phone, the page always shows the list per day.
- On the **Assign by availability** page, **Add as a draft** prepares the same assignment for one particular shift.

A draft doesn't take any place, doesn't send any email and doesn't appear on the public page, in the sign-ups, in exports, in reminders or in statistics. A draft becomes “To review” when the shift changes (times, place, conditions) or when the person changes their availability for the hours that concern it (the shift's date, a time slot the day before that goes past midnight, the next day for a night shift): you have to read it again before publishing it, even if the new answer fits. An answer changed for another date doesn't affect it; but a draft confirmed despite the availability given then asks for a new confirmation, which only counts for the answer at that moment.

## Generate proposed assignments

“Proposed assignments” is a beta feature. From the **Draft assignments** page, **Generate a proposal** opens the **Proposed assignments** page: you choose the dates, the roles and the people, and an arrangement is proposed, then written to the draft assignments. Nothing is published and nobody is told: you review, lock or correct the drafts, then you publish yourself.

- **What is checked**: a person is only placed on a shift that's fully covered by the availability they gave (a date without an answer never counts as free), and always within the places, the minimum age, the reserved roles, the overlaps, a role's number of shifts per person and the break and workload protection. The protection has to be turned on and complete in the event's information; otherwise the button isn't available. Existing sign-ups and manual or locked drafts never move.
- **Dates and roles**: the dates and the roles (grouped by sector), then the people. A line says how many shifts and places there are to fill. People who haven't answered can be included, but aren't placed anywhere: the proposal can work with the answers received so far.
- **Hour target**: for each person included, in hours for the event (0 for no target). No target is filled in for you: applying the suggestion fills in 6 hours per date on which the person gave a free time, up to the event's maximum; you then adjust. If you start the calculation while some of the people included have no target, a single point to correct gives their number, with a button that applies the suggestion to them and only fills in the empty fields. Each person's workload is compared with their own target: someone aiming for 10 hours isn't put on the same level as someone aiming for 20. You can also give a **Preferred role** and a **Role to avoid**; these wishes come after all the rules.
- **Rotation, late night and reserve (optional)**, folded, with a summary of its settings (“No setting” otherwise): for each role, a **Rotation category** (roles with the same category name count together, and a role without a category is its own), **Late-night addition** for short shifts after an evening, and the **Reserve to keep per shift** for a back-up role on site. The two limits, **Days in a row on the same category, at most** and **Late-night additions per person, at most**, can be filled in with one button (2 days in a row and 2 late-night additions), or left empty.

**Generate a proposal** starts the calculation, which takes 30 seconds at most; **Stop the search** interrupts it. If the new proposal has to replace unlocked proposed drafts for the same dates, roles and people, a window says how many and asks you to confirm. The aims always come in this order: cover the shifts' minimums and the reserve you asked for, then the other places, then bring each person's workload closer to their target, then vary the activities, then the wishes. With the same choices and the same data, this calculation always gives the same proposal.

The result appears at the top of the page, above **New proposal** (the form, already filled in with the last proposal's choices; **Prepare a new proposal** takes you there). It starts with the places covered, for example “29 places covered out of 31”, then its state: **All places covered**, **Partial coverage** (some places are left without anyone, without proof that it couldn't be done better), **Full coverage impossible** (some places can't be taken by anyone, whatever the arrangement: it's the best possible result for these dates, roles and people, not an error), **Calculation stopped before the end**, **Calculation not started** (it waited too long for its turn) or **Calculation failed**. Then come the proposal's number and date, the assignments written, the **Places left empty** with the reason, the **Workload per person** (a table on a large screen, a list on a phone) and the **Proposed assignments**, each with the reason it was chosen. A calculation you stop doesn't write anything: **Use this partial result** writes it if you decide to; if the data has changed since the calculation, the window first suggests **Start the proposal again**, and you can still **Write anyway**. If the page loses track of the calculation (lost connection), it says so and suggests reloading.

Below a finished result, **Propose another arrangement** runs the calculation again for the same dates, roles and people and with the same settings as that proposal (not those of the form), to look for an arrangement different from all the previous proposals made with these choices. A confirmation window opens first when unlocked proposed drafts would be replaced; you can still see the current proposal in **Previous proposals**. The search only writes if it finds a different arrangement within the calculation time; otherwise, nothing is written and the page says so: “No other arrangement found with this data and these settings. Your drafts have not changed.” When no other arrangement can cover as many places, the page says so instead of showing the button.

**Previous proposals** lists the latest proposals, each with its number (“Proposal 3”), its date, its state, its places covered and what was written.

When it writes, everything is checked again with the data at that moment: an assignment that no longer fits (changed availability, a sign-up that came in meanwhile) is left out and pointed out. A new proposal only replaces the unlocked proposed drafts for its dates, roles and people. If the data changes later, the proposal is marked **Proposal out of date**; publication checks every rule in any case.

On the **Draft assignments** page, a draft that comes from a proposal is marked **Proposed**. When you open it, you can **Lock** it: a new proposal never replaces it, and the draft is marked **Locked** with a padlock. Saving the review of a proposed draft locks it too: the window says so next to the button.

## Publish the assignments

At the top of the **Draft assignments** page, **Publish the assignments** publishes all the drafts at once, after a confirmation. Everything is published, or nothing is: the list of points that prevent publication appears above the button, each with a link to the cell of the person and day concerned (for a shift that's too full, to the **Per day** view of its date, with the people who have a draft there). The confirmation says how many people have no email address: they don't receive anything, so tell them yourself. If the situation changes during the confirmation, nothing is published and the page says so above the button. What's checked, for all the drafts together: the shift's places (counting all the drafts), overlaps, roles reserved for some members, the minimum age, a role's number of shifts per person, break and workload protection over each person's whole programme, the confirmation for anyone who didn't say they were available, a shift that's cancelled or already over, and a person who's no longer an active member. A role “assigned by the organisation only” can be published.

Each published draft becomes a confirmed sign-up, marked **Published assignment** in the list of sign-ups. Each person with an email address gets a single email with all their shifts, as when you add someone by hand. After publication, **Publication done** gives the number of assignments published and of people, and leads to **See the sign-ups**. The event log notes the publication, each sign-up created and each confirmation given despite the availability.

## When availability changes after publication

Someone whose assignments have been published can correct their availability from their link, even after the deadline, until the end of the event's last shift. Their page tells them that the correction doesn't change or cancel their shifts. If collection is stopped, their link no longer works.

A correction never moves anyone or takes them off a shift. Their answer is marked “To review” on the **Availability** and **Draft assignments** pages, and the organisation's owners and organisers get an email, grouped over ten minutes per event, that says who made a correction and which shifts are now outside their availability. Sector leaders don't get it.

The link in the email opens **Draft assignments**: at the top are the shifts to review after a correction, each with a link to the cell concerned. In the cell, the shift is marked **To review: currently outside their corrected availability.**, and **See the sign-up** leads to the list of that shift's sign-ups for the person. **Mark as seen**, in the person's summary or on the **Availability** page (which also names the shifts concerned), removes the “To review” mark from their answer.

## What the person you ask sees

<!-- video: VOLUNTEER_EVENT_AVAILABILITY -->

The **Give my availability** link in the email opens the **My availability for** page, followed by the event's name, without creating an account. They see their own answers there, never other people's. A date without an answer is marked “(no answer)” below its title.

- For each date, they choose **Available at certain times** and give the start and end of each time slot (they can add another one or remove one), or **Not available**. An evening time slot can end the next morning: from 20:00 to 03:00, for example. A date left without a choice stays “no answer”. A button lets them use the times from the previous date.
- Below the dates, **I can't come at all**: **Not available during the whole event** ticks “Not available” for every date; they then have to save. A link at the top of the form goes straight there.
- As long as there are changes that haven't been saved, “Unsaved changes” appears near the button. Missing times are all pointed out at once, with a list of links to the fields to complete; two time slots that overlap are described in plain words below the one to shorten. Once it's saved, the page says so and until when the answers can still change.
- They can change their answers until the deadline given at the top of the page; after that, the page shows them without letting them change anything, with the organisation's address for a correction (the reply address in the [email settings](email-settings-and-tracking.md)), unless assignments have been published for them: they can then still correct them until the end of the event. If the deadline passes while they're filling in the page, it tells them that their last changes weren't saved and shows the answers received.
- A time that doesn't exist, or exists twice, on the night the clocks change is refused: they have to choose a time just before or after.
- The link is personal. It stops working if you stop collection or correct their email address; in that last case, a new link goes to the new address. A link that no longer works says so, with the organisation's name and the suggestion to reply to its email; too many attempts, a lost connection or a page that's unavailable for a moment each have their own message, with **Try again**.
