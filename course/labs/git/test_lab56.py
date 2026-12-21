"""Module m56 (advanced and internal Git): the lab for every lesson, on real Git.

    python -m pytest course/labs/git/test_lab56.py -q                  # everything
    python -m pytest course/labs/git/test_lab56.py -q -k objects       # lesson 1
    python -m pytest course/labs/git/test_lab56.py -q -k history       # lesson 2
    python -m pytest course/labs/git/test_lab56.py -q -k workflows     # lesson 3
    python -m pytest course/labs/git/test_lab56.py -q -k hooks         # lesson 4
    python -m pytest course/labs/git/test_lab56.py -q -k large         # lesson 5
    python -m pytest course/labs/git/test_lab56.py -q -k recovery      # lesson 6

Every test builds its own throw-away repositories under pytest's tmp_path with a clean Git configuration (no user
config, no system config, no signing), so the results do not depend on the machine. The tests that need an optional
tool (`git subtree`, `git lfs`, `git filter-repo`) are skipped when it is missing. The tests that read the platform
pinned in `platform.lock` are skipped when `platform-src/` is absent (run `scripts/fetch-platform.sh`).
"""

from __future__ import annotations

import hashlib
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

REPO = Path(__file__).resolve().parents[3]
PLATFORM = REPO / "platform-src"

ENV = {
    **os.environ,
    "GIT_CONFIG_GLOBAL": os.devnull,
    "GIT_CONFIG_NOSYSTEM": "1",
    "GIT_TERMINAL_PROMPT": "0",
    "GIT_AUTHOR_NAME": "Lab",
    "GIT_AUTHOR_EMAIL": "lab@example.com",
    "GIT_COMMITTER_NAME": "Lab",
    "GIT_COMMITTER_EMAIL": "lab@example.com",
}


def git(cwd: Path, *args: str, check: bool = True, stdin: str | None = None) -> subprocess.CompletedProcess:
    """Run git in `cwd`; `check=False` returns the result so the test can look at a refusal."""
    r = subprocess.run(["git", *args], cwd=cwd, env=ENV, input=stdin, capture_output=True, text=True)
    if check and r.returncode != 0:
        raise AssertionError(f"git {' '.join(args)} failed ({r.returncode}):\n{r.stdout}\n{r.stderr}")
    return r


def out(cwd: Path, *args: str) -> str:
    return git(cwd, *args).stdout.strip()


def init(path: Path, bare: bool = False) -> Path:
    path.mkdir(parents=True, exist_ok=True)
    git(path, "init", "-q", "-b", "main", *(["--bare"] if bare else []))
    if not bare:
        git(path, "config", "commit.gpgsign", "false")
    return path


def write(path: Path, rel: str, text: str) -> None:
    f = path / rel
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text, encoding="utf-8", newline="")


def commit(path: Path, msg: str, **files: str) -> str:
    """Write the files (name with `__` for `/`), add everything, commit, return the new commit id."""
    for name, text in files.items():
        write(path, name.replace("__", "/"), text)
    git(path, "add", "-A")
    git(path, "commit", "-q", "-m", msg)
    return out(path, "rev-parse", "HEAD")


def blobs_in_history(path: Path) -> set[str]:
    objs = out(path, "rev-list", "--objects", "--all")
    ids = [line.split()[0] for line in objs.splitlines() if line.strip()]
    kinds = git(path, "cat-file", "--batch-check=%(objecttype) %(objectname)", stdin="\n".join(ids)).stdout.splitlines()
    return {k.split()[1] for k in kinds if k.startswith("blob ")}


# ---------------------------------------------------------------- lesson 1: objects


def test_objects_blob_id_is_the_hash_of_header_and_content(tmp_path):
    repo = init(tmp_path / "r")
    data = b"hello\n"
    by_hand = hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
    assert by_hand == "ce013625030ba8dba906f756967f9e9ca394464a"
    assert git(repo, "hash-object", "--stdin", stdin="hello\n").stdout.strip() == by_hand
    # without the header the hash is a different one: that is the bug in the lesson's bug hunt
    assert hashlib.sha1(data).hexdigest() != by_hand


