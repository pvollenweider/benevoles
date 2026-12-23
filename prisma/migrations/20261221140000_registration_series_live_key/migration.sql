-- One live series per person, rule and slot (#1921): a double click or two tabs make one series.
CREATE UNIQUE INDEX "RegistrationSeries_live_key" ON "RegistrationSeries"("volunteerId", "recurrenceId", "startTime") WHERE (status IN ('pending', 'active'));
