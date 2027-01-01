# List of sub-processors

Version of 15 December 2026. This is a translation: if the two differ, the [French text](/legal/sous-traitants) prevails.

To run benevol.app, we use the providers below. They process the data your organisation entrusts to us (volunteers, members, sign-ups, messages) only for the needs of the service and on our instructions, never on their own behalf.

This list is part of the [data processing agreement](/en/legal/data-processing) that governs this processing. It supplements the [privacy policy](/en/legal/privacy).

## Hosting: OVH SAS

- **Service**: dedicated server (Kimsufi range) that hosts the application, the database and the encrypted local backups.
- **Data concerned**: all the data of the service.
- **Location**: France, Roubaix data centre. OVH does not change this location without our agreement.
- **Safeguards**: OVH's data processing annex (version of 3 October 2025), accepted with the special conditions for dedicated servers. OVH does not back up the content of the server. Its teams and its subsidiaries located outside the European Union may access it remotely for security and maintenance; this access is governed by the European Commission's standard contractual clauses.
- **More information**: [data protection at OVHcloud, in French](https://www.ovhcloud.com/fr/personal-data-protection/faq/).

## Sending emails: Gandi SAS

- **Service**: sending the service's emails (invitations, confirmations, reminders, messages, password resets).
- **Data concerned**: the recipient's address, the content of the email, including personal sign-up links, and your organisation's reply address.
- **Location**: France. According to Gandi's processing agreement, messaging data is stored exclusively in France, with no other transfer.
- **Safeguards**: Gandi's data processing agreement.
- **More information**: [Gandi's privacy policy](https://www.gandi.net/en/contracts/privacy-policy).

## Off-site backup copy: Infomaniak Network SA

- **Service**: the Swiss Backup service, which receives a copy of the database backups every night.
- **Data concerned**: database backups, encrypted on our server before they are sent. Infomaniak does not have the decryption key and cannot read their content.
- **Location**: Switzerland, according to the provider's offer. Switzerland has an adequacy decision from the European Commission.
- **Safeguards**: encryption before sending, key kept outside Infomaniak. Infomaniak's processing agreement for the Swiss Backup service is being checked.
- **Retention**: we delete each copy 90 days after it is created.

## Technical error tracking: Sentry (Functional Software, Inc.)

- **Service**: detection and analysis of the service's technical errors.
- **Data concerned**: error reports reduced before they are sent (without cookies, request headers, form content or access tokens) and, for some sessions, a recording of browsing activity in which text and media are masked. A report may nevertheless contain an internal identifier or an error message.
- **Location**: European Union (Frankfurt, Germany) for the reports. Sentry's accounts and settings remain in the United States.
- **Safeguards**: Sentry's data processing agreement; transfers to the United States governed by the Data Privacy Framework, with the standard contractual clauses as a fallback.
- **Retention**: 30 days at Sentry.
- **More information**: [Sentry's processing agreement](https://sentry.io/legal/dpa/).

## Browser notifications: Google, Mozilla, Apple or Microsoft

- **Service**: delivery of the notifications that a volunteer turns on themselves in their browser (reminders, urgent messages). The provider depends on the browser: Google for Chrome, Mozilla for Firefox, Apple for Safari, Microsoft for Edge.
- **Data concerned**: the message, encrypted end to end (the provider cannot read it), the technical address of the subscription and sending information (time, size, lifetime of the message).
- **Location**: varies with the browser's provider.
- **Safeguards**: encryption of the content according to the web standard (RFC 8291). A message that is not delivered is abandoned after 3 days at most.

## What this list does not cover

These services receive no data about your volunteers or members, and are therefore not sub-processors:

- **Gandi**, for the domain name and its DNS zone;
- **Let's Encrypt**, for the security certificates (HTTPS), which sees only the public domain names;
- **GitHub**, queried once a day, without any personal data, to find out whether a new version of the software has been published. GitHub also hosts the [service status page](https://statut.benevol.app), which checks from outside that the public pages respond: it contains no data about your volunteers or members, and GitHub sees only the IP address of whoever opens it;
- **OpenStreetMap**, when a person clicks the link to see a place on the map: their browser opens the map, and the service transmits nothing.

The tutorial videos are served by our own server and contain only fictitious data.

## Changes

Any addition or replacement of a sub-processor is announced to you in advance, as set out in the [data processing agreement](/en/legal/data-processing#7-sub-processors), and you can object to it. The version date at the top of this page changes with each update.

A question: [contact@benevol.app](mailto:contact@benevol.app).