def test_objects_a_commit_built_by_hand_with_three_plumbing_commands(tmp_path):
    repo = init(tmp_path / "r")
    blob = git(repo, "hash-object", "-w", "--stdin", stdin="hello\n").stdout.strip()
    git(repo, "update-index", "--add", "--cacheinfo", f"100644,{blob},greeting.txt")
    tree = out(repo, "write-tree")
    commit_id = git(repo, "commit-tree", tree, "-m", "by hand").stdout.strip()
    git(repo, "update-ref", "refs/heads/main", commit_id)
    assert out(repo, "log", "--format=%s") == "by hand"
    assert out(repo, "cat-file", "-t", commit_id) == "commit"
    assert out(repo, "cat-file", "-t", tree) == "tree"
    assert out(repo, "ls-tree", "HEAD") == f"100644 blob {blob}\tgreeting.txt"
    assert (repo / ".git" / "HEAD").read_text().strip() == "ref: refs/heads/main"


def test_objects_same_content_is_one_blob_and_a_rename_adds_none(tmp_path):
    repo = init(tmp_path / "r")
    commit(repo, "two names", a="same\n", b="same\n")
    ids = {line.split()[1] for line in out(repo, "ls-files", "-s").splitlines()}
    assert len(ids) == 1, "two files with the same content share one blob"
    before = blobs_in_history(repo)
    git(repo, "mv", "a", "renamed")
    git(repo, "commit", "-q", "-m", "rename")
    assert blobs_in_history(repo) == before, "a rename changes the tree, not the blob"


def test_objects_a_branch_is_a_small_file_holding_one_id(tmp_path):
    repo = init(tmp_path / "r")
    head = commit(repo, "one", a="1\n")
    git(repo, "branch", "feature")
    ref = repo / ".git" / "refs" / "heads" / "feature"
    assert ref.read_text() == head + "\n"
    assert ref.stat().st_size == 41


# ---------------------------------------------------------------- lesson 2: history


def test_history_rebase_onto_moves_only_the_range_after_a_squash_merge(tmp_path):
    repo = init(tmp_path / "r")
    commit(repo, "base", base="0\n")
    git(repo, "switch", "-q", "-c", "feat-a")
    commit(repo, "a1", a="1\n")
    commit(repo, "a2", a="2\n")
    git(repo, "switch", "-q", "-c", "feat-b")
    b1 = commit(repo, "b1", b="1\n")
    git(repo, "switch", "-q", "main")
    git(repo, "merge", "--squash", "feat-a")
    git(repo, "commit", "-q", "-m", "A (squash)")
    git(repo, "switch", "-q", "feat-b")
    git(repo, "rebase", "-q", "--onto", "main", "feat-a", "feat-b")
    assert out(repo, "log", "--format=%s", "main..feat-b") == "b1"
    assert out(repo, "rev-parse", "feat-b") != b1, "the commit was replayed, so it has a new id"
    assert (repo / "a").read_text() == "2\n" and (repo / "b").read_text() == "1\n"


def test_history_cherry_pick_n_squashes_several_commits_into_one(tmp_path):
    repo = init(tmp_path / "r")
    commit(repo, "base", base="0\n")
    git(repo, "switch", "-q", "-c", "work")
    commit(repo, "w1", one="1\n")
    commit(repo, "w2", two="2\n")
    git(repo, "switch", "-q", "main")
    git(repo, "cherry-pick", "-n", "work~1", "work")
    git(repo, "commit", "-q", "-m", "w1 and w2 together")
    assert out(repo, "rev-list", "--count", "HEAD") == "2"
    assert (repo / "one").exists() and (repo / "two").exists()


