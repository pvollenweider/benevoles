# Accessibility

benevol.app aims for level **AA of WCAG 2.2**. This page says what has been checked, how, and what has not been checked yet.

Statement drawn up on 5 October 2026, updated on 13 December 2026, based on a self-assessment on the same date. This is a translation: if the two differ, the [French statement](/accessibilite) prevails.

## Scope

The home page of benevol.app, the public page of the events hosted on benevol.app and their sign-up form, the volunteers' **My sign-ups** page and the sector leaders' page, the organisers' space, and the documentation pages. Content written by organisers and external services (OpenStreetMap maps) are not part of it.

Technologies used: HTML, CSS, JavaScript, WAI-ARIA.

## Conformance status

**Partially conformant, by self-assessment.** Conformance has not been assessed criterion by criterion, and no independent audit has been carried out: we therefore do not claim full conformance.

## What is checked, and how

- **Automated tests**: the axe-core tool (WCAG 2.0 to 2.2 rules, levels A and AA) analyses the home page of benevol.app, including the opened answers of its frequently asked questions, the content pages (features, documentation index, volunteer's guide, this page, privacy policy), an event's page and its sign-up form, the volunteers' **My sign-ups** page (including the open confirmation of a cancellation), the administration sign-in, the list of events, an event's page in the administration and its pages for shifts, missing people, sign-ups, invitations, messages, review and publication, the day of the event, sharing, information and questions, the dashboard, the members, the team settings, an event's documents and the operator's space. They run on Chromium at desktop size; this page, the index and a few pages of the documentation, the video library, a video page, the legal pages and other content pages are also analysed in the dark theme, at 320 pixels wide. Every change to the code is tested this way, and the test fails if the tool reports a serious or critical defect. Such tests see only part of the possible problems.
- **Roles, names and states**: for choosing shifts on an event's page, the account menu of the administration, the choice between timeline and list, and adding a sign-up by hand with its error message, the automated tests also check what is passed on to assistive technologies: the role and name of each element, and its states (selected, open, in error, disabled). A **virtual screen reader** (a simulation, neither VoiceOver nor NVDA) also checks the phrases announced on a few paths: the result of saving, a field error, the number of sign-ups after filtering, and a link read out of context. This is a check of the code, not a test with a screen reader.
- **Touch on a phone**: the account menu of the administration (opening the menu, “My account”, “Sign out”, closing it by touching elsewhere), choosing a shift on an event's page, cancelling a shift on the **My sign-ups** page and deleting a shift in the administration, from the timeline and from the list, are also tested automatically by touch, with Safari's engine and a simulated iPhone screen; this is not a test on a real phone, nor with VoiceOver.
- **Review of every interface change**: every change to the screens goes through a dedicated accessibility review (structure, accessible names, keyboard, focus, announcements, contrast, labels); its blocking remarks are fixed before publication.
- **Keyboard**: the paths below are designed to be used with the keyboard alone, with a skip link (“Skip to content”) on an event's page, the legal documents, the documentation pages and those of the administration, and a visible focus. In an event's schedule, each day is a single Tab stop: the arrow keys move from one shift to the next, including those that cannot be chosen, and each says why. A complete, dated manual check of these paths has yet to be done.

Paths concerned: discovering an event; choosing one's shifts; filling in and sending the sign-up; opening one's **My sign-ups** page, cancelling a shift, leaving a waiting list or withdrawing a request; accepting a place from the waiting list; signing in to the administration; creating an event, adding shifts, following sign-ups, checking people in on the day and writing to volunteers.

## Not checked yet

- No complete test with a screen reader (NVDA, JAWS, VoiceOver) has been carried out on these paths yet.
- No audit has been carried out by an independent body.
- Some screens are not analysed automatically yet: the sector leader's page, confirming a sign-up and accepting a place from the waiting list (only their message asking to try again in an hour, shown when too many links have been opened from the same network, is analysed, like that of the “I can't make it” page), and the terms of use; in the administration, the logs, the email settings, the message templates, the pages for dated availability and draft assignments (in beta) and some of the windows that open over the page.
- The sign-up form, mostly used on phones, is analysed only at desktop size.

## Known limits

- A day's **schedule** is shown by default as a **timeline** as soon as the screen is wide enough for it, even if the day is long: on a phone held upright, it is the **list** when the timeline would not be readable, and on a wider screen (phone turned sideways, tablet, zoomed computer) the timeline may need **scrolling sideways** to see every time. A season of repeating shifts of 28 days or more always appears as a **list**, whatever the screen. For its event, the organisation can choose automatic, timeline or list; the timeline default imposes the timeline on every screen, including on a phone, where it sometimes has to be scrolled sideways, which is a known limit. The choice between timeline and list, above the schedule, is remembered on the device and overrides these defaults.
- The **schedule**, **sheets** and **badges** to print are HTML pages, analysed by the automated tests like the rest of the site: opened in the browser, they are the accessible version of these documents. A PDF saved from the browser is tagged for screen readers only if the browser does so. Attendance can also be exported as CSV.
- On a very compressed **timeline**, a bar that is too narrow shows only its start time, whereas its name for screen readers and voice control gives the whole time range: saying the start time is enough to reach it by voice.
- On the **My sign-ups** page, the part for swapping a shift does not update by itself when the other person answers or the organisation approves: the page must be reloaded. Each action says its result, and the email received confirms it.
- On a **browser that is too old** (for example an iPhone that no longer receives updates), the forms and the choice of shifts do not work. On the request for a space and on an event's sign-up page, a message says so and suggests using another device.
- With the **browser's automatic translation**, pages remain usable, but a text that changes during use may stay in its previous state until the browser translates it again; reloading the page brings it up to date.
- On the **timeline**, a role name that is too long is cut after two lines in the left column; the **list** view shows it in full.
- The link to **see the place on a map** opens OpenStreetMap, an external service whose accessibility we do not control.
- Content written by organisers (messages, information pages, instructions) depends on how they write it.
- In the **super administrator's profile** and in the organisation's **hourly rate** setting, a field's error message may still be announced twice by a screen reader.
- **Sign-up shown on an association's website** also depends on that website: the code provided gives the frame a title (“Inscription bénévoles –” followed by the name of the event), which the association can change or remove. Without automatic height adjustment, the page scrolls inside a frame that is itself inside a scrolling page. Reminders by notification are not offered in this frame: they remain available from the **My sign-ups** page.
- The documentation **videos** are narrated and filmed in French. They have English subtitles, where the buttons have their English names, and an English transcript, but no separate audio description: the narration explains what is done on screen, without guaranteeing that it describes every purely visual piece of information (colour, position, a state shown without being named). The text of each page describes the same steps.

## Reporting a problem

If something prevents you from signing up or managing an event, write to [contact@benevol.app](mailto:contact@benevol.app), saying which page and what is blocking you. We will answer and, if needed, find another way to give you the information. If our answer does not satisfy you, you can write to us again at the same address; this service has no complaints procedure of its own.
