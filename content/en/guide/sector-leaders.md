---
summary: Put volunteers in charge of a role or of a whole sector: a personal link shows them who is signed up.
meta_title: Sector leaders and their personal link
---

# Sector leaders

<!-- video: SECTOR_LEADERS -->

**Events**, then the event, then the **Settings** tab, and **Sector leaders** in its pages

Put one or more volunteers in charge of a role (“Bar”, for example). Each of them gets a personal link, with no account to create, that shows a read-only list of the volunteers signed up for that role (name, email, phone). For shifts with a minimum number of people, the page also says “2/4 · minimum reached” or “1/4 · below the minimum (2)”, and lists the shifts below their minimum at the top, even those nobody has signed up for yet. A role [that only the organisation assigns](manage-roles.md) works the same way: its leader sees the people you've added to it, and nothing more than for any other role.

![List of an event's sector leaders, with the role, the name and the remove action](/doc-img/en/admin-sector-leaders.png)

- **+ Add a leader**: role (suggested from the roles with at least one shift that isn't cancelled), name, email, or **From the people signed up (optional)** to choose a volunteer already signed up to the event, which fills in these fields
- From the sign-ups page, select a single line, then **Put in charge**: that shift's role is suggested straight away

  ![“Put Camille Rochat in charge” window: a choice of role among those the person is signed up for, and the email already filled in](/doc-img/en/admin-make-leader-modal.png)
- The leader automatically gets an email with their personal link; they're also told about every new sign-up for their role, and every time someone gives up a confirmed place or withdraws a request (**Tell us when someone cancels** setting, see [Email settings and tracking](email-settings-and-tracking.md#email-settings)). If a question for volunteers is linked to their role, they also get the changes of answers to that question, in place of the organisers, grouped in one email (see [Questions for volunteers](questions-for-volunteers.md#link-a-question-to-a-role))
- If an [information page](custom-pages.md) is linked to their role, their page names it under “To read before the shifts”: it's the link their volunteers get with their confirmation and reminders
- **Remove** a leader at any time (you're asked to confirm)
- When you rename the role in **Manage roles**, its leaders go with it: their link stays the same and shows the role under its new name. If someone was already in charge of a role with that new name, they only keep one appointment, the one for the renamed role. Deleting the role doesn't remove its leaders: the role stays listed with the words “All shifts cancelled”, like a role whose shifts you've cancelled one by one. Their link stays valid but shows no shifts any more, and they aren't copied if you duplicate the event. Remove them if you're not creating that role again; a new shift of this role gives them their role back
- The volunteer's record (**Members**) automatically gets the “responsable” tag (“leader” in French)
- The role's confirmed volunteers see the **name** of its leader or leaders on their **My sign-ups** page, in the automatic reminders and on the printed individual schedule. Never their email or phone number: for volunteers to be able to call them, enter them as the shift's contact or as the **Contact on the day**. Nothing appears on the sign-up page

## Put someone in charge of a whole sector

In an event that [uses sectors](manage-roles.md), a leader can follow **a whole sector** rather than a single role: the leader of the “Parking” sector sees all its roles, for example “North car park”, “South car park” and “School”. This option appears as soon as the event uses sectors.

- In such an event, the page is called **Role and sector leaders** and lists the leaders by sector: for each sector, its roles, the person in charge of the whole sector, then the leaders of its roles. Roles that aren't in any sector come last
- **+ Add a leader** first asks **Leader of**: **A whole sector** (choose the sector in the list) or **One particular role** (as in an event without sectors)
- The sector leader's link shows the roles that are in their sector **right now**, sorted by role, with a **Day** filter. A role you add to the sector in **Manage sectors and roles** appears there straight away; a role you take out of it is gone the next time the page loads. The numbers shown only count the sector's roles
- They get the emails about new sign-ups and cancellations for all the sector's roles. Someone in charge of both the sector and one of its roles only gets one email, with the sector's link
- Renaming the sector changes nothing for its leaders: their link shows the new name. Archiving the sector empties their link, which stays valid: the leaders see no roles until you restore the sector and put roles back in it
- Duplicating the event with its leaders puts the sector leaders in the sector's copy, except those of an archived sector
- Being a leader doesn't take a place or count any hours. Volunteers don't see the sectors, except on the sign-up page when the event [groups its shifts by sector](manage-roles.md#group-the-shifts-by-sector-on-the-sign-up-page): on their own page, they only see the names of their role's leaders
- Changes of answers to a question linked to a role go to that role's leaders, not to those of the sector

![Page of the leader of the Refreshment stand role: each shift with the volunteers signed up, their email and phone number, and the people on the waiting list](/doc-img/en/leader-page.png)

## Frequently asked questions

### Volunteers would like to know who is already signed up for a shift.

An event's sign-up page doesn't show any names to anonymous visitors: it shows the places left, never the people signed up. With the **Show volunteers who is signed up** setting, on by default for a new event, confirmed volunteers (with their personal link) and the members you invite (with the link in their invitation) see on the sign-up page, with the **See who is signed up** switch, the first name and initial of those who agree to it, and the number of the others (see [Create an event](create-an-event.md#blank-page)). Never through a group link, nor on your website. For someone to follow a role's team, contact details included, make them a sector leader: their personal link shows who is signed up for their role.

### I want someone to follow “their” role without giving them access to the whole organisers' area.

Make them a sector leader. They get a personal link, with no account to create, that only shows who is signed up for their role: perfect for the head of a security team or a bar manager who just needs to know who's coming and when.
