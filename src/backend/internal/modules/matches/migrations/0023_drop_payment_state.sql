-- Matches take no deposit and hold no place for a payment any more (D-33).
-- Whoever was still paying, or ran out of time to pay, has no place.
UPDATE matches.participations
SET status = 'CANCELLED', decision_reason = 'Kèo không còn thu cọc', updated_at = now()
WHERE status IN ('AWAITING_PAYMENT','EXPIRED');

UPDATE matches.matches m
SET status = 'OPEN', updated_at = now()
WHERE m.status = 'FULL'
  AND m.capacity > (SELECT count(*) FROM matches.participations p
                    WHERE p.match_id = m.id AND p.status IN ('JOINED','CHECKED_IN'));

-- When a player first got a place. Only they may read the match room after
-- losing it (D-21); a request that ended without a place never could. For old
-- rows the time is approximate, only its presence is used. A cancellation is
-- audited only for a place or a hold, and a hold that was not CONSUMED was
-- never a place.
ALTER TABLE matches.participations ADD COLUMN joined_at timestamptz;
UPDATE matches.participations p
SET joined_at = p.created_at
WHERE (p.status IN ('JOINED','CHECKED_IN','COMPLETED','NO_SHOW','UNKNOWN','REMOVED')
       OR p.status = 'CANCELLED' AND EXISTS (SELECT 1 FROM matches.cancellation_audit a WHERE a.participation_id = p.id))
  AND NOT EXISTS (SELECT 1 FROM matches.holds h WHERE h.participation_id = p.id AND h.status <> 'CONSUMED');

DROP TABLE matches.holds;
ALTER TABLE matches.matches
    DROP COLUMN deposit_minor,
    DROP COLUMN payment_recipient,
    DROP COLUMN payment_instructions,
    DROP COLUMN payment_instruction_version;
ALTER TABLE matches.cancellation_audit DROP COLUMN refund_outcome;

ALTER TABLE matches.participations DROP CONSTRAINT participations_status_check;
ALTER TABLE matches.participations ADD CONSTRAINT participations_status_check
    CHECK (status IN ('REQUESTED','JOINED','CHECKED_IN','COMPLETED','NO_SHOW','UNKNOWN','REJECTED','REMOVED','CANCELLED'));
DROP INDEX matches.one_active_participation_per_match;
CREATE UNIQUE INDEX one_active_participation_per_match
    ON matches.participations(match_id,player_id)
    WHERE status IN ('REQUESTED','JOINED','CHECKED_IN','COMPLETED','NO_SHOW','UNKNOWN');
DROP INDEX matches.active_player_schedule;
CREATE INDEX active_player_schedule
    ON matches.participations(player_id,start_at,end_at)
    WHERE status IN ('JOINED','CHECKED_IN');
