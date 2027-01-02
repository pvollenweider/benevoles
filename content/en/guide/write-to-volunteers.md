---
summary: Email the people signed up for an event, a role or a shift, with templates or the library, and find past messages.
meta_title: Write to an event's volunteers
---

# Write to volunteers

[Watch the tutorial on targeted messages](/en/videos/TARGETED_MESSAGES).

From the event's **Messages** tab (**Events**, then the event, then **Messages**), **Write to volunteers** section, or from the sign-ups (the button keeps the role or shift you've filtered on).

![“Write to volunteers” page: a choice of recipients (everyone signed up, a role, a shift, the waiting list, the people invited without a shift) with the number of people, a choice of template, then the subject and the message](/doc-img/en/admin-message.png)

A simple email, to the people it's useful to:

- **all the volunteers signed up** for the event;
- **the volunteers of a sector**, in an event organised by sector (see [Manage roles](manage-roles.md#sort-roles-by-sector)): choose the sector, or “Other roles” for the roles without a sector. The message goes to the confirmed volunteers of the sector's roles at the time it's sent: a role moved in the meantime follows its new sector. Each person gets it once, with their shifts in that sector. A message scheduled for a sector that's been archived in the meantime isn't sent;
- **the volunteers of a role**;
- **the volunteers of a shift**;
- **the people on the waiting list** (waiting, or with an offered place);
- **the people invited without a confirmed shift**: members invited to the event who have no confirmed sign-up yet, including those who are only on the waiting list (the counter says so), but not the people who said they aren't available (their number is given too). Their email contains their invitation link, **Choose my shifts**. The recipients are worked out again when the message is sent.

If some recipients have an address to check (an earlier message to them was permanently refused), the preview and the confirmation say so, with how many there are. It's a warning, and you can still send: the address may have been fixed on the recipient's side since then.

You enter a subject and a plain text message (line breaks are kept). For urgent information, tick **Also send a notification (phone or computer)**: recipients who have turned notifications on get it on top of the email, which goes to everyone in any case. The form says how many devices are subscribed among the recipients, and the preview and the confirmation both repeat it. The notification shows the subject and the first line of the message, and opens the volunteer's **My sign-ups** page (the sign-up page for the waiting list). Its result is shown separately from the emails' in the messages sent; a device that no longer exists is removed. The number of recipients appears as soon as you choose them; **Preview and send** shows the email as it will be received, then asks you to confirm with the number of people. Each person gets a single email, with the shifts it concerns and the **My sign-ups** button to their link for all their sign-ups with the organisation; the message is noted in the event log. To send it later, see [Schedule a message](#schedule-a-message). There's no HTML editor and there are no saved groups: to remind invited members who haven't answered, see [Remind the people who haven't answered](invite-members.md#remind-the-people-who-haven-t-answered).

When you write to a lot of people, the emails go out in waves: the first ones straight away, the next ones in the following minutes, a little later for a very long list. That's normal, and there's nothing for you to do: no email fails because of this wait. In the meantime, the [messages sent](#messages-sent) count them as “pending”.

## Schedule a message

For a message to go out on a precise date and time, for example a reminder on the morning of a planning meeting, choose **Schedule it** under **When should it be sent?**, then the sending date and time. The time is in the organisation's time zone, shown next to the field (see [Time zone](customise-your-organisation.md#time-zone)). A date or time in the past is refused, and you can schedule a message up to a year ahead. It usually goes out within 5 minutes of the time you chose; with a lot of recipients, its emails then go out in waves, as they do when you send straight away.

You choose the recipients as for a message sent straight away, with the optional notification. **Preview and schedule** shows the email, then the confirmation repeats the date, the time and the number of recipients at that moment. That number is worked out again when the message is sent: someone who signs up by then gets it too, someone who withdraws doesn't, and the variables are replaced at that time. The message only goes out once.

The message isn't sent if the event is archived at the planned time, if the chosen shift has been deleted or cancelled, or if there's nobody left among the recipients; the reason is shown in the list. Scheduling, cancelling and sending are all noted in the event log. An archived event doesn't offer scheduling.

## Scheduled messages

In the **Messages** tab, above the messages sent, **Scheduled messages** lists the messages to come, the nearest first, with the planned date and time, who scheduled it, the recipients chosen and the text. **Cancel the message** cancels it once you confirm, as long as it hasn't gone out; it's still listed as cancelled, with the date and the person who cancelled it. Once it's gone, it joins the messages sent, with the time it was scheduled for.

## Group messages

In the **Messages** tab, between the scheduled messages and the messages sent, **Group messages** lists everything sent to several people from the event, from the most recent to the oldest: invitations, reminder to those invited who haven't answered, reminder to those signed up, message to volunteers, scheduled message, shifts to fill, availability request and reminder. For each one: the date and time, who sent it (who scheduled it, for a scheduled message), the number of recipients and the delivery written out in full, updated at each visit (sent, pending, failed, cancelled).

When the sending limit has held some of the emails back, a sentence says so, for example “1 email waited a minute before leaving, because of the sending limit.” or, while they're still waiting, how many will leave as soon as the limit allows. It isn't an error: these emails leave by themselves.

**See the emails of this message** opens the [emails sent](email-settings-and-tracking.md#emails-sent) for that message only, with their status and, for a failure, its cause and the **Send again** button; the link is only shown while some of its emails are still in that list (an email that has gone leaves it the following night, a failed one after 30 days). For a message, **See the message** takes you to its text, in the messages sent. The recipients are never listed, only their number, and neither the addresses nor the text are kept with it: a group message is kept for three years, then deleted, and it's also deleted with the event. Each group message also appears in the [organisation activity log](organisation-activity-log.md).

## Message templates

<!-- video: MESSAGE_TEMPLATES -->

**Settings**, then **Message templates**, or the **manage the message templates** link below “Write to volunteers”, in the **Messages** tab: save the messages you send often (practical information, joining instructions, thank-yous), up to 100 per organisation, with a name, a category, a subject and a text.

**Add templates** opens the library: 50 texts ready to use, grouped by topic (recruiting, welcome, practical information, clothing, rules, schedule, weather, on the day, resources, afterwards, regular activities). For each one, you can see the email as the volunteer will receive it, with an example first name, event, role and shift. **Add to my templates** copies it into your templates; nothing is added before you click. A text you've already copied shows **Already in my templates** (it's recognised by its name). You change the category in the template, which you edit like the others.

The library's texts contain **[to fill in: …]** marks (place, time, contact, parking…): replace them with your own information. As long as a `[to fill in]` mark remains in the subject or the message, sending is refused and the field concerned is flagged, as with an unknown variable. The library never makes up any details about your event; its texts speak to volunteers in a friendly tone, without jargon.

In “Write to volunteers”, **Start from a template** is grouped by category; when the list is long, **Search for a template** filters by name, subject or category. Your choice fills in the subject and the message, which you can change as you like before sending. Variables, replaced for each recipient: `{first name}`, `{event}`, `{role}` (recipients “the volunteers of a role” or “of a shift”) and `{shift}` (recipients “the volunteers of a shift”); to write a brace, type it twice (`{{`). A variable that's unknown or doesn't suit the recipients is flagged and blocks sending: it's never sent as it is. The “My sign-ups” link (all their sign-ups with the organisation) and the volunteer's shifts are added to the email automatically: don't copy them into the message. Templates belong to the organisation (all its events) and appear in the activity log.

## Messages sent

At the bottom of the **Messages** tab, every message already sent for the event (including the shifts suggested from “Find volunteers”), from the most recent to the oldest, with the date and time, who wrote it, the subject, the recipients chosen, how many there were and the delivery written out in full (sent, failed, pending). **See the text sent** shows the message. When some emails have failed, a button sends the failed emails again, and only those; a second click doesn't send any more. The recipients aren't listed, only their number. Automatic emails (confirmations, reminders) aren't there: see [Email settings and tracking](email-settings-and-tracking.md#emails-sent). Messages, and scheduled messages that were cancelled or not sent, are kept for 12 months, then deleted; they're also deleted with the event.

## Manual reminder

In the **Messages** tab, **Reminders** section, below the box about automatic reminders, the **Send the reminder** button lets you send a reminder by email to **all the volunteers signed up** for the event.

Before you send it, you can write a message in the “Reminder message” section (the event's **Settings** tab). This message will appear in the email, with the summary of each volunteer's shifts.

With a lot of people signed up, the reminder's emails go out in waves, like a message to volunteers: the first ones straight away, the next ones in the following minutes, without any of them failing because of it. The result shown counts the reminders on their way, and each one appears in the [emails sent](email-settings-and-tracking.md#emails-sent). Sending a second one less than 5 minutes after the first, or while some of the previous one's emails are still waiting their turn, is refused, with a sentence that explains why: a double click never sends the reminder twice.

Automatic reminders (2 days before, the day before, on the day) go out without you doing anything: see [Reminders and shift changes](reminders.md). For a reminder on a precise date and time, write it in **Write to volunteers** and [schedule it](#schedule-a-message).
