---
summary: Add up to 5 questions to the sign-up form, then count the answers so you can order T-shirts, meals or anything else.
---

# Questions for volunteers

<!-- video: EVENT_QUESTIONS -->

**Events**, then the event, then the **Settings** tab, and **Questions** among its pages.

![An event's questions page: “T-shirt size” (single choice from S to XL, required), “Diet” and “Driving licence” (short text), each with its number of answers and the Move up, Move down, Edit and Remove actions, then the start of the summary of answers](/doc-img/en/admin-questions.png)

Up to 5 questions added to the sign-up form, when the event needs one more piece of information: T-shirt size, driving licence, diet, experience, transport. Types: **short text**, **yes / no**, **single choice**, **multiple choice** (one choice per line, at least two) or **number**, required or optional. Change the order with **Move up** and **Move down**.

Each volunteer answers once for the event. If they sign up again from their invitation (or when they sign up for the very first time), their new answer replaces the old one, and an optional question left empty erases the old answer. From the public form without an invitation, nothing proves who typed the email address: only missing answers are added, and existing answers are never replaced. The server checks the answers (if a required answer is missing or a choice is unknown, the sign-up is refused, with the reason). The answers appear below each sign-up, in the attendance sheet (CSV, one column per question) and in the event archive, and the summary shown before sending lists them under “Shared with”, followed by the name of your association. Each volunteer sees theirs again on their **My sign-ups** page, below their shifts, and can change them as long as they can still cancel one of their shifts themselves (until the shift starts, or until the event's cancellation limit); after that, they write to you. A required question can't be left empty there. Each change is recorded in the event log (the question, the old and the new answer) and you're told by email, grouped like cancellations: a single email for changes made within a few minutes, with each volunteer's final answer. This email follows the “Tell the organisers about each sign-up” setting (see [Email settings and tracking](email-settings-and-tracking.md)).

## Number questions

The **Number** type asks for a whole number, for example “How many people are coming to the meal with you?”: the summary adds up the answers. Under **Accepted values**, the **Minimum** and the **Maximum** are optional: without a minimum, answers start at 0; without a maximum, there's no limit. Negative numbers and decimals aren't accepted. The volunteer sees the accepted range below the field (for example, a whole number from 1 to 10), and their phone shows the number keypad. An answer outside the range is refused, with the reason, both when signing up and on their **My sign-ups** page.

When a number question already has answers, its limits can change as long as they still accept the numbers already given: if a volunteer answered 7, the maximum can't go below 7.

## Ask a question to some roles only

A question may only concern some teams, for example “Have you ever worked a till?” for the Bar. In **Edit** (or when you add it), under **Who should be asked this question?**, choose **Some roles only**, then tick one or more of the event's roles under **Roles to ask it to**. By default, **All volunteers**.

- On the form, the question only appears to volunteers who choose at least one shift of one of these roles. If the volunteer goes back and changes their shifts, it appears or disappears accordingly. When it's hidden, it's never required, even with **Answer required** ticked, and an answer sent for it is ignored.
- The server checks the same rule, based on the shifts of the sign-up. From their **My sign-ups** page, or when they sign up for more shifts from there, the volunteer answers the questions for the roles of all their current shifts (confirmed, on the waiting list or waiting for approval).
- If the volunteer leaves the last shift concerned, their answer stays saved, visible in the sign-ups and the exports, but the question is no longer required for them. Their **My sign-ups** page shows it separately, without letting them change it, under “Answers kept for your previous roles”; they can change it again if they take a shift of that role once more.
- In the list, the question shows its roles (“Asked only to: Bar”).
- A follow-up question is asked to the same volunteers as its question: it has no setting of its own. If it stops being a follow-up question, it keeps the roles of the question it depended on.
- Renaming a role renames it in the questions that mention it. Deleting a role removes it from their roles: a question that only had that role is then asked to nobody (the editor says so), never to everyone. Answers already given stay with the question.
- A copy of the event keeps each question's roles, even if the copy doesn't keep their shifts: the question will be asked as soon as there are shifts for those roles.

This setting is independent of the **Role concerned** below, which only decides who is told when an answer changes.

## Link a question to a role

A question may concern a team rather than the organisation, for example “Are you joining us for the free evening meal?” for the Kitchen team. In **Edit**, choose its **Role concerned** (“None” by default). When a volunteer then changes their answer from their **My sign-ups** page, the email goes to that role's [sector leaders](sector-leaders.md) instead of you: they see the volunteer's name, the question, the old and the new answer, with the link to their leader page. If the role has no leader, you're still the one who's told, as for a question without a role: no change gets lost. In the list, the role is shown next to the question (“Role: Kitchen”), and the drop-down list points out the roles without a leader. Changes are still recorded in the event log, like the others.

Linking a question to a role doesn't change the form: to choose who it's asked to, use **Who should be asked this question?** (see above). If you rename the role, the question follows; if you delete the role, the question is no longer linked to it, and its changes go back to the organisers. Only roles that have shifts are offered.

A question that already has answers keeps its type, and choices already made can't be removed (create a new question if need be). If you **Remove** a question that has answers, it leaves the form, but its answers stay in the sign-ups and the exports until the event is deleted; without answers, it's simply deleted. A copy of the event keeps the questions (without the answers) along with the settings, including their type and limits; a question linked to a role stays linked if the copy keeps that role's shifts.

## Follow-up questions

A question can be asked only after a certain answer to another question, for example “Are you eating with us on Friday evening?”, then, only if the answer is “Yes”, “How many people?”. In **Edit** (or when you add it), choose the question under **Show only if…**, then, under **Answers that show this question**, tick the answer or answers that make it appear. By default, **Always (no condition)**.

- Only a **yes / no**, **single choice** or **multiple choice** question of the same event can show a follow-up question. For a multiple choice, it's enough for the volunteer to have ticked one of the chosen answers.
- One level only: a follow-up question can't have a follow-up question of its own, and a question that has one can't depend on another.
- On the form, the follow-up question appears just after its question, slightly indented, as soon as the answer matches; otherwise it stays hidden and isn't required, even with **Answer required** ticked.
- If the volunteer later changes their answer, from their **My sign-ups** page or by signing up for more shifts, and the follow-up question no longer applies, their answer to the follow-up question is erased. This change is noted in the log and reported like other changes to answers.
- In the list, the follow-up question is placed below its question, with its condition. **Move up** and **Move down** move a question together with its follow-up questions; a follow-up question only moves among those of the same question.
- If you **Remove** a question, its follow-up questions are removed too (their answers stay in the exports, like the question's own).
- As long as a question has a follow-up question, it stays a yes / no or choice question and keeps the answers that show it. A follow-up question that already has answers keeps its question: you can only add answers that show it, or ask it without a condition.
- Follow-up questions count towards the limit of 5 questions. A copy of the event keeps them with their condition.

Ask only for what you need: the form stays short, and the answers are kept and deleted with the event.

## Reserve a role based on an answer

A **choice** question (yes / no, single choice or multiple choice) asked to **all volunteers** can be used as a condition for taking a role, from the **Access** editor in **Manage roles** (see [Manage roles](manage-roles.md)). Choose the question and the accepted answers; the shift then shows “Answer needed: the question, the answer”, stays visible and can still be selected, and the sign-up checks the volunteer's saved answer. A question for some roles only, or a follow-up question, can't be used as a condition, because the volunteer wouldn't necessarily see it before choosing the role.

As long as a role depends on a question, that question can't be deleted, become free text, be limited to some roles or become a follow-up question, or lose a choice that the role still accepts: the editor refuses, with a message that names the role. Its wording can change, and the shift's label follows. A copy of the event carries the condition over to the copy of the question.

## Summary of answers

Below the list of questions, **Summary of answers** counts the answers, for example to know how many T-shirts of each size to order. One table per question:

- **single choice** and **multiple choice**: the number of volunteers per choice, in the question's order, then **No answer**. With a multiple choice, each person can tick several choices: the total may be higher than the number of volunteers;
- **yes / no**: both totals, then **No answer**;
- **number**: the **Total** (the sum of the numbers given), the **Number of answers**, then **No answer**. Volunteers who are waiting have their own total, in the **Waiting** column;
- **short text**: answers grouped without regard to capitals, accents or surrounding spaces (“Végétarien” and “vegetarien” count together, under the spelling used most), the most frequent first, then **No answer**.

A question asked to some roles only counts just the volunteers signed up for one of those roles, as confirmed or waiting based on those sign-ups: its caption names the roles and gives the number of volunteers concerned, and the CSV file adds the roles to its wording. The answer kept for a volunteer who has left those roles doesn't count.

A follow-up question has its table just after its question's. It only counts the volunteers it was asked to (those whose answer shows it): its caption gives how many, and **No answer** doesn't include those who answered “No”. In the CSV file, its condition follows its wording.

Who's counted: each volunteer with at least one confirmed shift in the event, once only, however many shifts they have. Volunteers without a confirmed shift but on the waiting list, with an offered place or a request to approve, are counted separately, in the **Waiting** column: a margin for your order. Cancelled or refused sign-ups don't count, even if the answer is still saved. A choice removed from the question after someone picked it is still counted, after the current choices, marked “(choice removed)”. Removed questions don't appear.

The **As of** line gives the date and time of the calculation, in the organisation's time zone: sign-ups keep moving until you order. **Download the summary (CSV)** gives you a file (question, answer, confirmed, waiting) to send as it is to a supplier, without names or contact details; **Print the summary** opens the same summary in black and white, which is also available in the [documents to print](printed-documents-badges-and-summary.md).
