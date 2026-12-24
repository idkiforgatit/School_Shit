"""Runs inside Blender: thins every mesh in a folder (points, triangles, how much to keep, how much each point matters)."""
import sys
from pathlib import Path

import bpy
import numpy as np

for path in sorted(Path(sys.argv[-1]).glob("*.thick.npz")):
    data = np.load(path)
    points, faces, want, care = data["points"], data["faces"], int(data["want"]), data["care"]
    mesh = bpy.data.meshes.new("m")
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3, dtype=np.int32))
    mesh.update()
    ob = bpy.data.objects.new("m", mesh)
    bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new("thin", "DECIMATE")
    mod.ratio = min(1, want / len(faces))
    if care.max() > 0:  # Blender takes away first where the group weighs most
        group = ob.vertex_groups.new(name="g")
        levels = np.round(1 - care, 2)
        for level in np.unique(levels):
            group.add(np.nonzero(levels == level)[0].tolist(), float(level), "REPLACE")
        mod.vertex_group, mod.vertex_group_factor = "g", float(data["strength"])
    out = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    out.calc_loop_triangles()
    p = np.empty(len(out.vertices) * 3, np.float32)
    out.vertices.foreach_get("co", p)
    f = np.empty(len(out.loop_triangles) * 3, np.int32)
    out.loop_triangles.foreach_get("vertices", f)
    np.savez(str(path).replace(".thick.", ".thin."), points=p.reshape(-1, 3).astype(float), faces=f.reshape(-1, 3))
    print("THIN", path.name, len(faces), "->", len(f) // 3)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(mesh)
