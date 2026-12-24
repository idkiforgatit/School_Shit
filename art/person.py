"""Builds the students: public/models/person.glb and public/textures/person-*.webp.

  python art/person.py                 (everything, about ten minutes)
  python art/person.py cap,beanie      (sculpts only these parts again, then writes the files)

Needs numpy, scipy, numba, scikit-image, Pillow, and Blender for one step (set BLENDER to its path).
Every part is sculpted as a formula in art/person/ (body, head, cloth, extra), cut into fine triangles
(thick), thinned out in Blender (thin), and what got lost is painted into one picture of relief (bake).
Hair, faces and clips are written point by point (hair, face, clips). pack puts all of it in the files.
Half-finished parts stay in a temporary folder, for the next time.

Metres, y up, facing z, standing on the origin. components/campus/person.ts dresses people with it.
"""
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
BLENDER = os.environ.get("BLENDER", "blender")


def run(*command):
    subprocess.run([str(c) for c in command], check=True, cwd=HERE / "person")


if __name__ == "__main__":
    work = Path(tempfile.gettempdir()) / "recess-person"
    work.mkdir(exist_ok=True)
    only = sys.argv[1:2]
    run(sys.executable, "thick.py", work, *only)
    thin = work / "thin"
    shutil.rmtree(thin, ignore_errors=True)
    thin.mkdir()
    for f in work.glob("*.thick.npz"):
        if not only or f.name.split(".")[0] in only[0].split(","):
            shutil.copy(f, thin)
    run(BLENDER, "-b", "--factory-startup", "--python-exit-code", "1", "-P", "thin.py", "--", thin)
    for f in thin.glob("*.thin.npz"):
        shutil.copy(f, work)
    run(sys.executable, "bake.py", work, *only)
    run(sys.executable, "pack.py", work, HERE.parent / "public")
