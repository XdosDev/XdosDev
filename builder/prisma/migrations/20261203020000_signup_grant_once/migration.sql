-- Each account receives the signup credit grant at most once.
CREATE UNIQUE INDEX "CreditEntry_one_signup_grant_per_user" ON "CreditEntry"("userId") WHERE "reason" = 'SIGNUP_GRANT';
