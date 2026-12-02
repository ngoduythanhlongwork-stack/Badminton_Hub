CREATE TABLE identity.action_attempts (
    action text NOT NULL CHECK (action <> ''),
    subject_key text NOT NULL,
    source_key text NOT NULL,
    created_at timestamptz NOT NULL
);
CREATE INDEX identity_action_attempts_window_idx
    ON identity.action_attempts (action, subject_key, source_key, created_at);