def test_history_reverting_a_merge_needs_m1_and_the_branch_cannot_come_back_without_reverting_the_revert(tmp_path):
    repo = init(tmp_path / "r")
    commit(repo, "base", base="0\n")
    git(repo, "switch", "-q", "-c", "feature")
    commit(repo, "feature work", feature="1\n")
    git(repo, "switch", "-q", "main")
    git(repo, "merge", "-q", "--no-ff", "-m", "merge feature", "feature")
    merge = out(repo, "rev-parse", "HEAD")
    refused = git(repo, "revert", "--no-edit", merge, check=False)
    assert refused.returncode != 0 and "-m" in refused.stderr, "a merge has two parents: say which one to keep"
    git(repo, "revert", "--no-edit", "-m", "1", merge)
    assert not (repo / "feature").exists()
    again = git(repo, "merge", "feature").stdout
    assert "Already up to date" in again and not (repo / "feature").exists()
    revert = out(repo, "rev-parse", "HEAD")
    git(repo, "revert", "--no-edit", revert)
    assert (repo / "feature").exists(), "reverting the revert brings the changes back"


def test_history_amend_keeps_the_old_commit_reachable_from_the_reflog(tmp_path):
    repo = init(tmp_path / "r")
    old = commit(repo, "typo in mesage", a="1\n")
    git(repo, "commit", "-q", "--amend", "-m", "fixed message")
    new = out(repo, "rev-parse", "HEAD")
    assert new != old
    assert out(repo, "rev-parse", "HEAD@{1}") == old
    assert git(repo, "cat-file", "-e", old, check=False).returncode == 0


def test_history_force_with_lease_refuses_when_someone_pushed_in_between(tmp_path):
    remote = init(tmp_path / "remote.git", bare=True)
    alice = init(tmp_path / "alice")
    git(alice, "remote", "add", "origin", str(remote))
    commit(alice, "base", a="1\n")
    git(alice, "push", "-q", "-u", "origin", "main")
    bob = tmp_path / "bob"
    git(tmp_path, "clone", "-q", str(remote), str(bob))
    git(bob, "config", "commit.gpgsign", "false")
    # Alice rewrites her last commit, but has not fetched what Bob is about to push.
    commit(bob, "bob pushes", b="2\n")
    git(bob, "push", "-q", "origin", "main")
    git(alice, "commit", "-q", "--amend", "-m", "alice rewrites")
    lease = git(alice, "push", "--force-with-lease", "origin", "main", check=False)
    assert lease.returncode != 0 and "stale info" in lease.stderr
    assert out(remote, "log", "--format=%s", "main").splitlines()[0] == "bob pushes", "Bob's commit is still there"
    assert git(alice, "push", "--force", "origin", "main", check=False).returncode == 0
    assert out(remote, "log", "--format=%s", "main") == "alice rewrites", "plain --force overwrote Bob's commit"


# ---------------------------------------------------------------- lesson 3: workflows


def test_workflows_a_branch_cannot_be_open_in_two_worktrees(tmp_path):
    repo = init(tmp_path / "r")
    commit(repo, "base", a="1\n")
    git(repo, "worktree", "add", "-q", "-b", "hotfix", str(tmp_path / "hotfix"))
    refused = git(repo, "worktree", "add", str(tmp_path / "again"), "main", check=False)
    assert refused.returncode != 0 and "already used by worktree" in refused.stderr
    listing = out(repo, "worktree", "list")
    assert "[main]" in listing and "[hotfix]" in listing


def _lib_and_app(tmp_path: Path) -> tuple[Path, Path]:
    lib = init(tmp_path / "lib")
    commit(lib, "lib v1", lib_py="VALUE = 1\n")
    app = init(tmp_path / "app")
    commit(app, "app", main_py="import vendor\n")
    return lib, app


