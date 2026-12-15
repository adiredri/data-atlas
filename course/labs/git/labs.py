"""Eight Git labs for module m50, on a real local `git` (no network, no cost).

Each lab has three parts:
  setup_N(dir)      builds the starting repository
  reference_N(dir)  the commands of a model solution
  check_N(dir)      returns a list of problems (an empty list means the lab is solved)

Learner flow (a terminal and git are enough):

    python course/labs/git/labs.py setup 2 /tmp/lab2     # build the starting repo
    cd /tmp/lab2                                         # work with git commands here
    python course/labs/git/labs.py check 2 /tmp/lab2     # does the final state match the goal?

All data is invented. The checks look at the final state of the repository (the commit graph,
file contents, refs), not at the commands you typed, so there is more than one valid solution.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ENV = {
    **os.environ,
    "GIT_AUTHOR_NAME": "Lab Learner",
    "GIT_AUTHOR_EMAIL": "learner@example.com",
    "GIT_COMMITTER_NAME": "Lab Learner",
    "GIT_COMMITTER_EMAIL": "learner@example.com",
    "GIT_CONFIG_GLOBAL": os.devnull,
    "GIT_CONFIG_SYSTEM": os.devnull,
    "GIT_EDITOR": "true",
    "GIT_MERGE_AUTOEDIT": "no",
    "FILTER_BRANCH_SQUELCH_WARNING": "1",
}


def git(cwd: Path, *args: str, check: bool = True) -> str:
    r = subprocess.run(["git", *args], cwd=cwd, env=ENV, capture_output=True, text=True)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {r.stderr.strip()}")
    return r.stdout.strip()


def init(d: Path, bare: bool = False) -> Path:
    d.mkdir(parents=True, exist_ok=True)
    git(d, "init", "-q", "-b", "main", *(["--bare"] if bare else []))
    return d


def write(d: Path, name: str, text: str) -> None:
    p = d / name
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")


def commit(d: Path, name: str, text: str, msg: str) -> str:
    write(d, name, text)
    git(d, "add", name)
    git(d, "commit", "-q", "-m", msg)
    return git(d, "rev-parse", "HEAD")


def parents(d: Path, rev: str = "HEAD") -> list[str]:
    return git(d, "rev-list", "--parents", "-n", "1", rev).split()[1:]


def read(d: Path, name: str) -> str:
    p = d / name
    return p.read_text(encoding="utf-8") if p.exists() else ""


def ongoing(d: Path) -> bool:
    gd = d / ".git"
    return any((gd / n).exists() for n in ("MERGE_HEAD", "CHERRY_PICK_HEAD", "rebase-merge", "rebase-apply", "BISECT_START"))


# ---------------------------------------------------------------- lab 1: branch and merge
def setup_1(d: Path) -> None:
    init(d)
    commit(d, "README.md", "# Atlas\n", "docs: start the project")


def reference_1(d: Path) -> None:
    git(d, "switch", "-c", "feature/glossary")
    commit(d, "glossary.md", "# Glossary\n", "docs: add glossary")
    git(d, "switch", "main")
    commit(d, "NOTES.md", "notes\n", "docs: add notes")
    git(d, "merge", "feature/glossary", "-m", "Merge feature/glossary")


def check_1(d: Path) -> list[str]:
    out = []
    if git(d, "branch", "--show-current") != "main":
        out.append("הענף הנוכחי צריך להיות main")
    if "feature/glossary" not in git(d, "branch", "--format=%(refname:short)").split():
        out.append("חסר ענף feature/glossary")
    if len(parents(d)) != 2:
        out.append("הקומיט העליון ב-main צריך להיות merge commit (שני הורים). עשו commit חדש ב-main לפני המיזוג")
    for f in ("glossary.md", "NOTES.md", "README.md"):
        if not (d / f).exists():
            out.append(f"הקובץ {f} חסר ב-main")
    return out


# ---------------------------------------------------------------- lab 2: conflict
def setup_2(d: Path) -> None:
    init(d)
    commit(d, "config.yaml", "retries: 3\n", "chore: add config")
    git(d, "switch", "-q", "-c", "feature/retries")
    commit(d, "config.yaml", "retries: 5\n", "feat: more retries")
    git(d, "switch", "-q", "main")
    commit(d, "config.yaml", "retries: 4\n", "feat: a few more retries")


def reference_2(d: Path) -> None:
    r = subprocess.run(["git", "merge", "feature/retries"], cwd=d, env=ENV, capture_output=True, text=True)
    assert r.returncode != 0, "the merge was expected to conflict"
    write(d, "config.yaml", "retries: 5\n")
    git(d, "add", "config.yaml")
    git(d, "commit", "-q", "-m", "Merge feature/retries, keep retries: 5")


def check_2(d: Path) -> list[str]:
    out = []
    if ongoing(d):
        out.append("המיזוג עדיין באמצע (MERGE_HEAD קיים). סיימו עם git add ו-git commit")
    text = read(d, "config.yaml")
    if "<<<<<<<" in text or ">>>>>>>" in text or "=======" in text:
        out.append("נשארו בקובץ סימוני קונפליקט")
    if text.strip() != "retries: 5":
        out.append("הערך הסופי צריך להיות retries: 5")
    if len(parents(d)) != 2:
        out.append("הקומיט העליון צריך להיות merge commit")
    return out


# ---------------------------------------------------------------- lab 3: squash
def setup_3(d: Path) -> None:
    init(d)
    commit(d, "README.md", "# DQ\n", "docs: start")
    git(d, "switch", "-q", "-c", "feature/fix-dq")
    commit(d, "dq.sql", "select 1\n", "wip")
    commit(d, "dq.sql", "select 1 from t\n", "wip 2")
    commit(d, "dq.sql", "select * from t\n", "fix typo")
    commit(d, "dq.sql", "select id from t where ok\n", "final version")
    (d / ".git" / "lab_expected").write_text(git(d, "rev-parse", "HEAD^{tree}"))


def reference_3(d: Path) -> None:
    git(d, "reset", "-q", "--soft", "main")
    git(d, "commit", "-q", "-m", "fix: correct the data-quality query")


def check_3(d: Path) -> list[str]:
    out = []
    n = git(d, "rev-list", "--count", "main..HEAD")
    if n != "1":
        out.append(f"בענף צריך להיות commit אחד מעל main, יש {n}")
    if not git(d, "log", "-1", "--format=%s").startswith("fix:"):
        out.append("ההודעה צריכה להתחיל ב-fix:")
    if git(d, "rev-parse", "HEAD^{tree}") != (d / ".git" / "lab_expected").read_text():
        out.append("תוכן הקבצים השתנה. squash אמור לשמור על התוצאה הסופית בדיוק")
    return out


# ---------------------------------------------------------------- lab 4: recovery with the reflog
def setup_4(d: Path) -> None:
    init(d)
    commit(d, "a.txt", "1\n", "first")
    commit(d, "b.txt", "2\n", "second")
    lost = commit(d, "c.txt", "3\n", "third: the work that is about to be lost")
    (d / ".git" / "lab_lost").write_text(lost)
    git(d, "reset", "-q", "--hard", "HEAD~2")  # the accident


def reference_4(d: Path) -> None:
    lost = (d / ".git" / "lab_lost").read_text()
    sha = git(d, "reflog", "-n", "1", "--format=%H", "HEAD@{1}")
    assert sha == lost
    git(d, "reset", "-q", "--hard", sha)


def check_4(d: Path) -> list[str]:
    if git(d, "rev-parse", "HEAD") != (d / ".git" / "lab_lost").read_text():
        return ["main עדיין לא חזר ל-commit שאבד. חפשו אותו עם git reflog"]
    return []


# ---------------------------------------------------------------- lab 5: cherry-pick
FIX_MSG = "fix: round commission to 2 digits"


def setup_5(d: Path) -> None:
    init(d)
    commit(d, "README.md", "# Commissions\n", "docs: start")
    git(d, "switch", "-q", "-c", "hotfix")
    commit(d, "rounding.py", "def r(x):\n    return round(x, 2)\n", FIX_MSG)
    commit(d, "noise.py", "# half-finished experiment\n", "wip: experiment")
    git(d, "switch", "-q", "main")


def reference_5(d: Path) -> None:
    sha = git(d, "rev-parse", "hotfix~1")
    git(d, "cherry-pick", sha)


def check_5(d: Path) -> list[str]:
    out = []
    if git(d, "branch", "--show-current") != "main":
        out.append("צריך להישאר על main")
    if not (d / "rounding.py").exists():
        out.append("התיקון (rounding.py) לא הגיע ל-main")
    if (d / "noise.py").exists():
        out.append("noise.py לא היה אמור להגיע ל-main. הביאו רק את commit התיקון")
    if git(d, "log", "-1", "--format=%s") != FIX_MSG:
        out.append("ה-commit העליון ב-main צריך להיות commit התיקון")
    if ongoing(d):
        out.append("cherry-pick עדיין באמצע")
    return out


# ---------------------------------------------------------------- lab 6: a pull request story
def setup_6(d: Path) -> None:
    d.mkdir(parents=True, exist_ok=True)
    init(d / "remote.git", bare=True)
    git(d, "clone", "-q", "remote.git", "work")
    w = d / "work"
    git(w, "switch", "-q", "-c", "main")
    commit(w, "CHANGELOG.md", "# Changelog\n\n## Unreleased\n", "docs: changelog")
    git(w, "push", "-q", "-u", "origin", "main")


def reference_6(d: Path) -> None:
    w = d / "work"
    git(w, "switch", "-c", "feature/changelog")
    commit(w, "CHANGELOG.md", "# Changelog\n\n## Unreleased\n- Added glossary\n", "docs: add a line")
    git(w, "push", "-q", "-u", "origin", "feature/changelog")
    commit(w, "CHANGELOG.md", "# Changelog\n\n## Unreleased\n- Added glossary page\n", "docs: review comment")
    git(w, "push", "-q")
    git(w, "switch", "main")
    git(w, "merge", "--squash", "feature/changelog")
    git(w, "commit", "-q", "-m", "docs: changelog line for the glossary (#1)")
    git(w, "push", "-q")


def check_6(d: Path) -> list[str]:
    out = []
    r, w = d / "remote.git", d / "work"
    if "refs/heads/feature/changelog" not in git(r, "for-each-ref", "--format=%(refname)"):
        out.append("הענף feature/changelog לא נדחף ל-remote")
    if git(r, "rev-list", "--count", "main") != "2":
        out.append("ב-main של ה-remote צריכים להיות בדיוק שני commits: ההתחלה ועוד commit אחד של squash")
    elif not git(r, "log", "-1", "--format=%s", "main").endswith("(#1)"):
        out.append("הודעת ה-squash צריכה להסתיים ב-(#1)")
    if "Added glossary" not in git(r, "show", "main:CHANGELOG.md"):
        out.append("השורה ב-CHANGELOG לא הגיעה ל-main של ה-remote")
    if git(w, "rev-parse", "main") != git(r, "rev-parse", "main"):
        out.append("main המקומי שונה מ-main של ה-remote")
    return out


# ---------------------------------------------------------------- lab 7: bisect
def setup_7(d: Path) -> None:
    init(d)
    commit(d, "check.sh", '#!/bin/sh\n! grep -q BAD values.txt\n', "chore: add check script")
    (d / "check.sh").chmod(0o755)
    git(d, "update-index", "--chmod=+x", "check.sh")
    git(d, "commit", "-q", "--amend", "--no-edit")
    lines = []
    for i in range(1, 13):
        lines.append("BAD" if i == 7 else f"value {i}")
        sha = commit(d, "values.txt", "\n".join(lines) + "\n", f"data: add value {i}")
        if i == 7:
            (d / ".git" / "lab_bad").write_text(sha)


def reference_7(d: Path) -> None:
    git(d, "bisect", "start")
    git(d, "bisect", "bad", "HEAD")
    git(d, "bisect", "good", "HEAD~12")
    git(d, "bisect", "run", "./check.sh")
    bad = git(d, "rev-parse", "refs/bisect/bad")
    git(d, "bisect", "reset")
    write(d, "answer.txt", bad + "\n")


def check_7(d: Path) -> list[str]:
    out = []
    ans = read(d, "answer.txt").strip()
    bad = (d / ".git" / "lab_bad").read_text()
    if len(ans) < 7 or not bad.startswith(ans):
        out.append("answer.txt חסר, או שיש בו commit שאינו ה-commit הראשון הפגום")
    if (d / ".git" / "BISECT_START").exists():
        out.append("bisect עדיין רץ. סיימו עם git bisect reset")
    return out


# ---------------------------------------------------------------- lab 8: a leaked secret
SECRET = "sk-test-12345-not-a-real-key"


def setup_8(d: Path) -> None:
    init(d)
    commit(d, "app.py", "print('hello')\n", "feat: app")
    commit(d, ".env", f"API_KEY={SECRET}\n", "chore: local settings")
    commit(d, "app.py", "print('hello atlas')\n", "feat: greet atlas")


def reference_8(d: Path) -> None:
    git(d, "filter-branch", "-f", "--index-filter", "git rm -q --cached --ignore-unmatch .env", "--", "--all")
    git(d, "update-ref", "-d", "refs/original/refs/heads/main")  # filter-branch keeps a backup ref
    write(d, ".gitignore", ".env\n")
    git(d, "add", ".gitignore")
    git(d, "commit", "-q", "-m", "chore: ignore .env")
    git(d, "reflog", "expire", "--expire=now", "--all")
    git(d, "gc", "-q", "--prune=now")


def check_8(d: Path) -> list[str]:
    out = []
    if SECRET in git(d, "log", "--all", "-p"):
        out.append("הסוד עדיין מופיע בהיסטוריה (git log --all -p). צריך לשכתב את ההיסטוריה")
    if ".env" not in read(d, ".gitignore").split():
        out.append(".gitignore צריך לכלול את .env")
    if "hello atlas" not in read(d, "app.py"):
        out.append("app.py איבד את השינויים. הניקוי היה אמור להסיר רק את .env")
    return out


LABS = range(1, 9)


def _fn(prefix: str, n: int):
    return globals()[f"{prefix}_{n}"]


def main(argv: list[str]) -> int:
    if len(argv) != 4 or argv[1] not in ("setup", "check", "solve") or not argv[2].isdigit() or int(argv[2]) not in LABS:
        print(__doc__)
        return 2
    n, d = int(argv[2]), Path(argv[3]).expanduser().resolve()
    if argv[1] == "setup":
        if d.exists() and any(d.iterdir()):
            print(f"{d} is not empty")
            return 2
        _fn("setup", n)(d)
        print(f"lab {n} ready in {d}")
        return 0
    if argv[1] == "solve":
        _fn("reference", n)(d)
        return 0
    target = d
    problems = _fn("check", n)(target)
    for p in problems:
        print("✗", p)
    if not problems:
        print(f"✓ lab {n} solved")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
