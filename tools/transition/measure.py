#!/usr/bin/env python3
"""Measure paired cold loads, first parses and warmed parses on Linux."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import select
import selectors
import statistics
import subprocess
import sys
import time

WORKER = Path(__file__).with_name("measure-worker.js").resolve()
CLOCK_TICKS = os.sysconf("SC_CLK_TCK")
WARM_TEXTS = {"lojban": "mi klama", "eberban": "di a mi"}
PHASES = ("load", "first", "parse")
FIELDS = ("expect", "verdict", "stage", "at", "error", "errors", "ties", "words", "brackets", "warnings", "values")


def positive(text):
    value = float(text)
    if not math.isfinite(value) or value <= 0:
        raise argparse.ArgumentTypeError("give a finite number greater than zero")
    return value


def pairs(text):
    count = int(text)
    if count < 1:
        raise argparse.ArgumentTypeError("give at least one pair")
    return count


def options():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("language", choices=("javascript", "rust"))
    parser.add_argument("texts", type=Path)
    parser.add_argument("--base-language", choices=("javascript", "rust"))
    parser.add_argument("--pairs", type=pairs, default=10)
    parser.add_argument("--id", action="append", help="measure only this ID (repeatable)")
    parser.add_argument("--timeout", type=positive, default=120)
    parser.add_argument("--wall-ratio", type=positive, help="ratio limit for elapsed and processor time")
    parser.add_argument("--rss-ratio", type=positive)
    parser.add_argument("--max-seconds", type=positive)
    parser.add_argument("--max-rss-kib", type=positive)
    parser.add_argument("--base-notation", choices=("49", "50"), default="49")
    parser.add_argument("--candidate-notation", choices=("49", "50"), default="50")
    parser.add_argument("--base-worker", type=Path)
    parser.add_argument("--candidate-worker", type=Path)
    args = parser.parse_args()
    args.base_language = args.base_language or args.language
    if args.base_language == "rust" and not args.base_worker:
        parser.error("give --base-worker for Rust")
    if args.language == "rust" and not args.candidate_worker:
        parser.error("give --candidate-worker for Rust")
    if args.language == "rust":
        default_ratio = 0.5 if args.base_language == "javascript" else 1.25
    else:
        default_ratio = 1.5
    args.wall_ratio = args.wall_ratio or default_ratio
    args.rss_ratio = args.rss_ratio or default_ratio
    return args


def output(record):
    print(json.dumps(record, ensure_ascii=False), flush=True)


def receive(proc, selector, phase, deadline):
    line = bytearray()
    while True:
        if not selector.select(max(0, deadline - time.monotonic())):
            raise RuntimeError(f"timeout waiting for {phase}")
        chunk = os.read(proc.stdout.fileno(), 65536)
        if not chunk:
            raise RuntimeError(f"worker stopped before {phase} (status {proc.poll()})")
        line.extend(chunk)
        if line.endswith(b"\n"):
            break
    record = json.loads(line)
    if not isinstance(record, dict) or record.get("phase") != phase:
        raise RuntimeError(f"expected worker message for {phase}, got {record!r}")
    return record


def send(proc, value, deadline):
    data = memoryview(json.dumps(value, ensure_ascii=True).encode() + b"\n")
    fd = proc.stdin.fileno()
    while data:
        if not select.select([], [fd], [], max(0, deadline - time.monotonic()))[1]:
            raise RuntimeError("timeout sending input to worker")
        try:
            data = data[os.write(fd, data):]
        except BlockingIOError:
            continue


def peak(proc):
    for line in (proc / "status").read_text().splitlines():
        if line.startswith("VmHWM:"):
            label, size, unit = line.split()
            if unit == "kB" and int(size) > 0:
                return int(size)
    raise RuntimeError(f"worker {proc.name} has no peak RSS")


def processor_ticks(proc):
    # After the command name, the first item is field 3. Fields 14 and 15
    # give user and system processor time for the worker's threads.
    fields = (proc / "stat").read_text().rsplit(")", 1)[1].split()
    return int(fields[11]) + int(fields[12])


def check_output(expected, actual):
    if not isinstance(actual, dict):
        raise RuntimeError("worker did not return an outcome")
    for key in FIELDS:
        if key in ("warnings", "values") and key not in expected:
            continue
        want, got = expected.get(key), actual.get(key)
        if key == "errors" and isinstance(want, list) and isinstance(got, list):
            got = [{k: v for k, v in entry.items() if k != "stage" or i >= len(want) or "stage" in want[i]}
                   for i, entry in enumerate(got)]
        if want != got:
            raise RuntimeError(f"wrong {key}: expected {want!r}, got {got!r}")


def measure(command, tree, row, expected, config):
    with subprocess.Popen(command, cwd=tree, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        os.set_blocking(proc.stdin.fileno(), False)
        with selectors.DefaultSelector() as selector:
            selector.register(proc.stdout, selectors.EVENT_READ)
            try:
                receive(proc, selector, "ready", time.monotonic() + config.timeout)
                measurements = {}
                process_stats = Path("/proc") / str(proc.pid)
                for phase, ack, message in (("load", "loaded", row), ("first", "first-parsed", "first"),
                                            ("parse", "parsed", "parse")):
                    if phase == "parse":
                        deadline = time.monotonic() + config.timeout
                        send(proc, "collect", deadline)
                        receive(proc, selector, "collected", deadline)
                    # Each phase starts with the resident memory of the worker.
                    (process_stats / "clear_refs").write_text("5\n")
                    ticks = processor_ticks(process_stats)
                    start = time.monotonic()
                    deadline = start + config.timeout
                    send(proc, message, deadline)
                    receive(proc, selector, ack, deadline)
                    wall = time.monotonic() - start
                    cpu = (processor_ticks(process_stats) - ticks) / CLOCK_TICKS
                    measurements[phase] = {"seconds": wall, "cpu_seconds": cpu, "rss_kib": peak(process_stats)}
                deadline = time.monotonic() + config.timeout
                send(proc, "output", deadline)
                outcome = receive(proc, selector, "output", deadline)
                tail, _ = proc.communicate(timeout=config.timeout)
                if proc.returncode or tail:
                    raise RuntimeError(f"worker ended with status {proc.returncode} and extra output {tail!r}")
                check_output(expected, outcome.get("outcome"))
                return measurements
            finally:
                if proc.poll() is None:
                    proc.kill()


def read_rows(raw, base):
    rows = [json.loads(line) for line in raw.decode("utf-8").split("\n") if line.strip()]
    ids = set()
    sources = {}
    for index, row in enumerate(rows):
        name = row.get("id")
        if not isinstance(name, str) or not name or name in ids:
            raise ValueError(f"invalid or duplicate text ID {name!r}")
        ids.add(name)
        if "file" in row:
            filename = base / row["file"]
            if filename not in sources:
                records = [json.loads(line) for line in filename.read_text(encoding="utf-8").split("\n") if line.strip()]
                sources[filename] = {record["id"]: record for record in records}
            if name not in sources[filename]:
                raise ValueError(f"{name}: missing from {filename}")
            rows[index] = row = sources[filename][name] | row
        if not isinstance(row.get("text"), str) or not isinstance(row.get("pipeline"), str):
            raise ValueError(f"{name}: each text needs a pipeline and text")
        warm = row.get("warm", WARM_TEXTS.get(row["pipeline"].split("/", 1)[0]))
        if not isinstance(warm, str):
            raise ValueError(f"{name}: give the first parse text in warm")
        row["warm"] = warm
        for side in ("base", "candidate"):
            expected = row | row.get(side, {})
            if expected.get("expect") not in ("accept", "reject"):
                raise ValueError(f"{name}: each text needs a verdict for {side}")
            if expected["expect"] == "accept" and not {"verdict", "brackets"} <= expected.keys():
                raise ValueError(f"{name}: an accepted text needs verdict and brackets for {side}")
    if not rows:
        raise ValueError("no measurement texts")
    return rows


def test_limits(id, results, config):
    failed = False
    for phase in PHASES:
        for metric, aggregate, ratio_limit, absolute in (
            ("seconds", statistics.median, config.wall_ratio, config.max_seconds),
            ("cpu_seconds", statistics.median, config.wall_ratio, config.max_seconds),
            ("rss_kib", max, config.rss_ratio, config.max_rss_kib),
        ):
            series = [[run[phase][metric] for run in results[side]] for side in ("base", "candidate")]
            base, candidate = map(aggregate, series)
            ratio = candidate / base if base else None
            if phase == "first":
                ratio_limit, absolute = None, None
            excess = (ratio_limit is not None and candidate > ratio_limit * base
                      or absolute is not None and max(series[1]) > absolute)
            output({"id": id, "phase": phase, "metric": metric, "base": base, "candidate": candidate,
                    "ratio": ratio, "limit": ratio_limit, "absolute_limit": absolute, "excess": excess})
            failed |= excess
    return failed


def main(config):
    raw = config.texts.read_bytes()
    trees = {"base": config.base.resolve(), "candidate": config.candidate.resolve()}
    rows = read_rows(raw, trees["base"])
    if config.id:
        rows = [row for row in rows if row["id"] in config.id]
        if {row["id"] for row in rows} != set(config.id):
            raise ValueError("a requested text ID is missing")
    versions = {"base": config.base_notation, "candidate": config.candidate_notation}
    executables = {"base": config.base_worker, "candidate": config.candidate_worker}
    commands = {}
    revisions = {}
    for side, tree in trees.items():
        revisions[side] = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=tree, text=True).strip()
        executable = executables[side]
        commands[side] = ([str(executable.resolve())] if executable else ["node", "--expose-gc", str(WORKER)]) + [str(tree), versions[side]]
    inputs = json.dumps(rows, sort_keys=True, separators=(",", ":")).encode()
    output({"revisions": revisions, "notations": versions, "base_language": config.base_language,
            "candidate_language": config.language,
            "texts_sha256": hashlib.sha256(inputs).hexdigest(), "pairs": config.pairs})

    failed = False
    for row in rows:
        id = row["id"]
        request = {field: row[field] for field in ("pipeline", "text", "warm", "features", "withoutFeatures") if field in row}
        results = {"base": [], "candidate": []}
        for pair in range(config.pairs):
            order = ("base", "candidate") if pair % 2 == 0 else ("candidate", "base")
            for side in order:
                try:
                    readings = measure(commands[side], trees[side], request, row | row.get(side, {}), config)
                except (RuntimeError, OSError, ValueError, subprocess.SubprocessError) as error:
                    raise RuntimeError(f"{id}, pair {pair + 1}, {side}: {error}") from error
                output({"id": id, "pair": pair + 1, "side": side, **readings})
                results[side].append(readings)
        failed |= test_limits(id, results, config)
    return int(failed)


if __name__ == "__main__":
    try:
        sys.exit(main(options()))
    except (RuntimeError, ValueError, OSError, subprocess.SubprocessError) as error:
        print(error, file=sys.stderr)
        sys.exit(1)
