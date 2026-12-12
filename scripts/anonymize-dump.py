#!/usr/bin/env python3

# SPDX-FileCopyrightText: 2026 Philippe Vollenweider
# SPDX-License-Identifier: AGPL-3.0-only

"""
Anonymizes a pg_dump plain-SQL dump for local test use: replaces real names, emails, phone
numbers, free text and every token or hash that gives access with fake values derived from each
row's id, so a row keeps the same fake identity from one run to the next.

What happens to each column is declared in scripts/anonymize-policy.json, by the database name of
the column. The script FAILS CLOSED: it writes nothing, and exits with code 2, when the dump holds
a table or a column the policy does not name, a data row it cannot read by column name (INSERT
statements, a COPY with no column list, a row with the wrong number of fields), or a table outside
the `public` schema. A new column in prisma/schema.prisma therefore stops the script until someone
decides what to do with it (src/lib/__tests__/anonymize-policy.test.ts checks the policy against
the schema in CI).

Usage: python3 scripts/anonymize-dump.py <input.sql> <output.sql>

Never modifies the input file. The output is written to a temporary file and renamed only when the
whole dump was read, so a failed run leaves no partial file that looks anonymized.
"""
import hashlib
import json
import os
import re
import sys

POLICY_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "anonymize-policy.json")

FIRST_NAMES = [
    "Alice", "Benoit", "Camille", "David", "Elise", "Farid", "Gabrielle", "Hugo",
    "Ines", "Julien", "Karim", "Laura", "Marc", "Nadia", "Olivier", "Pauline",
    "Quentin", "Romane", "Samuel", "Tina", "Ugo", "Valerie", "William", "Yasmine",
]
LAST_NAMES = [
    "Dupont", "Martin", "Bernard", "Petit", "Durand", "Leroy", "Moreau", "Simon",
    "Laurent", "Lefebvre", "Michel", "Garcia", "David", "Bertrand", "Roux", "Vincent",
    "Fontaine", "Chevalier", "Robin", "Masson", "Sanchez", "Gerard", "Nguyen", "Boyer",
]

FAKE_PASSWORD_HASH = "ANONYMIZED-NOT-A-VALID-HASH-DO-NOT-USE"
NULL = "\\N"
ACTIONS = {"keep", "secret", "null", "first", "last", "fullname", "email", "phone", "password_hash", "empty_array"}

COPY_RE = re.compile(r'^COPY (?:(?P<schema>"[^"]+"|\w+)\.)?(?P<table>"[^"]+"|\w+)(?: \((?P<cols>.*)\))? FROM stdin;$')
INSERT_RE = re.compile(r"^INSERT INTO ", re.IGNORECASE)


class Refused(Exception):
    pass


def digest(*parts: str) -> str:
    return hashlib.sha256(":".join(parts).encode()).hexdigest()


def pick(pool, seed, salt):
    return pool[int(digest(salt, seed), 16) % len(pool)]


def unquote(name: str) -> str:
    return name[1:-1] if name.startswith('"') and name.endswith('"') else name


def parse_columns(raw: str):
    return [unquote(c.strip()) for c in raw.split(",")]


def load_policy(path: str = POLICY_PATH) -> dict:
    with open(path, "r", encoding="utf-8") as f:
        policy = json.load(f)
    for table, cols in policy["tables"].items():
        for col, action in cols.items():
            if action not in ACTIONS:
                raise Refused(f"policy: {table}.{col} has the unknown action {action!r}")
    lists = [set(policy["tables"]), set(policy["drop"]), set(policy["passthrough"])]
    for i in range(3):
        for j in range(i + 1, 3):
            if lists[i] & lists[j]:
                raise Refused(f"policy: {sorted(lists[i] & lists[j])} appear in more than one list")
    return policy


def fake_value(action: str, table: str, column: str, row_id: str) -> str:
    if action == "first":
        return pick(FIRST_NAMES, row_id, "first")
    if action == "last":
        return pick(LAST_NAMES, row_id, "last")
    if action == "fullname":
        return f"{pick(FIRST_NAMES, row_id, 'first')} {pick(LAST_NAMES, row_id, 'last')}"
    if action == "email":
        return f"anon-{row_id.lower()}@example.test"
    if action == "phone":
        return "0791234567"
    if action == "password_hash":
        return FAKE_PASSWORD_HASH
    if action == "empty_array":
        return "{}"
    if action == "secret":
        return "anon-" + digest(table, column, row_id)
    raise Refused(f"no fake value for the action {action!r}")


