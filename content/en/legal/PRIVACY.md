# Privacy policy

Last updated: 2 January 2027. This is a translation: if the two differ, the [French text](/legal/privacy) prevails.

This policy describes how **benevol.app**, published by **Philippe Vollenweider**, a private individual (“we”), collects, uses and protects personal data as part of its volunteer management Service.

## 1. Who processes what?

benevol.app is both a controller and a processor, depending on the data:

- **Data of the Organisations' organisers** (name, email, password): benevol.app is the **controller**.
- **Volunteers' data** (name, email, availability, attendance): the Organisation is the **controller**; benevol.app is a **processor** acting on the Organisation's instructions.
- **Server logs** (anyone who visits the site): benevol.app is the **controller**.

## 2. Data we process as a controller

### 2.1 Organisers

- **Name and email address**
  - Purpose: creating and managing the account.
  - Legal basis: performance of the contract.
  - Kept: for the life of the account; erased with an Organisation deactivated by the operator of the service, at the daily cleanup that follows {{deactivatedOrganization}} days without any change to the Organisation (not in the case of a suspension or of a deactivation for inactivity).
- **Password (hashed with bcrypt)**
  - Purpose: authentication.
  - Legal basis: performance of the contract.
  - Kept: for the life of the account.

Sign-ins to your account also appear in the [server logs](#2-3-visitors-to-the-site-server-logs) (section 2.3).

A **front desk access** is an account that an owner creates for someone outside the team, limited to one event. It contains their name, email address and a password, as well as the event they have access to. It is erased {{frontDeskAccount}} days after the end of their last access, or with the Organisation.

### 2.2 Requests for a space and prevention of abuse

- **Request for a space**: name of the association, its description and what it needs, your name and email address and, if you answer, how you heard about the site
  - Purpose: checking the address, creating the space and its account, examining the request before activating the space; the optional answer tells us how associations discover the service (totals per answer, without tracking).
  - Legal basis: steps taken at your request before entering into a contract.
  - Kept: {{signupRequest}} days after the request, confirmed or not; the description and the optional answer then stay on the space's record, visible only to the operator, and follow the Organisation.
- **Block list**: blocked email address or domain name, or fingerprint of an IP address (never the address in plain text), with the reason and the expiry date
  - Purpose: preventing abusive requests (spam, impersonation).
  - Legal basis: legitimate interest.
  - Kept: until the entry is withdrawn or expires; an IP address is always blocked for a limited time ({{IP_MAX_DAYS}} days at most).
- **IP address of the request**
  - Purpose: limiting the number of requests per address.
  - Legal basis: legitimate interest.
  - Kept: one hour (the duration of the limit), then erased by the daily cleanup.

A request that is blocked or sent too quickly receives the same answer as the others, and nothing is stored. The confirmation email repeats none of the text typed in the form.

### 2.3 Visitors to the site: server logs

For any visit to the site, whether or not you have an account, benevol.app is the controller of its server's logs.

- **Data**: date and time, IP address, page requested, browser and operating system stated by your device. Personal sign-up and invitation links are never written there.
- **Purpose**: security, detection of abuse and correction of errors.
- **Legal basis**: legitimate interest.
- **Kept**: {{accessLogs}} days. The full IP address and the browser are kept for {{accessLogFullIp}} days; after that, the address is shortened (without its last number for an IPv4 address, reduced to its first three groups for an IPv6 address) and the browser is removed.
- **Analysis**: we may analyse these logs to learn about the site's traffic, errors and performance, within the same periods, on the same legal basis, without cookies and without individual profiles.

### 2.4 Cookies and local storage

We use a session cookie (NextAuth) that is strictly necessary for authentication. No tracking, analytics or advertising cookie is set.

When you change language, the `locale` cookie keeps your choice for one year. If you open an association's page from a link in another language, it keeps that language until you close the browser. It contains nothing else.

The public interface (volunteers' forms) uses the browser's `localStorage` to remember a local session temporarily (without an account), as well as the first name, last name, email and phone number of the last sign-up, so that they need not be typed again for another event. This data stays on the user's device; the person can erase it with “That's not me, clear them” or “Leave this session”.

## 3. Data we process as a processor

The data that Organisations collect about their volunteers (name, email, availability, attendance, any notes) is processed exclusively on behalf of the Organisation concerned.

**Names visible between the volunteers of an event.** On the instructions of the Organisation, which sets it event by event (on by default for its new events, can be turned off at any time, with a default value it chooses in its settings), two categories of people can see on the event's page, shift by shift, the first name and the initial of the last name (for example “Aline M.”) of the event's confirmed volunteers, until the end of the event: volunteers who have a confirmed place there, through their personal link, and members whom the Organisation has invited by email to sign up, through the link in their invitation, before they sign up. Nobody else: neither a visitor without a link, nor a group link, nor the page embedded in another site, nor search engines. Only the names of people who have agreed are shown: an optional box on the sign-up form, to be confirmed from the “My sign-ups” page when nothing proves that the address is theirs. No name is shown without this choice, nor that of a person under 18 whose date of birth is known. A person who agreed before invited members could see it is shown only to confirmed volunteers, until they have accepted the new text from their “My sign-ups” page. For each shift, these people also see the number of other volunteers whose place is confirmed and whose name stays hidden, including minors and people whose record has been erased: a number only, which says neither who nor why. Anyone can hide their name at any time from their “My sign-ups” page, without effect on their sign-up. Each volunteer's choice is kept with the event, with the version of the text accepted (see [data retention](#7-data-retention)). The Organisation informs its volunteers of this processing, can turn it off for an event, and remains responsible for it.

**Dated availability.** For an event where it turns this on, the Organisation can ask members, through a personal link sent by email, to give the times they are free for each date (for example “from 20:00 to 03:00 the next day”) or to say that they are not available. Only the Organisation's organisers see these answers, never the other volunteers nor a public page. They are erased with the member's personal data if the member asks for it, and with the event's data {{PAST_EVENT_RETENTION_YEARS}} years after it ends (see [data retention](#7-data-retention)); they are never copied with the event. The link stops working when the Organisation stops collecting. The Organisation can also prepare draft assignments there (one person on one shift), seen only by its organisers until they are published, then kept as a record of the publication; they are erased in the same cases. A person whose assignments have been published can still correct their availability until the end of the event; the organisers are told by email, without the details of the times. The Organisation can also ask for a proposed assignment of shifts: from availability, ages, tags, assignments already planned, workload limits and a target number of hours per person that it sets, a calculation proposes draft assignments, which are never published without an organiser. The data read for the calculation, its result and its explanations remain visible only to the organisers and are erased in the same cases.

As a processor, we undertake to:

- process this data only on documented instructions from the Organisation;
- not sell, rent or share it with unauthorised third parties;
- keep the data of Organisations strictly separate (multi-tenant isolation);
- notify the Organisation without undue delay of any data breach that concerns it;
- delete or return the data at the Organisation's request at the end of the contract.

**Organisations alone remain responsible** for informing volunteers about the processing of their data, for the applicable legal basis and for compliance with the GDPR or any applicable national regulation.

These commitments are set out in the [data processing agreement (art. 28 GDPR and art. 9 nFADP)](/en/legal/data-processing), which applies to every Organisation using the Service.

## 4. Transfers and sub-processors

The data is hosted on servers located in the **European Union (France)**, with the exception of the off-site backup copy described below. We use the following technical sub-processors:

- **Hosting and database**: Kimsufi / OVH (France), which hosts the application and the self-hosted PostgreSQL database.
- **Transactional email service**: Gandi (France), which sends the notifications.
- **Technical error tracking**: Sentry (European Union region, Germany), which receives the application's error reports (error message, page concerned without its access tokens, type of browser) and, for some sessions, a recording of browsing activity in which text and media are masked. No cookie and no request header is transmitted.
- **Off-site backup copy**: Infomaniak (Swiss Backup service, stored in Switzerland) receives a copy of the database every night. This copy is encrypted on our server before it is sent. Infomaniak does not have the key. Until 5 October 2026, this copy went to Dropbox (stored in the United States), encrypted in the same way. Dropbox no longer receives any copy, and the old copies there are being deleted.

The hosting provider, the email service and the error tracking service are bound by a data processing agreement that meets the requirements of the GDPR. Infomaniak's processing agreement for Swiss Backup is being checked. Until they are deleted, the old copies on Dropbox are held in a personal account, without a specific processing agreement; transfers to the United States rely on the safeguards that Dropbox states it applies (standard contractual clauses, Data Privacy Framework).

The [list of sub-processors](/en/legal/sub-processors) states, for each of them, the data concerned, the location and the safeguards in place. Any addition or replacement is announced to the Organisations in advance, as provided for in the data processing agreement.

The service status page (statut.benevol.app) is hosted by GitHub. It contains no data about Organisations, volunteers or members; GitHub sees the IP address of the people who open it.

An Organisation can turn on access for AI assistants (for example Claude). An organiser then authorises an assistant of their choice to read the Organisation's data on their behalf: events, shifts, sign-ups and attendance, and volunteers' contact details, answers and comments only if an owner of the Organisation has allowed it. This data is transmitted to the assistant's provider, which the Organisation chooses and answers for: it is not a sub-processor of the Service. Access is off by default and can be withdrawn at any time in the Organisation's settings. With the corresponding permissions, the assistant can also prepare draft messages and propose changes to an event: they are kept for {{mcpChangeProposal}} days at most, and nothing is sent or changed until an organiser has read and approved them personally. Each call is recorded in a log, kept for {{mcpAccessLog}} days, without the content of the answers.

## 5. Security

We apply the following technical and organisational measures:

- Encrypted communications (HTTPS/TLS);
- Hashed passwords (bcrypt, cost factor 12);
- Isolation of data between Organisations (strict multi-tenancy);
- Single-use password reset tokens, which expire after 1 hour;
- Mandatory two-factor authentication for the accounts of the operator of the service, which have access to all Organisations: a code from an authenticator app in addition to the password. This app's secret is encrypted in the database, and the recovery codes are kept there only as fingerprints, until they are replaced or the account ends;
- Access to the database restricted to the application's components;
- Regular encrypted backups.

The Service is provided free of charge and as is. Despite our efforts, no security measure is infallible.

## 6. Rights of the people concerned

Under the Swiss Federal Act on Data Protection (nFADP) and, where applicable, the GDPR, you have the following rights:

- The right to access, rectify and erase your data;
- The right to data portability;
- The right to object to processing and to have it restricted;
- The right to lodge a complaint with the Swiss Federal Data Protection and Information Commissioner (FDPIC), or with the competent supervisory authority in your country.

**For organisers**: exercise your rights by writing to [contact@benevol.app](mailto:contact@benevol.app).

**For volunteers**: as your data is controlled by the Organisation that invited you, send your request directly to that Organisation. We will pass on any request received by mistake to the Organisation concerned within 72 hours. If the Organisation's space is no longer available, write to [contact@benevol.app](mailto:contact@benevol.app): we will help you pass on your request to the Organisation concerned.

## 7. Data retention

Volunteers' data is kept for as long as the Organisation keeps its account on the platform. When the operator of the service deactivates the Organisation's account, the data is deleted by the daily cleanup once {{deactivatedOrganization}} days have passed since the last change to the deactivated Organisation. An Organisation suspended for abuse, or deactivated for inactivity, is not deleted automatically (see below).

For an event that ended more than {{PAST_EVENT_RETENTION_YEARS}} years ago, volunteers' data may be anonymised: their name, email address and phone number are removed from the sign-ups, and their comments and answers to questions are erased. This rule applies when the operator of the service turns it on. The Organisation is then told {{PAST_EVENT_NOTICE_DAYS}} days before the first anonymisation. The details are in the list below, under “Event that ended more than {{PAST_EVENT_RETENTION_YEARS}} years ago”.

A space that has not been used for {{INACTIVITY_MONTHS}} months and has no planned event may be deactivated. This rule applies when the operator of the service turns it on. Before any deactivation, three messages are sent to the Organisation's organisers; to keep the space, it is enough to open the link in one of these messages, then press the button that keeps the organisation on the page that opens. Each message must have been accepted by our sending server for at least one organiser (which does not guarantee that it has been read), and the next one goes out at the earliest {{REMINDER_GAP_DAYS}} calendar days later. Without an answer, the space is deactivated at the earliest {{FINAL_NOTICE_DAYS}} days after the last reminder is sent, and never less than {{MIN_DEACTIVATION_DAYS}} days after the first message is sent; each message says by which day to answer. As long as a message has not been accepted for any organiser, the space cannot be deactivated. Once the space is deactivated, its data is kept, and its organisers can reactivate it themselves: from the sign-in page, they ask for a link by email, which can be used once within {{REACTIVATION_LINK_HOURS}} hours and opens a page where they confirm the reactivation.

The account of an organiser removed from the team is deleted immediately. The accounts of an Organisation's organisers are deleted with it. An organiser invitation that has not been accepted is deleted {{deactivatedAdmin}} days after it was last sent.

More precisely:

- **Members, events** (including the contact for the day, name and phone number), shifts, absences declared by or for a volunteer (start and end dates, never a reason), sign-ups (including, for a public sign-up, the proof that the volunteer agreement was accepted: fingerprint of the text accepted and date), versions of the agreement already shown to volunteers (text by fingerprint), pages, activity logs, organisers' accounts, possible duplicates that were dismissed, the organisation's logo: as long as the organisation is active, past events included, except for volunteers' data of an event that ended more than {{PAST_EVENT_RETENTION_YEARS}} years ago (see that entry); erased {{deactivatedOrganization}} days after its deactivation by the operator (counted from the last change to the deactivated organisation); an organisation inactive for {{INACTIVITY_MONTHS}} months follows the entry “deactivated for inactivity”.
- **The same data, for an organisation suspended for abuse** (spam, abusive content), and the reason for the suspension noted by the operator: kept during the suspension, until the operator decides to lift it (the ordinary rule then applies) or to delete the data permanently.
- **The same data, for an organisation deactivated for inactivity**: {{INACTIVITY_MONTHS}} months without activity and without a planned event, then three messages to its organisers (a first message asking whether they wish to keep their space and two reminders, each accepted by the sending server for at least one organiser, the next at the earliest {{REMINDER_GAP_DAYS}} calendar days later) left unanswered for at least {{FINAL_NOTICE_DAYS}} days after the last reminder was sent, and at least {{MIN_DEACTIVATION_DAYS}} days after the first was sent: kept as long as it is deactivated; an answer, any activity or a planned event stops the procedure before the deactivation.
- **Request for a space made on the site**: name of the association, its description and what it needs, the person's name and email address, and the optional answer to how they heard about the site: {{signupRequest}} days after the request, confirmed or not (the space and the account created, and the description and optional answer kept on the space's record for the operator, then follow the organisation's rules; a space whose password was never chosen is erased with its account 30 days after its creation).
- **Public sign-up waiting for confirmation by email**: first name, last name, email address, phone number, date of birth, comment, answers to questions, fingerprint of the confirmation link and expiry: as long as the event exists; provisional places are freed when the time runs out, and a request that has been replaced, has expired or was cancelled no longer holds a place; erased with the event, when the member's data is erased, when records are merged and when the event is anonymised {{PAST_EVENT_RETENTION_YEARS}} years after it ends.
- **Block list for requests**: blocked email address or domain, fingerprint of an IP address (never the address itself), reason: until the operator withdraws the entry or until the chosen expiry date; an IP address is always blocked for a limited time, {{IP_MAX_DAYS}} days at most.
- **Log of the operator's decisions**: space approved, refused, suspended, deactivated or deleted (name and identifier of the space), entry added to or withdrawn from the block list (blocked address or domain, never an IP address in plain text), reason given, author and date: {{operatorLog}} days after the decision.
- **Access given to an AI assistant by an organiser**: the assistant (its identifier and declared name), the permissions granted, the organiser, the dates of authorisation and of last use; access codes and tokens, as fingerprints only: until the access is withdrawn; a code expires after 60 seconds, an access token after 30 minutes, a refresh token after 30 days, and the authorisation must be given again after 90 days at the latest.
- **Draft messages prepared by an AI assistant**: subject, text, recipients chosen (a group, never a list of people), event, name of the assistant and date: until the organiser sends, schedules or deletes the draft, {{mcpMessageDraft}} days at most.
- **Changes to an event proposed by an AI assistant**: new event (title, dates, place, description, instructions), sectors and shifts to create or edit (labels, times, numbers of places, instructions), sign-up questions to add, initial state of the shifts and questions concerned, event, name of the assistant and date: until the organiser applies or rejects them, {{mcpChangeProposal}} days at most.
- **Log of AI assistants' calls**: date, organisation, organiser, assistant, type of call, tool called and outcome (served, or reason for refusal), never the content of the answers nor the IP address: {{mcpAccessLog}} days after the call.
- **A volunteer's choice to show or hide their first name and the initial of their last name** to an event's other confirmed volunteers: shown, to be confirmed or hidden, version of the text accepted, how (sign-up form or “My sign-ups” page) and date; changes are also recorded in the event's log: as long as the event exists; names are no longer shown after the last day of the event; erased with the event or the member, when the member's data is erased, when records are merged (the choice never passes from one record to the other) and when the event is anonymised {{PAST_EVENT_RETENTION_YEARS}} years after it ends.
- **Notes left between the teams of a role**, on an event where the organisation has turned them on: text, volunteer who wrote it, shift and date; the organisation's notes to a role: text, role and date: {{teamNote}} days after they are written, or with the event; a volunteer's note is also erased with its shift, an organisation's note with a deleted role.
- **Tasks of a role ticked for a shift**: the task, the shift and the time, without the name of the person who ticked it: {{posteTaskTick}} days after the day of the shift, or with the shift or the event.
- **A volunteer's agreement to be written to by the organisation when a place is freed at an event** (“I can step in”) and its date; changes are also recorded in the event's log: until the person withdraws their agreement; erased with the event or the member, when the organisation changes the member's address, when the member's data is erased, when records are merged (the agreement never passes from one record to the other) and when the event is anonymised {{PAST_EVENT_RETENTION_YEARS}} years after it ends.
- **Link of a call for replacements**, sent to one person for one shift, kept only as a fingerprint with the date it was sent: {{replacementCallLink}} days after the day of the shift, or with the person's agreement; the link stops working as soon as the shift starts.
- **Event deleted by an organiser**: erased immediately, with its shifts, sign-ups, invitations, answers to questions, leaders, pages, milestones, targeted and scheduled messages and its log.
- **Organisation deleted by the operator of the service**: erased immediately, with its members and its organisers.
- **Record absorbed when members are merged**: an inactive record without personal data, kept so that the history recorded under its former identifier stays attached to the record that was kept: {{mergedMemberTombstone}} days after the merge.
- **A member's “I can't make it” answers for a shift**, one per member and shift, with the date of the answer: as long as the event exists, like the invitation; the answer is deleted when the person takes the shift, when their data is erased and when records are merged, and with the event or when it is anonymised {{PAST_EVENT_RETENTION_YEARS}} years after it ends.
- **Event that ended more than {{PAST_EVENT_RETENTION_YEARS}} years ago**: on its sign-ups, the volunteers' identity (name, email, phone number, through their member record), their comments and phone numbers; its answers to questions (including those noted in the log when a volunteer changed them), invitations, “I can't make it” answers per shift, dated availability, draft assignments, proposed assignments, target hours and sector leaders: anonymised {{PAST_EVENT_RETENTION_YEARS}} years after the end of the event: its sign-ups move to one “erased volunteer” record per person, with no link to their member record (headcounts, hours and attendance kept, without a name), and the rest is erased; the event itself (title, dates, shifts, totals) and the members' records remain. The organisation is told {{PAST_EVENT_NOTICE_DAYS}} days before the first anonymisation, then the events that reach {{PAST_EVENT_RETENTION_YEARS}} years are anonymised every month. This rule applies when the operator of the service turns it on.
- **A member's dated availability for an event**: times free or not available date by date, who entered them and when, and the personal link to give one's availability (its fingerprint and its encrypted copy); the organisation's draft assignments (one person on one shift, pending, published or withdrawn) and the record of their publications; proposed assignments (the organiser's choices, the data read for the calculation, the result and its explanations) and target hours per person: with the event: erased {{PAST_EVENT_RETENTION_YEARS}} years after it ends (previous entry), when the member's data is erased, or with the event; the link is revoked when collecting stops, and the answers remain.
- **Members removed, sign-ups cancelled or refused, archived questions**: as long as the organisation exists (as long as their event exists for sign-ups and questions), except for anonymisation {{PAST_EVENT_RETENTION_YEARS}} years after the end of the event (see above) and erasure of a member's personal data at their request (next entry).
- **Personal data of a member whose erasure is requested**: name, email, phone number, date of birth, notes, tags, availability, comments and phone numbers on their sign-ups, invitations (including “not available”), “I can't make it” answers per shift, dated availability for events, draft assignments, target hours and place in proposed assignments, answers to questions, notification subscriptions, choice to show their name to other volunteers, appointments as sector leader at their address, queued emails that concern them, delivery results: erased immediately; the record becomes an “erased volunteer” and its sign-ups remain, without an identity, for headcounts, hours and history.
- **Emails waiting to be sent** (recipient and content): erased every night once sent; those that failed or were cancelled, {{failedNotification}} days after they were queued.
- **Counters of transactional emails**: organisation (or “platform” for emails without an organisation), day queued, type of email, result (sent, failed or cancelled), class of the reason for cancelling, and number, with no recipient, address, content or volunteer identifier: {{deliveryCounter}} days after the day queued.
- **Delivery results per recipient**: accepted, rejected or failed status, standardised reason, codes, fingerprint of the address: {{deliveryOutcome}} days.
- **Group emails** (invitations, follow-ups, reminders, messages): type, event, organiser who started it, date, number of recipients and numbers of emails sent, held by a sending limit, failed or cancelled, with no recipient, address or content, and the corresponding entry in the organisation's activity log: {{sendBatch}} days after sending, or with the event.
- **Targeted messages** (subject, text, audience, numbers): {{targetedMessage}} days, or with the event.
- **Scheduled messages** (subject, text, audience, planned time): {{targetedMessage}} days after the planned time, or with the event.
- **Organiser invitations not accepted**: erased {{deactivatedAdmin}} days after they were last sent.
- **Front desk account of an event** (name, email address, hashed password) and its access, once all its accesses have ended: erased {{frontDeskAccount}} days after the end of its last access; an access ends at the first of its revocation, its expiry and the end of the event, and an account without any access is erased {{frontDeskAccount}} days after its creation; an account that was never activated follows the same rule.
- **Organiser removed from the team**: erased immediately.
- **Volunteers without an organisation or a sign-up**: erased at the next cleanup.
- **Encrypted database backups**: {{localBackup}} days on the server, {{offsiteBackup}} days for the off-site copy.

An Organisation can export its data at any time (JSON archive of an event, members and activity log as CSV) from its administration space, without asking first.

## 8. Changes

We may update this policy at any time. The date of the last update is shown at the top of the document. For substantial changes, we will notify the organisers by email.

## 9. Contact

For any question about this policy or about exercising your rights: [contact@benevol.app](mailto:contact@benevol.app)
