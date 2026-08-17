-- Load one game session.
SELECT state_payload
FROM game_sessions
WHERE session_id = :session_id;

-- Load its ordered round history.
SELECT round_payload
FROM round_records
WHERE session_id = :session_id
ORDER BY round_number;

-- Delete a session and its dependent round/event rows.
DELETE FROM game_sessions
WHERE session_id = :session_id;
