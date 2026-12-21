-- Organisation calendar subscription for organisers (#1938): the random value the feed address of
-- one account is derived from. Null = no address. A new value revokes the previous address.
ALTER TABLE "AdminUser" ADD COLUMN "calendarFeedNonce" TEXT;