def test_workflows_a_submodule_records_one_commit_and_is_empty_after_a_plain_clone(tmp_path):
    lib, app = _lib_and_app(tmp_path)
    git(app, "-c", "protocol.file.allow=always", "submodule", "add", "-q", str(lib), "vendor/lib")
    git(app, "commit", "-q", "-m", "add submodule")
    assert (app / ".gitmodules").exists()
    mode, kind, oid = out(app, "ls-tree", "HEAD", "vendor/lib").split("\t")[0].split()
    assert (mode, kind) == ("160000", "commit"), "a gitlink, not a tree"
    assert oid == out(lib, "rev-parse", "HEAD"), "it pins an exact commit, not a branch"
    plain = tmp_path / "plain"
    git(tmp_path, "clone", "-q", str(app), str(plain))
    assert (plain / "vendor" / "lib").is_dir() and not any((plain / "vendor" / "lib").iterdir())
    git(plain, "-c", "protocol.file.allow=always", "submodule", "update", "--init", "--recursive", "-q")
    assert (plain / "vendor" / "lib" / "lib_py").exists()


def _has(tool: str) -> bool:
    """True when `git <tool>` exists (git subtree ships with most, but not all, Git packages)."""
    r = subprocess.run(["git", tool, "-h"], env=ENV, capture_output=True, text=True)
    return "is not a git command" not in r.stderr


@pytest.mark.skipif(not _has("subtree"), reason="git subtree is not installed")
def test_workflows_a_subtree_copies_the_files_and_needs_no_config(tmp_path):
    lib, app = _lib_and_app(tmp_path)
    git(app, "subtree", "add", "-q", "--prefix=vendor/lib", str(lib), "main", "--squash")
    assert (app / "vendor" / "lib" / "lib_py").exists()
    assert not (app / ".gitmodules").exists()
    assert out(app, "ls-tree", "HEAD", "vendor/lib").split()[1] == "tree", "plain files: a clone just has them"


def test_workflows_a_tag_is_not_pushed_with_the_branch(tmp_path):
    remote = init(tmp_path / "remote.git", bare=True)
    repo = init(tmp_path / "r")
    git(repo, "remote", "add", "origin", str(remote))
    commit(repo, "release", a="1\n")
    git(repo, "tag", "-a", "v1.0.0", "-m", "Release 1.0.0")
    git(repo, "push", "-q", "origin", "main")
    assert out(remote, "tag") == "", "git push does not send tags"
    git(repo, "push", "-q", "origin", "v1.0.0")
    assert out(remote, "tag") == "v1.0.0"
    assert out(repo, "rev-parse", "v1.0.0^{commit}") == out(repo, "rev-parse", "main")


def test_workflows_the_site_pins_the_platform_to_a_full_commit_not_a_branch():
    lock = dict(
        line.split("=", 1) for line in (REPO / "platform.lock").read_text().splitlines() if "=" in line and not line.startswith("#")
    )
    assert re.fullmatch(r"[0-9a-f]{40}", lock["sha"]), "a lock file pins an exact commit"
    assert "/" in lock["repo"]


# ---------------------------------------------------------------- lesson 4: hooks and .gitattributes

SECRET_HOOK = """#!/bin/sh
# Block a commit that adds something that looks like an AWS access key.
if git diff --cached -U0 | grep -E 'AKIA[0-9A-Z]{16}' >/dev/null; then
  echo "pre-commit: possible AWS key, commit blocked" >&2
  exit 1
fi
"""


def _repo_with_hook(tmp_path: Path) -> Path:
    repo = init(tmp_path / "r")
    write(repo, ".githooks/pre-commit", SECRET_HOOK)
    (repo / ".githooks" / "pre-commit").chmod(0o755)
    git(repo, "config", "core.hooksPath", ".githooks")
    return repo


def test_hooks_a_pre_commit_hook_in_hookspath_blocks_a_secret(tmp_path):
    repo = _repo_with_hook(tmp_path)
    write(repo, "settings.env", "KEY=AKIAABCDEFGHIJKLMNOP\n")
    git(repo, "add", "settings.env")
    blocked = git(repo, "commit", "-q", "-m", "add settings", check=False)
    assert blocked.returncode != 0 and "commit blocked" in blocked.stderr
    assert git(repo, "rev-parse", "--verify", "HEAD", check=False).returncode != 0, "no commit was created"


