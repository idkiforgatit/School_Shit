# An old cast-iron radiator, 1.1 m wide. It also shows how to build a prop: metres, z up, its front to -y,
# and materials that are named like the paints of the world.
import math

import bpy

IRON = bpy.data.materials.new("gloss #ddd3be")
BRASS = bpy.data.materials.new("metal #a8823e")


def done(thing, material, bevel=0.0):
    thing.data.materials.append(material)
    if bevel:
        thing.modifiers.new("edge", "BEVEL").width = bevel
    bpy.ops.object.shade_auto_smooth(angle=math.radians(50))


def pipe(points, radius, material, sides=8):
    curve = bpy.data.curves.new("pipe", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth, curve.bevel_resolution, curve.resolution_u = radius, sides // 4 - 1, 3
    curve.use_fill_caps = True
    line = curve.splines.new("POLY")
    line.points.add(len(points) - 1)
    for p, at in zip(line.points, points):
        p.co = (*at, 1)
    thing = bpy.data.objects.new("pipe", curve)
    bpy.context.collection.objects.link(thing)
    curve.materials.append(material)


COLUMNS = 14
for i in range(COLUMNS):
    x = (i - (COLUMNS - 1) / 2) * 0.072
    # A loop of two tubes with round shoulders, a little flat
    for y in (-0.055, 0.055):
        pipe([(x, y * 0.35, 0.115), (x, y * 0.9, 0.14), (x, y, 0.19), (x, y, 0.61), (x, y * 0.9, 0.665), (x, y * 0.35, 0.695)], 0.024, IRON)
for z in (0.115, 0.69):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.034, depth=COLUMNS * 0.072 + 0.03, location=(0, 0, z), rotation=(0, math.pi / 2, 0))
    done(bpy.context.object, IRON, 0.006)
for i in (0, COLUMNS - 1):
    x = (i - (COLUMNS - 1) / 2) * 0.072
    for y in (-0.05, 0.05):
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.026, radius2=0.018, depth=0.12, location=(x, y, 0.06))
        done(bpy.context.object, IRON, 0.004)
# The tap and the pipe that comes out of the floor
end = COLUMNS * 0.036 + 0.05
pipe([(end - 0.05, 0, 0.115), (end + 0.02, 0, 0.115), (end + 0.02, 0, 0)], 0.012, BRASS)
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.026, depth=0.05, location=(end + 0.02, 0, 0.165))
done(bpy.context.object, IRON, 0.006)
