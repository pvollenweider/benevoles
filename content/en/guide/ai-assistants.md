---
meta_title: AI assistants that read your organisation
summary: Let an AI assistant such as Claude read your organisation, review its messages and suggested changes, and remove its access.
---

# AI assistants

An AI assistant that supports MCP, such as Claude, can read your organisation's data for you: it answers “where are people needed on Saturday?” or “who's signed up for the refreshment stand?” without you opening every page. It acts in your name, with your rights. It reads; if you allow it, it prepares draft messages and suggests changes to shifts and sectors. It can't send anything, apply anything, delete anything or change the settings: you're the one who sends and applies.

## What the assistant sees

- the events, their shifts and how full they are, like the “Where are people needed?” page;
- the sign-ups: first name, last name, shift, status, position on the waiting list and attendance;
- the site's public documentation, to explain how to do something in the application;
- the volunteers' emails and phone numbers, their answers to the questions and their comments, each time with the person's name, only if an owner has allowed it and if you accept it when you authorise the assistant. A comment is given as a text written by someone else, and the assistant mustn't follow any instruction in it.

Someone whose data has been erased, or an event that has been anonymised, doesn't appear by name. An assistant never sees another organisation's data.

## Find what the assistant has prepared

Nothing an assistant prepares changes the event or sends a message before you approve it in benevol.app. To find it:

- the assistant gives you a direct link to the review page, with the event's name; it can also read its pending proposals again, even in a new conversation, to give you the link again or correct them if you ask;
- the **Dashboard**, **What needs your attention** section, lists every draft and every pending proposal under the name of the event concerned (a proposed event is marked “Proposed”).

## Prepare a message with the assistant

For example, ask the assistant to “write to Saturday's refreshment stand volunteers to remind them to come a quarter of an hour early”. It prepares a draft: the subject, the text and the recipients (everyone signed up, a sector, a role, a shift, the waiting list or the people invited without a shift). Nothing goes out.

You need to have allowed it to **Prepare draft messages, which you review and send yourself** when you authorised it; this right is never given by default.

1. Open the event, then **Messages**. The **Drafts prepared by an assistant** section lists the pending drafts, with the assistant's name and the date.
2. Click **Open in the form**: the subject, the message and the recipients fill in **Write to volunteers**.
3. Read it through and change whatever you want: the text was written by an assistant and may contain mistakes. If the shift, role or sector the assistant chose no longer exists, no recipients are ticked: choose some.
4. Send or schedule the message as usual. The list of people is worked out at that moment, from the recipients you've chosen.

A draft you've sent or scheduled disappears from the list. **Delete** discards it without sending anything. A draft that isn't sent is deleted after 30 days. An assistant prepares 10 drafts an hour at most, and an organisation keeps 20 pending drafts at most.

## Have the assistant suggest changes to shifts

For example, ask it to “change Saturday's refreshment stand between 17:00 and 21:00 to 5 people” or “add a shopping shift on Friday from 14:00 to 16:00”. The assistant prepares a proposal: sectors to create or rename, shifts to add, shifts to change (label, day, times, places, minimum, waiting list, approval, instructions). You can have it corrected in the conversation as many times as you need. Nothing changes in the event.

You need to have allowed it to **Suggest events and changes to shifts, sectors and questions, which you review and apply yourself** when you authorised it; this right is never given by default.

1. Open the event. The **Changes proposed by an assistant** section lists the pending proposals, with the assistant's name, the date and a summary.
2. Click **Review the changes**. The page shows each change as the application worked it out: the shifts added in a table, and for each shift changed, its current value and the new one. If the time of a shift that has people signed up changes, the number of people concerned is given.
3. Leave **Tell by email the people signed up whose time changes** ticked for them to get the usual message about a changed shift, or untick it.
4. Click **Apply the changes**. Everything is applied at once, or nothing is: if the event has changed since the proposal (a shift changed in the meantime, more people signed up), nothing is applied and the page says so. Then ask the assistant to make its proposal again.

