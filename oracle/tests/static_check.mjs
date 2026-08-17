import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('../migrations/V1__initial_game_schema.sql', import.meta.url), 'utf8');
const seed = readFileSync(new URL('../seed/reference_rules.sql', import.meta.url), 'utf8');
const smoke = readFileSync(new URL('./schema_smoke.sql', import.meta.url), 'utf8');
const oracleSql = `${migration}\n${seed}\n${smoke}`;

for (const postgresOnlyToken of ['JSONB', 'TIMESTAMPTZ', 'ON CONFLICT', '::jsonb', 'LANGUAGE plpgsql']) {
  assert.equal(
    oracleSql.toUpperCase().includes(postgresOnlyToken.toUpperCase()),
    false,
    `Oracle SQL contains PostgreSQL-only token: ${postgresOnlyToken}`,
  );
}

for (const requiredOracleToken of [
  'VARCHAR2',
  'TIMESTAMP WITH TIME ZONE',
  'IS JSON',
  'FROM dual',
  'MERGE INTO game_rule_versions',
  'CREATE OR REPLACE TRIGGER',
]) {
  assert.equal(
    oracleSql.toUpperCase().includes(requiredOracleToken.toUpperCase()),
    true,
    `Oracle SQL is missing required construct: ${requiredOracleToken}`,
  );
}

console.log('Oracle SQL static compatibility check passed.');
