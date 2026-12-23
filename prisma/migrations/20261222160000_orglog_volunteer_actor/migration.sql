-- #1923, lot 5c: a member's own absence, declared from their organisation-wide link, is a fact of
-- their chronology like the one an organiser records. OrgLog accepts the volunteer as actor
-- (actorId = Volunteer.id), as EventLog already does. Every existing row satisfies the wider
-- check: added NOT VALID then validated, without a long lock (same pattern as #1004).
ALTER TABLE "OrgLog" DROP CONSTRAINT "OrgLog_actorType_check";
ALTER TABLE "OrgLog" ADD CONSTRAINT "OrgLog_actorType_check" CHECK ("actorType" IN ('admin', 'system', 'volunteer')) NOT VALID;
ALTER TABLE "OrgLog" VALIDATE CONSTRAINT "OrgLog_actorType_check";
