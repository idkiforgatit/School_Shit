# Where the textures and models come from

The scans are all CC0 (public domain, no credit required), from [Poly Haven](https://polyhaven.com) and
[ambientCG](https://ambientcg.com). We shrank and recoloured them. Everything else is our own work, made by the scripts
in `art/`. Lettering in pictures is drawn with fonts that come with Windows; no font files are included.

| File | What | Source |
| --- | --- | --- |
| surface-color.webp, surface-shape.webp | floors, walls and cloth | Poly Haven: asphalt_04 (asphalt), pine_bark (bark), weathered_brown_planks (boards), painted_worn_brick (brick), cobblestone_floor_08 (cobbles), concrete_floor_02 (concrete), painted_metal_shutter (corrugated), poly_wool_herringbone (fabric), gingham_check (gingham), gravel_ground_01 (gravel), knitted_fleece (knit), brown_leather (leather), old_linoleum_flooring_01 (lino), wood_floor_worn (planks), rustic_stone_wall_02 (rubble), roof_slates_02 (slate), farm_soil (soil), snow_floor (stone) |
| | | ambientCG: Cardboard004 (card), Carpet016 (carpet), OfficeCeiling001 (ceiling), Tiles133A (ceramic), Metal009 (metal), Plastic013B (paint), Tiles040 (paving), Plaster001 (plaster), Rubber004 (rubber), Terrazzo013 (terrazzo), Wallpaper001A (wallpaper), Wood058 (wood, chipped) |
| | grass, roof tiles | drawn by `art/surfaces.py` |
| leaves.webp | tree, hedge and pot plant leaves | Poly Haven: island_tree_02, potted_plant_01, potted_plant_02 |
| | spruce, poppies, daisies | drawn by `art/foliage.py` |
| clouds.webp | clouds | Poly Haven: kloofendal_48d_partly_cloudy_puresky |
| *-art.webp | posters, photos, screens | drawn by `art/lounge_art.py`, `art/basement_art.py` and `art/props/sheet.py` |
| ../models/plant.glb | pot plant | Poly Haven: potted_plant_02 |
| ../models/person.glb, michael.glb, blot.glb | the people, Michael, Blot | our own, `art/` |
| ../models/basement.glb and basement-*.webp | props | Poly Haven: industrial_wall_lamp, metal_toolbox, plastic_crate_02, power_box_01, sofa_03, vintage_telephone_wall_clock, wooden_lantern_01, worn_metal_rack; the rest is our own, `art/props` |
| ../models/building.glb and building-*.webp | props | Poly Haven: exterior_aircon_unit, power_box_01, security_camera_01; the rest is our own, `art/props` |
| ../models/lounge.glb and lounge-*.webp | props | Poly Haven: GreenChair_01, Sofa_01, Television_01, binder_notebook, boombox, carrot_cake, croissant, electric_stove, sofa_02, vintage_electric_kettle, vintage_microwave, wooden_bookshelf_worn; the rest is our own, `art/props` |
| ../models/rails.glb and rails-*.webp | props | Poly Haven: Barrel_01, boulder_01, caged_hanging_light, hand_truck, industrial_wall_lamp, metal_jerrycan, modular_airduct_rectangular_01, modular_industrial_pipes_01, namaqualand_boulder_02, painted_wooden_bench, utility_box_01, vintage_telephone_wall_clock, wooden_barrels_01, wooden_bucket_01, wooden_crate_01, wooden_crate_02, wooden_lantern_01; the rest is our own, `art/props` |
| ../models/school.glb and school-*.webp | props | Poly Haven: SchoolChair_01, Shelf_01, Television_01, WetFloorSign_01, cardboard_box_01, clipboard, dining_chair_02, fire_alarm, korean_fire_extinguisher_01, metal_office_desk, metal_stool_01, metal_trash_can, modern_arm_chair_01, office_notepads, stationery_supplies, wall_clock; the rest is our own, `art/props` |
| ../models/town.glb and town-*.webp | props | Poly Haven: covered_car, metal_trash_can, modular_street_seating, plastic_monobloc_chair_01, utility_box_01; the rest is our own, `art/props` |
| ../models/yard.glb and yard-*.webp | props | Poly Haven: metal_trash_can, modular_chainlink_fence, modular_street_seating, namaqualand_boulder_02, namaqualand_rocks_01, old_tyre, potted_plant_01, potted_plant_02, tree_stump_01, wine_barrel_01, wooden_bucket_01; the rest is our own, `art/props` |
