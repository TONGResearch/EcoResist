WHENEVER SQLERROR EXIT SQL.SQLCODE

PROMPT Applying UCRIX Oracle schema...
@@migrations/V1__initial_game_schema.sql

PROMPT Loading UCRIX reference rules...
@@seed/reference_rules.sql

PROMPT Running UCRIX Oracle smoke test...
@@tests/schema_smoke.sql

PROMPT UCRIX Oracle database setup completed successfully.
