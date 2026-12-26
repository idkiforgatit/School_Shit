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

### 2. Corners that are the same are kept once

A third of the 1.6 million corners in the lists were exact copies (triangles that share an edge had their own each).
Merging them takes 33 MB off the graphics memory (116 → 83 MB of shapes) and 6% off the time of painting when only the corners count (software, tiny picture). Not one pixel differs. It costs about 0.15 s once, at the start.

### 3. No more freezes while you walk

A walk through all rooms from a fresh start, 4 times slowed down, listing everything that stops the picture:

| | before | after |
| --- | --- | --- |
| longest stop (the basement being built when you come near its stairs) | 1.9 s | 0.2 s |
| sounds being worked out in the first 8 seconds | about 12 stops of 70 to 240 ms | none |

- The basement, both platforms and the secret tunnel are built in small steps with pictures in between (`breathe` in `kit.ts`). The soft shade under the furniture and the joining of shapes were also made about three times as quick.
- All 170 sounds are now worked out by a worker next to the game (`sound-worker.ts`). They are the same to the last number (checked by fingerprint).
- Pictures of the basement, the old station, the shelf and the tunnel: not one pixel differs.

The computer this was measured on is about half as fast as the owner's PC, so there the 0.2 s is about 0.1 s.

### 4. Name tags, what is in sight, and the computer's friends

- The page was laid out again for every name tag, because each one was measured right after the one before it had moved. Now all are measured first: 5.4% → 2.5% of a frame.
- Whether a piece of a list is in sight no longer needs matrices, because the pieces stand in the world itself: 4.4% → 2.3%.
- The computer's friends move their bones less often when they are far away or out of sight, as real ones already did.

### 5. Voices arrive sooner

What was slow was not the line but the player at the other end. After each hiccup it stayed further behind, up to a quarter of a second, and caught up by playing 3% faster, which takes seconds.
The new one (`public/sound/voice.js`) counts how late packets come and stays only as far behind as 97% of them need. When a packet is missing it hums on for up to 50 ms, and when they come in a heap it leaves out single waves of the voice, so nobody's pitch changes. The compressor behind it held every voice back for 6 ms; a curve that only bends the loudest peaks does the same job at once.

From mouth to ear, in a real browser and through the real server, over simulated lines (milliseconds, median, without what a microphone and a speaker need):

| Line | before | after |
|---|---|---|
| good (20 ms there and back) | 44 | 34 |
| Wi-Fi that holds everything up now and then (30 ms, 0.3% lost) | 160 | 97 |
| mobile (60 ms, 1% lost) | 206 | 168 |

In a simulation of a whole minute of speech, less of it is missing too: silent gaps on that Wi-Fi 3.5% → 2.0% of the time (and 2.8% hummed), on a bad line 11.2% → 7.9%. Half a second after a hold-up of 0.15 s a voice used to be 154 ms behind, now 47 ms.
The lines are a model, not real Wi-Fi: the differences count, not the exact numbers.

**Movement of friends**: measured the same way, somebody who starts, stops and turns is seen 2 to 4 cm from where they really are (95% within 6 to 16 cm). There was nothing left to gain, so it stayed as it is.

Not built: sending every packet over two lines at once. On a line that loses packets it would take another 45 to 80 ms off, but on Wi-Fi hardly anything, and it doubles the traffic.

### 6. The switch to simpler drawing no longer goes by one bad moment (`slow.ts`)

It used to add up slow pictures until there were 2.5 seconds of them, so a program in the background was enough, and then it stayed for three days. Now:

- The middle of every 2 seconds counts, so a hitch counts for nothing. Five of six such stretches in a row have to be slower than 26 ms.
- Then it **tries** the simpler picture. If that isn't at least 15% faster, the graphics chip was not the reason, and the whole picture comes back and stays.
- If it helps, it looks again after a minute: when everything runs well by then, the whole picture comes back once. Only when it is slow a second time, or still slow with the simpler picture, is it kept for the next visits.

In a real browser, on a clock that was turned by hand for two minutes:

| what happened | what it did |
|---|---|
| every picture takes 32 ms, whatever is drawn (another program, or a screen that shows 30 a second) | tried it for 8 seconds, went back for good, kept nothing |
| 32 ms, and 20 ms with the simpler picture | stayed simple, and remembered it |
| 6 slow seconds of every 30 (loading) | never switched |

### Where the painting time goes (for weak graphics chips)

The classic look of a computer (lounge, 800x450, painted by software), with one part of the shaders switched off at a time, in turns within one page:

| without | time of painting |
|---|---|
| all of the material (one flat colour) | -56% |
| light from the surroundings | -11% |
| the relief of surfaces | -6% |
| stains and wear | -4% |
| shadows of the sun | -4% |
| corners getting darker | -3% |
| lamps | -3% |

No single part stands out, and each of them is something you see. Software is also no judge of a real chip: texture lookups cost far more there. So nothing was taken away here; see the end for what to measure on the real one.

### Tried and dropped

- **`WEBGL_multi_draw`** for pieces in a row (one call for many pieces): no gain in the page (+5%, within noise), and the browser's graphics process took three to four times as long.

- **Sorting by shader program** on phones (41 → 31 program changes a frame) and **own shadow materials** for people and doors, so that nothing changes its program within a frame: no difference in the page (0.3%, 95% sure between -2.4 and 3.4%) nor in the browser's graphics process.

From round 2 on, small changes are measured within one page: the change is switched on and off about 30 times in turn, because one start of a browser can be up to 20% faster than the next one of the same version.

What is left of a frame in the lounge without slowdown, 1.6 ms: drawing calls 0.7, three.js looking through the world and the shadow 0.25, the game's own code 0.65. Before round 1 it was 2.7 to 3.3.
