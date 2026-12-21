"""Lab 39: a read-only notebook over the project tables. Static checks, standard library only."""

import ast
import os
from pathlib import Path

HERE = Path(__file__).parent
SCRIPT = Path(os.environ.get("LAB39_SCRIPT", HERE / "reference" / "explore.py"))

WRITERS = {
    "write",
    "writeTo",
    "writeStream",
    "saveAsTable",
    "insertInto",
    "save",
    "createOrReplaceTable",
    "merge",
    "vacuum",
    "optimize",
}
SQL_WRITERS = ("insert", "update", "delete", "merge", "drop", "create", "alter", "truncate",
               "optimize", "vacuum", "grant", "revoke", "restore", "copy")


def tree() -> ast.Module:
    return ast.parse(SCRIPT.read_text(encoding="utf-8"))


def test_no_write_calls() -> None:
    used = {n.attr for n in ast.walk(tree()) if isinstance(n, ast.Attribute)}
    assert not used & WRITERS, f"the lab is read-only, remove: {sorted(used & WRITERS)}"


def test_sql_is_read_only() -> None:
    for node in ast.walk(tree()):
        if not (isinstance(node, ast.Call) and getattr(node.func, "attr", "") == "sql"):
            continue
        arg = node.args[0]
        first = arg.values[0] if isinstance(arg, ast.JoinedStr) else arg
        assert isinstance(first, ast.Constant), "start each SQL text with a literal keyword"
        word = first.value.split()[0].lower()
        assert word not in SQL_WRITERS, f"not a read statement: {word}"
        assert word in {"select", "show", "describe", "explain", "with"}, word


def test_covers_the_four_tasks() -> None:
    text = SCRIPT.read_text(encoding="utf-8")
    for needle in ("row_number", "groupBy", "explain", "DESCRIBE HISTORY"):
        assert needle in text, f"missing task: {needle}"


def test_no_secrets_in_the_notebook() -> None:
    text = SCRIPT.read_text(encoding="utf-8").lower()
    for needle in ("dapi", "token", "password", "secret"):
        assert needle not in text