def test_hooks_no_verify_bypasses_the_hook_so_the_server_must_check_too(tmp_path):
    repo = _repo_with_hook(tmp_path)
    write(repo, "settings.env", "KEY=AKIAABCDEFGHIJKLMNOP\n")
    git(repo, "add", "settings.env")
    assert git(repo, "commit", "-q", "--no-verify", "-m", "bypass", check=False).returncode == 0


def test_hooks_in_dot_git_are_not_copied_by_clone(tmp_path):
    repo = init(tmp_path / "r")
    write(repo, ".git/hooks/pre-commit", "#!/bin/sh\nexit 1\n")
    (repo / ".git" / "hooks" / "pre-commit").chmod(0o755)
    commit_ok = git(repo, "commit", "-q", "--allow-empty", "-m", "x", check=False)
    assert commit_ok.returncode != 0, "the hook runs in the original repository"
    git(repo, "-c", "core.hooksPath=/dev/null", "commit", "-q", "--allow-empty", "-m", "x")
    clone = tmp_path / "clone"
    git(tmp_path, "clone", "-q", str(repo), str(clone))
    assert not (clone / ".git" / "hooks" / "pre-commit").exists()


def test_hooks_gitattributes_forces_lf_in_shell_scripts(tmp_path):
    repo = init(tmp_path / "r")
    write(repo, ".gitattributes", "*.sh text eol=lf\n")
    write(repo, "run.sh", "echo one\r\necho two\r\n")
    git(repo, "add", ".gitattributes", "run.sh")
    assert "eol: lf" in out(repo, "check-attr", "-a", "run.sh")
    index_view = out(repo, "ls-files", "--eol", "run.sh")
    assert index_view.startswith("i/lf"), f"the index holds LF even though the file has CRLF: {index_view}"
    git(repo, "commit", "-q", "-m", "script")
    assert b"\r" not in git(repo, "cat-file", "-p", "HEAD:run.sh").stdout.encode()


