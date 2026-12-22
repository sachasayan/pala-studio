"""Recompute the viewer's local lightmaps using only repository inputs."""

import os, sys, subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
temp = root / ".bake"
temp.mkdir(exist_ok=True)


def run(*args):
    print(*args, flush=True)
    subprocess.run(args, cwd=temp, check=True)


if sys.byteorder != "little":
    raise RuntimeError("The bake requires a little-endian CPU")
run("node", "../bake/read.mjs")
for step in ["geometry", "atlas", "sky"]:
    run(sys.executable, "../bake/" + step + ".py")
for name in ["trace", "soft"]:
    run(
        os.getenv("CXX", "c++"),
        "-O3",
        "-ffast-math",
        "-std=c++17",
        "-pthread",
        "../bake/" + name + ".cpp",
        "-o",
        name,
    )
    run("./" + name)
run(sys.executable, "../bake/compress.py")
