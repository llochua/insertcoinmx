#!/usr/bin/env python3
"""Read-only Git asset inventory. Run from a full clone or mirror:
  python3 scripts/audit_asset_storage.py --ref main --ref lab/navidad-gamer-20261130
In a regular clone use origin/main etc. No checkout, fetch, deletion or rewrite.
Output is JSON; sizes are bytes (uncompressed). Git disk size is reported
separately and is NOT comparable directly to the logical blob total.
"""
import argparse
import collections
import json
import subprocess


def git(*args, data=None):
    return subprocess.check_output(["git", *args], input=data)


def tree(ref):
    files = []
    for record in git("ls-tree", "-rlz", ref).split(b"\0"):
        if not record:
            continue
        meta, path = record.split(b"\t", 1)
        _, kind, sha, size = meta.split()
        if kind == b"blob":
            files.append((sha.decode(), int(size), path.decode("utf-8", "replace")))
    return files


def summarize(files):
    groups = collections.defaultdict(lambda: {"files": 0, "bytes": 0})
    extensions = collections.defaultdict(lambda: {"files": 0, "bytes": 0})
    by_hash = collections.defaultdict(list)
    for sha, size, path in files:
        folder = path.split("/", 1)[0] if "/" in path else "(root)"
        extension = path.rsplit(".", 1)[-1].lower() if "." in path.rsplit("/", 1)[-1] else "(none)"
        for bucket, key in ((groups, folder), (extensions, extension)):
            bucket[key]["files"] += 1
            bucket[key]["bytes"] += size
        by_hash[sha].append(path)
    return {
        "files": len(files),
        "bytes": sum(size for _, size, _ in files),
        "unique_blob_bytes": sum(dict((sha, size) for sha, size, _ in files).values()),
        "folders": dict(sorted(groups.items(), key=lambda p: -p[1]["bytes"])),
        "extensions": dict(sorted(extensions.items(), key=lambda p: -p[1]["bytes"])),
        "identical_paths": [paths for paths in by_hash.values() if len(paths) > 1],
        "largest": [{"path": path, "bytes": size, "sha": sha}
                    for sha, size, path in sorted(files, key=lambda f: -f[1])[:30]],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", action="append", help="Ref to compare; default main")
    args = parser.parse_args()
    refs = args.ref or ["main"]
    shallow = git("rev-parse", "--is-shallow-repository").strip() == b"true"
    if shallow:
        parser.error("Full Git history required; use a non-shallow clone or mirror.")
    snapshots = {ref: tree(ref) for ref in refs}
    current = {sha for files in snapshots.values() for sha, _, _ in files}
    objects = git("rev-list", "--objects", "--all")
    metadata = git("cat-file", "--batch-check=%(objectname) %(objecttype) %(objectsize) %(rest)", data=objects)
    baseline = refs[0]
    main_objects = {line.split(b" ", 1)[0].decode() for line in git("rev-list", "--objects", baseline).splitlines()}
    merged_refs = git("for-each-ref", "--merged=" + baseline, "--format=%(refname:short)", "refs/remotes/origin").decode().splitlines()
    unmerged_refs = git("for-each-ref", "--no-merged=" + baseline, "--format=%(refname:short)", "refs/remotes/origin").decode().splitlines()
    historical = []
    total_blob_bytes = 0
    total_blobs = 0
    for line in metadata.splitlines():
        fields = line.split(b" ", 3)
        if len(fields) < 3 or fields[1] != b"blob":
            continue
        sha = fields[0].decode()
        size = int(fields[2])
        path = fields[3].decode("utf-8", "replace") if len(fields) > 3 else ""
        total_blobs += 1
        total_blob_bytes += size
        if sha not in current:
            historical.append((sha, size, path))
    report = {
        "snapshots": {ref: summarize(files) for ref, files in snapshots.items()},
        "reachable_history": {
            "all_local_refs": len(git("for-each-ref", "--format=%(refname)").splitlines()),
            "unique_blob_count": total_blobs,
            "unique_blob_bytes_uncompressed": total_blob_bytes,
            "blobs_not_in_selected_snapshots": len(historical),
            "bytes_not_in_selected_snapshots_uncompressed": sum(size for _, size, _ in historical),
            "largest_outside_selected_snapshots": [
                {"sha": sha, "bytes": size, "example_path": path}
                for sha, size, path in sorted(historical, key=lambda f: -f[1])[:50]
            ],
            "note": "Objects outside selected snapshots may still be needed by other branches or tags. Do not delete based on this report alone.",
        },
        "cleanup_classification": {
            "baseline": baseline,
            "outside_snapshots_reachable_from_baseline_bytes": sum(size for sha, size, _ in historical if sha in main_objects),
            "outside_snapshots_not_reachable_from_baseline_bytes": sum(size for sha, size, _ in historical if sha not in main_objects),
            "merged_remote_refs": [ref for ref in merged_refs if ref not in (baseline, "origin/HEAD")],
            "unmerged_remote_refs": unmerged_refs,
            "note": "Merged is ancestry only, not authorization to delete. Removing refs cannot remove objects still reachable from baseline, tags or PR refs. Byte totals are logical, not expected disk savings.",
        },
        "local_git_disk_stats": git("count-objects", "-vH").decode().strip(),
    }
    print(json.dumps(report, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
