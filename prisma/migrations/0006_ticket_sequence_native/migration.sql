CREATE SEQUENCE IF NOT EXISTS "hh_ticket_seq" START WITH 1 INCREMENT BY 1;

SELECT setval(
  '"hh_ticket_seq"',
  GREATEST(
    COALESCE((SELECT MAX("last_value") FROM "ticket_sequences"), 0),
    COALESCE((SELECT COUNT(*) FROM "tickets"), 0)
  ),
  true
);
