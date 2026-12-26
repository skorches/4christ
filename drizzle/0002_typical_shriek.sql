ALTER TABLE `threads` ADD `version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `threads_member_updated_idx` ON `threads` (`member_id`,`updated_at`,`id`);--> statement-breakpoint
CREATE INDEX `threads_updated_idx` ON `threads` (`updated_at`,`id`);--> statement-breakpoint
CREATE INDEX `threads_assignee_updated_idx` ON `threads` (`assignee_id`,`updated_at`,`id`);--> statement-breakpoint
CREATE INDEX `messages_thread_created_idx` ON `messages` (`thread_id`,`created_at`,`id`);