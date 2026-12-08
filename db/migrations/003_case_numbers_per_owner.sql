-- Case numbers (SH-0001…) count per account. A global serial leaked how many cases other users had.
ALTER TABLE cases DROP CONSTRAINT cases_number_key;
ALTER TABLE cases ALTER COLUMN number DROP DEFAULT;
DROP SEQUENCE IF EXISTS cases_number_seq;
UPDATE cases c SET number = r.n
FROM (SELECT id, row_number() OVER (PARTITION BY owner_id ORDER BY sent_at, id) AS n FROM cases) r
WHERE r.id = c.id;
ALTER TABLE cases ALTER COLUMN number SET NOT NULL;
ALTER TABLE cases ADD CONSTRAINT cases_owner_number UNIQUE (owner_id, number);
