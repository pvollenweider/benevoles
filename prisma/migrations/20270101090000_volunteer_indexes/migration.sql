-- Indexes checked against every query recorded during the integration and end-to-end suites.
-- PostgreSQL does not index foreign keys by itself: without these, a member's page, export, merge,
-- erasure or deletion, and the deletion of a shift, read the whole table.
-- CreateIndex
CREATE INDEX "QuestionAnswer_volunteerId_idx" ON "QuestionAnswer"("volunteerId");

-- CreateIndex
CREATE INDEX "MemberInvite_volunteerId_idx" ON "MemberInvite"("volunteerId");

-- CreateIndex
CREATE INDEX "SignupConfirmation_volunteerId_idx" ON "SignupConfirmation"("volunteerId");

-- CreateIndex
CREATE INDEX "ReminderOccurrence_volunteerId_idx" ON "ReminderOccurrence"("volunteerId");

-- CreateIndex
CREATE INDEX "ReminderOccurrence_ruleId_idx" ON "ReminderOccurrence"("ruleId");

-- CreateIndex
CREATE INDEX "DraftAssignment_shiftId_idx" ON "DraftAssignment"("shiftId");

-- Duplicates: another index of the same table starts with the same column.
-- DropIndex
DROP INDEX "AdminUser_setupTokenHash_idx";

-- DropIndex
DROP INDEX "EventPage_eventId_idx";

-- DropIndex
DROP INDEX "SectorLeader_eventId_idx";

-- DropIndex
DROP INDEX "DuplicateDismissal_organizationId_idx";

-- DropIndex
DROP INDEX "CharterVersion_organizationId_idx";

-- DropIndex
DROP INDEX "RegistrationSeries_status_idx";

-- Chosen by no recorded query, and rewritten at every change of a registration.
-- DropIndex
DROP INDEX "Registration_status_reminderJ2Sent_idx";

-- DropIndex
DROP INDEX "Registration_status_reminderJ1Sent_idx";

-- DropIndex
DROP INDEX "Registration_status_reminderDdSent_idx";

-- DropIndex
DROP INDEX "Registration_waitingPosition_shiftId_idx";