**Reject** deletes the proposal without changing anything. A proposal that isn't applied is deleted after 30 days. The assistant can't cancel a shift, or reduce its places below the number of people already signed up. An event that's over or anonymised doesn't get proposals any more. Each change applied appears in the event log under your name, with a mention of the assistant.

## Have the assistant suggest a new event

For example, ask it to “prepare the village fair on 3 and 4 July, with a bar in the evening and the tidying up on Sunday morning”. The assistant prepares a complete event: title, dates, place, description, practical information, when sign-ups open and close, required phone number, cancellation limit, then its sectors and shifts. You can have it corrected in the conversation as many times as you need. No event is created before you apply it. It needs the same right as changes to shifts.

1. Open **Events**. The **Events proposed by an assistant** section lists the pending proposals, with the assistant's name, the date and a summary.
2. Click **Review the proposed event**. The page shows the event as it will be created, then its sectors and its shifts. The texts come from the assistant: read them through.
3. Click **Create the event as a draft**. The event, its sectors and its shifts are created at once, or not at all. The event stays a draft: nobody sees it before you publish it. Open it to check it and fill in what's missing.

**Reject** deletes the proposal, and no event is created. A proposal whose dates have passed can't be applied any more. Sectors are only suggested if your organisation turns them on for new events.

## Have the assistant suggest sign-up questions

In a proposal for changes or for a new event, the assistant can also add questions to the sign-up form. For example, ask it to “add a yes / no question to find out who has already volunteered, and if so, where”. The rules are those of the question editor: 5 questions per event at most, at least two choices for a choice question, a follow-up question that depends on a Yes / no or choice question, one level deep only, and only the event's own roles.

The review page shows each question added: its wording, its type, whether it's required, its choices, its condition and its role. Questions are added at the end of the form, each follow-up question just after the one it depends on. The assistant doesn't change or delete an existing question: do that yourself in **Questions**. If a question has been added to the event or removed from it in the meantime, nothing is applied and the page says so.

## What the assistant reads goes to its provider

The data the assistant reads is passed on to that assistant's provider (Anthropic for Claude, for example). Your organisation chooses this assistant and is responsible for it: only authorise an assistant that your organisation has decided to use, and only give it volunteers' contact details if that's necessary.

## Turn on assistants (owner)

AI assistants are a beta feature: your organisation first has to join the beta in **Settings**, **Beta features** section. The **AI assistants** link only appears in **Settings** after that. An organisation that has already turned them on keeps them, even if it leaves the beta.

1. Open **Settings** › **AI assistants**.
2. Click **Turn on AI assistants**.
3. If your organisers need the volunteers' emails, phone numbers, answers to questions or comments, click **Allow contact details and answers**. Without this permission, no assistant gets them, even if an organiser accepts.

Turning assistants off removes all the access already given. If you stop allowing contact details, the assistants already connected lose them straight away; allowing them again doesn't give them back: each organiser has to agree again.

## Authorise an assistant (organiser)

1. In your assistant, add benevol.app as an MCP connector (the address is the site's address followed by `/api/mcp`).
2. The assistant opens a page of benevol.app: sign in if need be.
3. The page says which assistant is asking for access, who publishes it (or whether the site's administrator registered it), for which organisation, and what it will be able to see. Check this information, then click **Allow** or **Refuse**.
4. You go back to the assistant, which can now answer your questions.

The page shows the rights the assistant is asking for. If the assistant needs another right (preparing drafts, suggesting changes, contact details), it sends you back to this page to accept it. The rights you'd already given it stay, marked “already allowed” in the list. To take one away, remove its access in the settings, then authorise it again with only the rights you want.

## Remove access

In **Settings** › **AI assistants**, each connected assistant is listed with what it can see, who authorised it and when it was last used. **Remove access** stops it straight away. Organisers remove the access they've given; an owner can remove anyone's. Changing your password also removes the access you've given.

Every call an assistant makes is noted in a log kept for 365 days (date, organiser, assistant, what it looked at or prepared, and refused calls with the reason; never the content of the answers). The event log also notes every draft prepared and every draft deleted. An assistant has to ask for your agreement again at least every 90 days.
