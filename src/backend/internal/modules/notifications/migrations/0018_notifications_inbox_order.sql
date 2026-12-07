-- The in-app inbox lists due notifications newest first by scheduled_at (the time a reminder
-- appears), paging on (scheduled_at, id). This index serves that order without a sort.
CREATE INDEX notifications_inbox_idx ON notifications.notifications(recipient_id, scheduled_at DESC, id) WHERE channel='IN_APP';