@pytest.mark.skipif(not (PLATFORM / ".pre-commit-config.yaml").exists(), reason="platform-src is not fetched")
def test_hooks_the_platform_pins_the_same_ruff_and_black_in_the_hook_and_in_ci():
    config = yaml.safe_load((PLATFORM / ".pre-commit-config.yaml").read_text(encoding="utf-8"))
    revs = {r["repo"].rsplit("/", 1)[-1]: r["rev"] for r in config["repos"]}
    for name, rev in revs.items():
        assert re.fullmatch(r"v?\d+(\.\d+)+", rev), f"{name}: rev {rev!r} must be a release tag, not a branch"
    ci = (PLATFORM / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    ruff = re.search(r"ruff==([\d.]+)", ci).group(1)
    black = re.search(r"black==([\d.]+)", ci).group(1)
    assert revs["ruff-pre-commit"].lstrip("v") == ruff
    assert revs["black"].lstrip("v") == black


# ---------------------------------------------------------------- lesson 5: large repositories


def _noisy_text(seed: int, lines: int = 2500) -> list[str]:
    out_lines, x = [], seed
    for _ in range(lines):
        x = (x * 1103515245 + 12345) % (2**31)
        out_lines.append(f"{x:08x}{(x * 7919) % (2**31):08x}")
    return out_lines


def test_large_gc_packs_many_versions_of_a_file_with_deltas(tmp_path):
    repo = init(tmp_path / "r")
    lines = _noisy_text(1)
    for i in range(40):
        lines[(i * 37) % len(lines)] = f"edited-{i:04d}"
        commit(repo, f"v{i}", data__txt="\n".join(lines) + "\n")
    loose = int(re.search(r"^size: (\d+)", out(repo, "count-objects", "-v"), re.M).group(1))
    git(repo, "gc", "-q", "--aggressive")
    stats = out(repo, "count-objects", "-v")
    packed = int(re.search(r"^size-pack: (\d+)", stats, re.M).group(1))
    assert re.search(r"^count: 0$", stats, re.M), "no loose objects are left after gc"
    assert packed * 4 < loose, f"40 versions of one 40 KB file should pack to a fraction ({packed} KB vs {loose} KB loose)"


def test_large_a_shallow_clone_has_one_commit(tmp_path):
    src = init(tmp_path / "src")
    for i in range(5):
        commit(src, f"c{i}", a=f"{i}\n")
    clone = tmp_path / "shallow"
    git(tmp_path, "clone", "-q", "--depth", "1", f"file://{src}", str(clone))
    assert out(clone, "rev-parse", "--is-shallow-repository") == "true"
    assert out(clone, "rev-list", "--count", "HEAD") == "1"
    git(clone, "fetch", "-q", "--unshallow")
    assert out(clone, "rev-list", "--count", "HEAD") == "5"


def test_large_partial_clone_with_sparse_checkout_downloads_one_directory(tmp_path):
    src = init(tmp_path / "src")
    commit(src, "all", services__api__app_py="api\n", services__web__app_js="web\n", docs__guide_md="guide\n")
    git(src, "config", "uploadpack.allowFilter", "true")
    clone = tmp_path / "clone"
    git(tmp_path, "clone", "-q", "--filter=blob:none", "--no-checkout", f"file://{src}", str(clone))
    missing = git(clone, "rev-list", "--objects", "--all", "--missing=print").stdout
    assert len([ln for ln in missing.splitlines() if ln.startswith("?")]) == 3, "history and trees are here, blobs are not"
    git(clone, "sparse-checkout", "set", "--cone", "services/api")
    git(clone, "checkout", "-q", "main")
    assert (clone / "services" / "api" / "app_py").read_text() == "api\n"
    assert not (clone / "docs").exists() and not (clone / "services" / "web").exists()
    missing_after = git(clone, "rev-list", "--objects", "--all", "--missing=print").stdout
    assert len([ln for ln in missing_after.splitlines() if ln.startswith("?")]) == 2, "only the blob that was needed came down"


@pytest.mark.skipif(shutil.which("git-lfs") is None, reason="git lfs is not installed")
def test_large_lfs_keeps_a_small_pointer_in_the_repository(tmp_path):
    repo = init(tmp_path / "r")
    git(repo, "lfs", "install", "--local")
    git(repo, "lfs", "track", "*.parquet")
    write(repo, "data.parquet", "x" * 50_000)
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "data")
    pointer = git(repo, "cat-file", "-p", "HEAD:data.parquet").stdout
    assert pointer.startswith("version https://git-lfs.github.com/spec/v1")
    assert re.search(r"^oid sha256:[0-9a-f]{64}$", pointer, re.M) and "size 50000" in pointer
    assert len(pointer) < 200
    assert "filter=lfs" in (repo / ".gitattributes").read_text()


@pytest.mark.skipif(not (PLATFORM / ".pre-commit-config.yaml").exists(), reason="platform-src is not fetched")
def test_large_the_platform_blocks_files_above_two_megabytes_before_they_are_committed():
    config = yaml.safe_load((PLATFORM / ".pre-commit-config.yaml").read_text(encoding="utf-8"))
    hooks = {h["id"]: h for r in config["repos"] for h in r["hooks"]}
    assert hooks["check-added-large-files"]["args"] == ["--maxkb=2048"]


# ---------------------------------------------------------------- lesson 6: recovery


def _history(tmp_path: Path, n: int = 4) -> tuple[Path, list[str]]:
    repo = init(tmp_path / "r")
    ids = [commit(repo, f"c{i}", a=f"{i}\n") for i in range(n)]
    return repo, ids


