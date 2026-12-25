# Overnight log: lighter, faster, better for learning

Started from `main` at `011d723`. Work happens on the branch `claude/sharp-mccarthy-ubm5z4`.

## How it is measured

Playwright with Chromium on a cloud machine **without a graphics card**, a phone-sized touch screen (740x340, pixel ratio 2), with the processor slowed 4 or 6 times.
Nearly nothing is painted while measuring (rasterizer discard), so the numbers are the processor's work per frame: the game's code, three.js and handing the work to the driver.
They are not frame rates and say nothing about how fast a graphics chip paints.

- The machine is shared and its speed changes by half within minutes. So the old and the new version always run **in turns** in the same minute, and each turn is scaled by a small reference loop that runs next to it. Only the difference between two columns means anything.
- This machine is about twice as slow as the PC of the first measurement: the lounge took 8.8 ms there and takes 17 to 18 ms here, for the same code at the same slowdown. The target of 6 ms there is about 12 ms here.
- Pictures are compared from the same spots with time standing still, pixel by pixel, for phones and computers, by day, at night, and with simpler drawing.

## Baseline (`011d723`), milliseconds per frame

| Place | 4x, alone: median / p95 | 4x, with 15 friends | 6x, alone | Drawing calls alone / 15 | Triangles alone / 15 |
|---|---|---|---|---|---|
| Lounge | 18.3 / 27.4 | 19.0 / 24.4 | 20.9 / 29.2 | 121 / 138 | 623k / 798k |
| Hall | 18.1 / 27.6 | 17.0 / 22.5 | | 125 / 146 | 620k / 836k |
| Classroom | 16.6 / 23.5 | 16.8 / 28.6 | 19.7 / 26.1 | 90 / 107 | 533k / 718k |
| Yard | 16.4 / 24.7 | 17.3 / 23.5 | 19.6 / 25.4 | 74 / 96 | 519k / 742k |
| Basement | 11.3 / 19.4 | 13.7 / 17.5 | | 47 / 59 | 161k / 317k |

54 shader programs, 250 MB of JavaScript memory (266 with 15 friends), 8.8 MB downloaded until you can walk and 10.2 MB with the basement.

What the processor does in a frame in the lounge (without slowdown, 3.9 ms): three.js drawing 2.8 (of which working out matrices 0.66 and setting up materials 1.1), the game's own code 0.8, name tags 0.3.

## Rounds

### 1. What never moves is one list (`still.ts`)

1454 objects were in the world, 592 of them empty groups left over from joining props, and three.js looked at all of them in every frame. Every mesh also had its own buffers, so each drawing call set up everything again.
Now everything that never moves shares one list of corners and stands in the world itself. Two pieces with the same material in a row cost one bare drawing call, and empty groups are skipped.

| 4x, median | alone | with 15 friends |
|---|---|---|
| Lounge | 18.3 → 15.0 | 19.0 → 15.7 |
| Hall | 18.1 → 14.6 | 17.0 → 14.4 |
| Classroom | 16.6 → 14.9 | 16.8 → 16.9 |
| Yard | 16.4 → 14.3 | 17.3 → 14.8 |
| Basement | 6.9 → 5.1 (another minute) | 13.7 → 12.7 |

6x: lounge 20.9 → 15.6, classroom 19.7 → 14.9, yard 19.6 → 15.6. Pictures: the same (less than 0.2% of the pixels differ, on people who breathe).
A first version drew the lawn in the lounge, because three.js calls its instanced meshes plain meshes too; the picture comparison caught it.
A script played every game and used every thing to see that nothing in the list is ever moved.