def check_header(table: str, header, policy: dict, problems: list) -> None:
    """Every column of the dump must be named by the policy, and every named column must exist."""
    cols = policy["tables"][table]
    unnamed = [c for c in header if c not in cols]
    missing = [c for c in cols if c not in header]
    if unnamed:
        problems.append(f'table "{table}": column(s) the policy does not name: {", ".join(unnamed)}')
    if missing:
        problems.append(f'table "{table}": policy column(s) absent from the dump: {", ".join(missing)}')
    if any(a != "keep" for a in cols.values()) and "id" not in header:
        problems.append(f'table "{table}": scrubbed but has no "id" column to derive fake values from')


def scan(src: str, policy: dict) -> dict:
    """First pass: refuse before writing anything. Returns the column list of each COPY block."""
    problems = []
    seen = {}
    with open(src, "r", encoding="utf-8") as fin:
        for number, line in enumerate(fin, 1):
            stripped = line.rstrip("\n")
            if INSERT_RE.match(stripped):
                problems.append(f"line {number}: INSERT statement: data rows must come as COPY blocks (pg_dump without --inserts), or they cannot be read by column name")
                continue
            if not stripped.startswith("COPY "):
                continue
            m = COPY_RE.match(stripped)
            if not m:
                problems.append(f"line {number}: COPY statement this script cannot read")
                continue
            schema = unquote(m.group("schema") or "public")
            table = unquote(m.group("table"))
            if schema != "public":
                problems.append(f'line {number}: table "{schema}"."{table}" is outside the public schema')
                continue
            if not m.group("cols"):
                problems.append(f'line {number}: COPY of "{table}" has no column list (dump the data as COPY with column names)')
                continue
            header = parse_columns(m.group("cols"))
            if table in policy["drop"] or table in policy["passthrough"]:
                continue
            if table not in policy["tables"]:
                problems.append(f'line {number}: table "{table}" is not in the policy: classify it in scripts/anonymize-policy.json')
                continue
            check_header(table, header, policy, problems)
            seen[table] = header
    if problems:
        raise Refused("\n".join(problems))
    return seen


def process_row(table: str, header, actions: dict, line: str, number: int) -> str:
    parts = line.rstrip("\n").split("\t")
    if len(parts) != len(header):
        raise Refused(f'line {number}: a row of "{table}" has {len(parts)} fields, the header names {len(header)}')
    if all(a == "keep" for a in actions.values()):
        return line
    row_id = parts[header.index("id")]
    for i, col in enumerate(header):
        action = actions[col]
        if action == "keep":
            continue
        if action == "null":
            parts[i] = NULL
        elif parts[i] != NULL:
            parts[i] = fake_value(action, table, col, row_id)
    return "\t".join(parts) + "\n"


def anonymize(src: str, dst: str, policy: dict) -> dict:
    headers = scan(src, policy)
    counts = {"rows_scrubbed": 0, "rows_dropped": 0, "tables_scrubbed": set(), "tables_dropped": set()}
    tmp = dst + ".partial"
    try:
        with open(src, "r", encoding="utf-8") as fin, open(tmp, "w", encoding="utf-8") as fout:
            mode = None  # None outside a COPY block, else ("keep"|"drop"|"scrub", table)
            for number, line in enumerate(fin, 1):
                stripped = line.rstrip("\n")
                if mode is None:
                    m = COPY_RE.match(stripped) if stripped.startswith("COPY ") else None
                    if m:
                        table = unquote(m.group("table"))
                        if table in policy["drop"]:
                            mode = ("drop", table)
                            counts["tables_dropped"].add(table)
                        elif table in policy["passthrough"]:
                            mode = ("keep", table)
                        else:
                            mode = ("scrub", table)
                            if any(a != "keep" for a in policy["tables"][table].values()):
                                counts["tables_scrubbed"].add(table)
                    fout.write(line)
                    continue
                if stripped == "\\.":
                    mode = None
                    fout.write(line)
                    continue
                kind, table = mode
                if kind == "drop":
                    counts["rows_dropped"] += 1
                elif kind == "keep":
                    fout.write(line)
                else:
                    fout.write(process_row(table, headers[table], policy["tables"][table], line, number))
                    counts["rows_scrubbed"] += 1
        os.replace(tmp, dst)
    except BaseException:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise
    return counts


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage: anonymize-dump.py <input.sql> <output.sql>", file=sys.stderr)
        return 1
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.abspath(src) == os.path.abspath(dst):
        print("Refused: the output would overwrite the input.", file=sys.stderr)
        return 1
    try:
        counts = anonymize(src, dst, load_policy())
    except Refused as e:
        print(f"Refused, nothing written:\n{e}", file=sys.stderr)
        return 2
    print(
        f"Anonymized {counts['rows_scrubbed']} rows in {len(counts['tables_scrubbed'])} tables, "
        f"dropped {counts['rows_dropped']} rows of {len(counts['tables_dropped'])} tables."
    )
    print(f"Written to {dst}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
