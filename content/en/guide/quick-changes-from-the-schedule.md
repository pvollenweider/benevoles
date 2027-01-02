---
summary: Change a shift's places, times or status, duplicate it or delete it, all without leaving the schedule.
---

# Make quick changes from the schedule

<!-- video: SHIFT_TIMELINE_QUICK_ACTIONS -->

Click a bar on the shift schedule to open a small window where you can make changes without leaving the view:

![Window open on the Refreshment stand bar from 10:00 to 14:00 in the timeline: the Label, Places and Minimum fields, the “This day” and “The whole event” buttons to apply them to the role, the times with “Move”, the choice for sign-ups (Open, Full, Closed, Shift cancelled) and the number of existing sign-ups](/doc-img/en/admin-shift-quick-edit.png)

- **Label**, **Places** and **Minimum** (optional, see [Minimum number of people](set-up-the-shifts.md#minimum-number-of-people)): saved when you close the window; a minimum higher than the places isn't saved, and neither are the places;
- **Apply to the role**: copies this shift's places, minimum and label to the role's other shifts. **This day** applies them to the role's shifts on that day; **The whole event** to those of every day, after a confirmation that gives the number of shifts and days (“Apply to 12 shifts over 3 days?”). A sentence below the buttons says what will be applied. The label is only copied if you've changed it in this window and it isn't empty: otherwise each shift keeps its own. If you clear this shift's minimum, it's removed from the other shifts too; if this shift never had one, nothing changes for the others. A shift that already has more confirmed people than the places you ask for keeps enough places for them, and the result message counts it. Cancelled shifts don't change. If the role only has shifts on that day, there's a single button, **Apply to the whole role**;
- **Times**: change the start or the end, then **Move**; the volunteers signed up get an email if the times change;
- **Sign-ups**: **Open**, **Full**, **Closed** (the shift stays visible, nobody can sign up for it any more) or **Shift cancelled** (see below);
- **Duplicate**: creates a copy just after, of the same length, with all the shift's settings (places, minimum number of people, waiting list, minimum age, practical information) and no sign-ups; move it afterwards if need be;
- **See the sign-ups** (a link to the shift's sign-ups) and **Delete the shift**.

If you choose **Shift cancelled** on a shift that has people signed up, a confirmation opens first: how many people are signed up and whether they get an email, for example “3 people are signed up. They will get a cancellation email.” **Cancel the shift** cancels their sign-ups and the pending requests, and each of them gets a cancellation email (see [Reminders and shift changes](reminders.md#notifications-of-a-change)). Tick **Do not tell the people signed up** for a test shift, or for people who already know, by phone for example: the button becomes **Cancel without telling people** and no email goes out. The choice is noted in the event log. **Keep the shift** changes nothing. The shift then disappears from the schedule, as with **Delete the shift**; if it was the last shift of a published event, the event goes back to being a draft. If nobody is signed up, the shift is cancelled straight away.
