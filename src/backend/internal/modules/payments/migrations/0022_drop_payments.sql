-- Badminton Hub keeps no payment records any more (D-33). An obligation alone
-- is a price nobody paid; anything below it is a record of real money.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM payments.transfer_reports)
        OR EXISTS (SELECT 1 FROM payments.receipts)
        OR EXISTS (SELECT 1 FROM payments.refunds) THEN
        RAISE EXCEPTION 'payments holds money records: export them and get a retention decision (D-24, D-33) before dropping';
    END IF;
END $$;
DROP SCHEMA payments CASCADE;
