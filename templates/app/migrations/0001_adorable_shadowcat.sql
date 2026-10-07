CREATE TABLE `first_user_recovery` (
	`slot` integer PRIMARY KEY NOT NULL,
	`version` integer DEFAULT 0 NOT NULL,
	`token` text,
	FOREIGN KEY (`slot`) REFERENCES `first_user_claim`(`slot`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "first_user_recovery_singleton" CHECK("first_user_recovery"."slot" = 1),
	CONSTRAINT "first_user_recovery_version" CHECK("first_user_recovery"."version" >= 0)
);
