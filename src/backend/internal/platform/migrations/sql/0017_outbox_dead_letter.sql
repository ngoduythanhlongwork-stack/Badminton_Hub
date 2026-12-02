ALTER TABLE platform.outbox_messages DROP CONSTRAINT outbox_messages_status_check;
ALTER TABLE platform.outbox_messages ADD CONSTRAINT outbox_messages_status_check
    CHECK (status IN ('pending', 'processing', 'processed', 'dead'));
ALTER TABLE platform.outbox_messages ADD COLUMN dead_at timestamptz;
CREATE INDEX outbox_messages_processed_idx
    ON platform.outbox_messages (processed_at) WHERE status = 'processed';
