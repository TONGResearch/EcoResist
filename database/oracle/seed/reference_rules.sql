WHENEVER SQLERROR EXIT SQL.SQLCODE

MERGE INTO game_rule_versions target
USING (
    SELECT
        '2026.1' AS rule_version,
        'Initial transparent Taiyuan educational simulation rules' AS description,
        1 AS active
    FROM dual
) source
ON (target.rule_version = source.rule_version)
WHEN MATCHED THEN UPDATE SET
    target.description = source.description,
    target.active = source.active
WHEN NOT MATCHED THEN INSERT (rule_version, description, active)
    VALUES (source.rule_version, source.description, source.active);

COMMIT;
