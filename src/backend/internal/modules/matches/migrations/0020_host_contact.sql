-- The Host's contact for one match (D-33): personal data, readable only through
-- matches.HostContact and blanked 30 days after the match ends (MA-BR12).
ALTER TABLE matches.matches
    ADD COLUMN host_contact text NOT NULL DEFAULT '' CHECK (char_length(host_contact) <= 200);
