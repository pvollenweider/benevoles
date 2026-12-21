-- Reminders fitted to regular activities (#1933): the event's default for dates produced by a series,
-- and the allowed values of a person's own choice (nothing wrote that column before).
ALTER TABLE "Event" ADD COLUMN "seriesReminderDefault" TEXT NOT NULL DEFAULT 'none';
ALTER TABLE "Event" ADD CONSTRAINT "Event_seriesReminderDefault_check" CHECK ("seriesReminderDefault" IN ('none', 'eve', 'monthly'));
ALTER TABLE "RegistrationSeries" ADD CONSTRAINT "RegistrationSeries_reminderMode_check" CHECK ("reminderMode" IS NULL OR "reminderMode" IN ('none', 'eve', 'monthly'));
