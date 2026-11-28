CREATE TABLE `written_summaries` (
	`question_id` text NOT NULL,
	`list` text NOT NULL,
	`answer_count` integer NOT NULL,
	`text` text NOT NULL,
	`made_at` integer NOT NULL,
	PRIMARY KEY(`question_id`, `list`),
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `workspaces` ADD `written_summaries` integer DEFAULT true NOT NULL;