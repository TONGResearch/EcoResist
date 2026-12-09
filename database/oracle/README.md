# Oracle Database setup

This directory targets Oracle Database 19c or newer, including Oracle XE and Oracle AI Database
Free. The application uses the pure JavaScript node-oracledb Thin mode, so the backend does not
need Oracle Instant Client. Installing the Node.js driver does not install Oracle Database itself.

## Windows local database

After Oracle is installed, create a dedicated non-administrative application user in the
pluggable database. Do not run the game with `SYS` or `SYSTEM`.

Connect as that application user with SQL*Plus, SQLcl or SQL Developer. Enter the password only
in the database tool's prompt, then run:

```sql
@setup.sql
```

The typical local connect strings are `localhost:1521/XEPDB1` for Oracle XE and
`localhost:1521/FREEPDB1` for Oracle Database Free. Confirm the actual service name on the
machine after installation.

## Backend-only configuration

Store these only in the backend process environment or a secret manager:

```text
ORACLE_USER=<application user>
ORACLE_PASSWORD=<application password>
ORACLE_CONNECT_STRING=localhost:1521/FREEPDB1
ORACLE_POOL_MAX=10
```

Never place an Oracle password, wallet, `tnsnames.ora`, connection secret or administrative
account in the browser build or GitHub. The only value the frontend receives is the public HTTP
API base URL.