def test_recovery_reset_hard_is_undone_by_orig_head_or_the_reflog(tmp_path):
    repo, ids = _history(tmp_path)
    git(repo, "reset", "-q", "--hard", "HEAD~2")
    assert out(repo, "rev-parse", "HEAD") == ids[1]
    assert out(repo, "rev-parse", "ORIG_HEAD") == ids[3]
    git(repo, "reset", "-q", "--hard", "ORIG_HEAD")
    assert out(repo, "rev-parse", "HEAD") == ids[3]
    git(repo, "reset", "-q", "--hard", "HEAD~2")
    git(repo, "branch", "rescue", "HEAD@{1}")
    assert out(repo, "rev-parse", "rescue") == ids[3]


def test_recovery_a_deleted_branch_is_found_by_fsck_after_the_reflog_is_gone(tmp_path):
    repo, _ = _history(tmp_path, 2)
    git(repo, "switch", "-q", "-c", "topic")
    topic_tip = commit(repo, "only on topic", t="1\n")
    git(repo, "switch", "-q", "main")
    git(repo, "branch", "-q", "-D", "topic")
    git(repo, "reflog", "expire", "--expire=now", "--all")
    found = git(repo, "fsck", "--lost-found").stdout
    assert f"dangling commit {topic_tip}" in found, "no ref and no reflog entry point at it, but it is still on disk"
    git(repo, "branch", "rescue", topic_tip)
    assert out(repo, "log", "--format=%s", "-1", "rescue") == "only on topic"


def test_recovery_gc_prune_now_after_the_reflog_expired_loses_the_commit_for_good(tmp_path):
    repo, ids = _history(tmp_path, 3)
    lost = ids[2]
    git(repo, "reset", "-q", "--hard", "HEAD~1")
    assert git(repo, "cat-file", "-e", lost, check=False).returncode == 0
    git(repo, "gc", "-q")  # the default grace periods keep it
    assert git(repo, "cat-file", "-e", lost, check=False).returncode == 0
    git(repo, "reflog", "expire", "--expire=now", "--all")
    git(repo, "gc", "-q", "--prune=now")
    assert git(repo, "cat-file", "-e", lost, check=False).returncode != 0, "this is the point of no return"


def test_recovery_a_dropped_stash_can_be_applied_from_its_id(tmp_path):
    repo, _ = _history(tmp_path, 1)
    write(repo, "a", "work in progress\n")
    git(repo, "stash", "-q")
    dropped = git(repo, "stash", "drop").stdout
    sha = re.search(r"\(([0-9a-f]{40})\)", dropped).group(1)
    git(repo, "stash", "apply", sha)
    assert (repo / "a").read_text() == "work in progress\n"


@pytest.mark.skipif(shutil.which("git-filter-repo") is None, reason="git filter-repo is not installed")
def test_recovery_filter_repo_removes_a_file_from_every_commit_and_changes_every_id(tmp_path):
    src = init(tmp_path / "src")
    commit(src, "good", app="1\n")
    commit(src, "oops", secret_env="TOKEN=abc\n")
    commit(src, "later", app="2\n")
    before = out(src, "rev-parse", "HEAD")
    clone = tmp_path / "fresh"
    git(tmp_path, "clone", "-q", str(src), str(clone))  # filter-repo wants a fresh clone
    git(clone, "filter-repo", "--quiet", "--path", "secret_env", "--invert-paths")
    assert out(clone, "log", "--all", "--format=%H", "--", "secret_env") == ""
    assert out(clone, "rev-parse", "HEAD") != before, "the history was rewritten, so every id after the change is new"
    assert "origin" not in out(clone, "remote"), "filter-repo removes origin on purpose, so you cannot push by accident"
    # the "oops" commit only added the file, so it became empty and filter-repo dropped it
    assert out(clone, "log", "--format=%s") == "later\ngood"
    assert not (clone / "secret_env").exists()
