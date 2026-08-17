WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK
SET SERVEROUTPUT ON

SAVEPOINT before_schema_smoke;

INSERT INTO game_sessions (
    session_id, state_version, rule_version, language, phase,
    current_round, max_rounds, failures, state_payload
) VALUES (
    'eco-schema-test', 1, '2026.1', 'zh', 'game',
    1, 8, 0, '{"version":1,"sessionId":"eco-schema-test"}'
);

INSERT INTO round_records (
    session_id, round_number, rule_version, event_id, action_id, district,
    before_metrics, after_metrics, supply_breakdown, risk_breakdown, round_payload
) VALUES (
    'eco-schema-test', 1, '2026.1', 'flood', 'flood-inspection', 'yingze',
    '{"stability":76}',
    '{"stability":80}',
    '{"unserved":0}',
    '{"impactRisk":0.1}',
    '{"round":1,"eventId":"flood"}'
);

INSERT INTO anonymous_events (session_id, event_name, round_number, crisis_event_id, action_id)
VALUES ('eco-schema-test', 'decision_confirmed', 1, 'flood', 'flood-inspection');

DECLARE
    session_count NUMBER;
    round_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO session_count FROM game_sessions WHERE session_id = 'eco-schema-test';
    SELECT COUNT(*) INTO round_count FROM round_records WHERE session_id = 'eco-schema-test';
    IF session_count <> 1 OR round_count <> 1 THEN
        raise_application_error(-20001, 'Oracle schema insert smoke test failed');
    END IF;
END;
/

DELETE FROM game_sessions WHERE session_id = 'eco-schema-test';

DECLARE
    round_count NUMBER;
    event_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO round_count FROM round_records WHERE session_id = 'eco-schema-test';
    SELECT COUNT(*) INTO event_count FROM anonymous_events WHERE session_id = 'eco-schema-test';
    IF round_count <> 0 OR event_count <> 0 THEN
        raise_application_error(-20002, 'Oracle cascade delete smoke test failed');
    END IF;
END;
/

ROLLBACK TO before_schema_smoke;
PROMPT Oracle schema smoke test passed.
