-- D-26: earned play badges show on the public profile only when the player opts in.
ALTER TABLE players.profiles ADD COLUMN badges_public boolean NOT NULL DEFAULT false;
