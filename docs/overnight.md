# Overnight log: lighter, faster, better for learning

Started from `main` at `011d723`. Work happens on the branch `claude/sharp-mccarthy-ubm5z4`.

## Where it stands

Old (`011d723`) against new, in turns in the same minutes, milliseconds of the processor's work per frame, median / 95th percentile:

| Place | 4x, alone | 4x, with 15 friends | 6x, alone |
|---|---|---|---|
| Lounge | 9.0 / 11.6 → 6.7 / 10.4 | 18.1 / 22.0 → 14.2 / 17.5 | 25.8 / 29.6 → 18.7 / 22.1 |
| Hall | 7.8 / 10.9 → 5.9 / 8.2 | 19.5 / 24.1 → 14.9 / 21.3 | 21.7 / 26.9 → 17.1 / 21.3 |
| Classroom | 9.0 / 11.3 → 6.4 / 8.6 | 16.9 / 21.3 → 14.2 / 17.9 | 21.4 / 23.8 → 14.2 / 17.9 |
| Yard | 7.9 / 10.4 → 5.9 / 7.7 | 15.2 / 19.6 → 12.8 / 15.5 | 16.1 / 21.6 → 11.9 / 16.2 |
| Basement | 5.9 / 7.1 → 4.8 / 5.6 | 13.0 / 15.2 → 10.1 / 12.3 | 11.0 / 15.2 → 8.0 / 10.5 |
| Rail tunnel | 8.0 / 10.3 → 6.7 / 10.3 | | |

These are other minutes than the ones of the baseline further down, and the machine was about twice as fast in them. An hour earlier the same comparison gave 7.2 → 5.2 for the lounge. **What counts is the difference: 16 to 29% less alone, 16 to 24% less with 15 friends, 21 to 34% less at 6x.**
On a computer screen (1280x720, 4x) it is 22 to 41% less.

| | before | now |
|---|---|---|
| Drawing calls in the lounge, alone / with 15 friends | 121 / 138 | the same |
| Memory (JavaScript), alone / with 15 friends | 251 / 266 MB | 222 / 237 MB |
| Shapes on the graphics chip | 116 MB | 83 MB |
| Memory after five more tours through the whole school | 53 MB in use | 51 MB, not growing |
| Downloaded until you can walk, with the basement | 10.2 MB | 10.2 MB |
| Longest stop you can see while walking round (4x, from two seconds after the start) | 1.9 s | 0.08 s |

**The picture:** the first version against this one, from the same spots by day on a phone screen: basement, both platforms and the secret tunnel 0 to 0.01% of the pixels clearly different, lounge, hall, classroom, yard and cellar 0.02 to 0.5%, all of it people breathing at another moment. At night and in the simpler look it was compared with the version after round 1, with the same result.
(Looking at the pictures themselves at the end showed that the secret tunnel had been dark in the earlier comparisons, which therefore meant nothing. These are new ones, reached on foot.)

**The targets:**

- *6 ms, and 8.3 ms for the slowest 5%, at 4x*: alone, hall, yard and basement are within it, lounge and classroom are just above in this run and were within it an hour before. With 15 friends it is missed on this machine: about twice as much as it should be.
- *No stop above 50 ms while walking*: not quite. Single ones of 50 to 80 ms are left, and one of about 0.1 s while the screen is black on the stairs.
- *120 frames a second on weak devices*: **not shown, and not claimed.** Nothing here has a graphics chip. On a weak one the limit is painting, and no way was found to paint clearly less without a visible difference; only round 8 helps there.

**What to measure on the PC and the phone** (old version against this one, same spot, a minute each):

1. PC, Chrome's developer tools, *Performance*, processor slowed 4 times, lounge: 8.8 ms before. If the difference holds there, about 6.6.
2. The weak integrated graphics chip, whole screen: lounge (37 frames a second before) and yard (45 before). Does it switch to the simpler look after a while, and does that look all right?
3. An ordinary phone with 5 or more real people in the lounge, ten minutes: does it get warm, does it stay smooth?
4. The same phone on mobile data, talking to somebody on Wi-Fi: is the voice quicker, and does it ever hum or crackle?
5. Going to the basement for the first time: any stop on the way?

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
Merging them takes 33 MB off the graphics memory (116 → 83 MB of shapes) and 6% off the time of painting when only the corners count (software, tiny picture). Not one pixel differs. It cost 0.3 s once, at the start (I first thought 0.15), which round 9 made good.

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

### 7. The last stops while you walk

What was left of round 3 were about twelve stops of 50 to 130 ms, all from building the basement while you stand in the lounge. The small steps weren't small: `breathe` started its clock anew at every step, so twenty steps of 3 ms each never let a picture through. Now it counts from the last picture, and joining, dressing and shading the parts are cut into steps too.

The walk through all rooms, 4 times slowed down, as it is now:

| | before tonight | now |
|---|---|---|
| longest stop you can see, from two seconds after the start | 1.9 s | 0.08 s |
| stops over 50 ms in the lounge while the basement is built (two starts) | 12 and 14 (after round 3) | 2 and 1 |
| waiting in the dark when you go to the basement straight after the start | 9.8 s | 7.7 s |

One stop of 0.13 s is still there on the way down, while the screen is black. While you wait in that dark, the steps are longer (`hurry`), so that you don't wait longer for a smoothness you can't see.

### 8. The dark in corners costs half (computers)

The last pass over the picture looked up 34 values for every pixel: sixteen times how dark, and sixteen times how far away. Both now lie in one place, so it looks up 17. That pass alone takes 46% less time (84 → 46 ms at 1280x720, software; how much that is on a real chip has to be measured there).
Compared on one frozen frame in lounge, hall, classroom and yard by day, and in hall and yard at night: no pixel is off by more than 9 of 255, on average 0.1.
Phones and the simpler look don't have this pass, so nothing changes there.

### 9. The start, which I had made slower

A check of everything against the first version showed it: joining the world at the start (rounds 1 and 2) took 0.34 s longer, 1.7 s at 4x. Now:

- Equal corners are looked for within one piece instead of in the whole world, and before they are moved to their place: 0.31 → 0.16 s, tested on the real shapes, taken out of the running game. (One more thing learned: Chrome doesn't make a loop quick when the function around it can pause, so the long loops stand on their own.)
- `dressed`, which lays a surface over each of about 15,000 parts, made four copies of each on the way. Now it writes the result directly: 0.48 → 0.23 s for all of them. Compared part by part: every number is the same to the last bit.

| until you can walk | before tonight | after round 8 | now |
|---|---|---|---|
| no slowdown | 4.3 s | 4.7 s | 4.4 s |
| 4x | 13.2 s | (12.1 → 13.8 s, another minute) | 12.7 s |

So the start is as long as it was. What is left of it is spread over building the rooms, reading files and the first picture; no single thing stands out.

### 10. Measured on a weak chip (26 December, on the PC)

AMD Radeon graphics inside a Ryzen 5 7600, 1280x720, simpler look, no limit on frames; two turns each. Its own clock (`EXT_disjoint_timer_query_webgl2`) told what a picture is made of.

| Place | `011d723` | rounds 1 to 9 | now |
|---|---|---|---|
| Lounge | 53 to 58 a second | 55 to 56 | 67 to 73 |
| Classroom | 74 to 77 | | 97 to 98 |
| Yard | 78 to 83 | | 98 |

- **People took a fifth of the lounge, whatever the size of the picture.** Their shader has one `flat` value, and WebGL takes that from the last corner of a triangle, Windows (Direct3D) from the first: Chrome puts an extra step in between for every triangle. `WEBGL_provoking_vertex` lets it be the first corner: 3.0 ms became 0.9. One call in `stage.ts`. Never use `flat` without it.
- **The shadow of leaves** looked up their picture up to four times for each spot: 0.9 ms became 0.4 (`foliage.ts`).
- **The triangles in the model files** now follow their neighbours, so 5 to 55% fewer corners are worked out twice (`art/order.mjs`, run it after making models).
- The processor of a phone (4x slower), old against new in turns of a second, the fastest quarter of the frames: lounge 9.5 to 7.6 ms, classroom 7.8 to 5.3, yard 4.3 to 3.0.

Tried and dropped, no gain: smoothing edges with fewer looks at the picture, stains only where there are any, shadows of feet only near them. What is left is nearly all paint, and every part of it can be seen.

### Where the painting time goes (for weak graphics chips)

The simpler look that a slow computer gets (lounge, 800x450, painted by software), with one part of the shaders switched off at a time, in turns within one page:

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

- **Rust or WebAssembly**: not tried, because the profile speaks against it. The game's own code is spread over dozens of small things of which none takes 5% of a frame, so there is nothing to move there.

- **A false alarm**: in between, the new version suddenly measured slower than the old one. That was the measuring tool: a second, small renderer for the faces was sometimes made first, and the main picture was then really painted by software. It is fixed there, and the numbers in "Where it stands" come from after that.

From round 2 on, small changes are measured within one page: the change is switched on and off about 30 times in turn, because one start of a browser can be up to 20% faster than the next one of the same version.

What is left of a frame in the lounge without slowdown, 1.6 ms: drawing calls 0.7, three.js looking through the world and the shadow 0.25, the game's own code 0.65. Before round 1 it was 2.7 to 3.3.

## What makes learning work, games fun, and a page feel fake

Every finding is tied to something in the game: **had it** means it was already so, **new** was built this night.
Most of these pages could not be opened from the machine this was written on (its network lets only a few sites through), so the numbers come from their summaries in search results. Look one up before you rely on it.

| What was found | In Recess |
|---|---|
| **Having to remember** beats reading again, and **spreading it over days** beats one long evening. Of ten ways to study, these two got the best marks ([Dunlosky, for teachers](https://www.aft.org/ae/fall2013/dunlosky), [the review](https://www.pubmed.gov/26173288/)). | Had it on the study page: parts and mistakes come back after 1, 3, 7 and 14 days. **New:** the games take part. What you get wrong in any game about your class waits for you, and comes up in the next games, on the plane as well as on the rails, until you knew it on two days. Before, a game forgot it when the page closed. "The idea again" is also only there after your first try: before, you could read it, answer, and count as knowing it. |
| **Mixing topics** instead of finishing one after the other: 61% against 38% right in a surprise test a month later, in 54 maths classes ([the trial](https://ies.ed.gov/use-work/awards/efficacy-study-interleaved-mathematics-practice), [an earlier one by the same people](https://link.springer.com/article/10.3758/s13423-014-0588-3)). You also have to see *which* idea it takes. | The games mix already. **New:** repeating a class asks three questions about each part that is back, all mixed, and not one part after the other. |
| **Saying why** teaches more than saying what: feedback with a reason has about 10 times the effect of "right" or "wrong" (0.49, 0.32 for giving the answer, 0.05; [Van der Kleij](https://scholarlypublications.universiteitleiden.nl/access/item%3A2983255/view), [in plain words](https://hechingerreport.org/three-lessons-from-data-on-the-best-ways-to-give-feedback-to-students/)). | Had it: every wrong answer has a hint of its own, and the way to the right one is shown. |
| **Being sure and wrong** is remembered best once it is put right, but it can come back after a week ([hypercorrection](https://pmc.ncbi.nlm.nih.gov/articles/PMC3079415), [a week later](https://pubmed.ncbi.nlm.nih.gov/21989771/)). | Had it: "Full speed" in the rail chase is a bet on being sure. **New:** the mistake comes back on another day, which is just what the second study asks for. |
| **Multiple choice can teach the wrong answers**, unless you hear what was right ([Butler and Roediger](https://pubmed.ncbi.nlm.nih.gov/18491500/), [more](https://pmc.ncbi.nlm.nih.gov/articles/PMC4094137)). Questions written by AI can have wrong answers that are shorter and vaguer than the right one ([a letter from medical teachers](https://medicine.nus.edu.sg/taps/wp-content/uploads/sites/10/2026/03/LE3898_Hidden-pitfalls-in-AI-generated-MCQs_A-call-for-caution.pdf), an opinion with examples, no measurement). | Had it: what was right is always shown. **New:** a question whose right answer sticks out by its length is thrown away, or picking the longest one would be a way to win. |
| **Knowing has to be the move itself.** Children learned more from a game with the maths inside the fighting than from the same game with a quiz between levels, and when they were free to choose they played it seven times as long ([Habgood and Ainsworth](https://nottingham-repository.worktribe.com/output/23577510)). Others doubt how general that is ([Cutting and Iacovides](https://eprints.whiterose.ac.uk/189921/1/LearningByDoingCuttingAndIacovides090822.pdf)). | Had it: the right balloon is your ammunition, the right arch your boost, the right word burns Blot. **New:** something you once got wrong and know now is worth more: a heart back in the hunt, a bigger boost on the rails. Fixing your gaps is the best way to win. |
| **Rewards you expect kill the fun** of something you liked anyway (128 studies, [Deci, Koestner and Ryan](https://pubmed.ncbi.nlm.nih.gov/10589297/); [others disagree](https://pmc.ncbi.nlm.nih.gov/articles/PMC2731358) on how much). A course with badges and a ranking had less motivated students after 16 weeks than the same course without them (71 students, [Hanus and Fox](https://www.smhp.psych.ucla.edu/pdfdocs/gamil.pdf)). The British children's code tells games not to push children to keep going ([summary](https://techcrunch.com/2020/01/22/uk-watchdog-sets-out-age-appropriate-design-code-for-online-services-to-keep-kids-privacy-safe)). | Had it: no points, badges, streaks or reminders. Stays so. What comes back tomorrow is said once, as a fact, and nothing is lost when you don't come. |
| **Choosing, getting better and belonging** predict how much people like a game, each by itself, and belonging above all when they play with others ([Ryan, Rigby and Przybylski](https://www.doi.org/10.1007/S11031-006-9051-8)). | Had it: you choose what a game asks about, and it gets harder and easier with you. |
| **Laughing is for others**: about 30 times more often in company than alone, and mostly not about jokes ([Provine](https://www.apa.org/monitor/jun06/laughing)). | So a reason to talk is worth more than a funny text. **New:** after a game with friends, each question you missed says once who of you knew something you missed: "Dana got this one. Ask how." |
| **Explaining to a friend** helps the one who explains too (medium effect, mostly when they knew they would have to; [study](https://dspace.library.uu.nl/bitstream/handle/1874/413782/1_s2.0_S0959475220307337_main.pdf?sequence=1)), and children learn more together than alone ([71 studies](https://kclpure.kcl.ac.uk/ws/files/118571156/How_Effective_is_Peer_TENENBAUM_Publishedonline19October2019_GREEN_AAM.pdf)). Everybody holding one piece is not magic by itself: five experiments found nothing ([Stanczak](https://hal.archives-ouvertes.fr/hal-03441734)), others did ([overview](https://www.frontiersin.org/articles/10.3389/fpsyg.2023.1216437/full)). | Had it: the Boss exam gives everybody another clue, and you have to agree. The line above does the same for the other games. |
| **Interesting extras that don't belong** make people learn less (58 studies, [Washington State University](https://news.wsu.edu/press-release/2020/03/19/seductive-details-inhibit-learning)). | Had it: the study page is one sheet with one question. No fun facts were added. |

**What people call AI slop.** In design: the same purple gradients, rounded cards, pills, emoji as icons, and texts that say nothing ([a list](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design), [another](https://builtin.com/articles/ai-design-slop-era); both are opinions). In writing: "it's not just X, it's Y", three things in a row, "plays a key role", praise and summing up ([Wikipedia's guide](https://techcrunch.com/2025/11/20/the-best-guide-to-spotting-ai-writing-comes-from-wikipedia/), [its list](https://flowingdata.com/2025/10/20/signs-of-ai-writing-on-wikipedia/)).
The texts of the screens, the games and the study page were read with that in mind: they are short and plain, so hardly any were rewritten. Where such sentences can come in is the course itself, which Claude writes. **New:** its instructions now name them and forbid them, in English and in Hebrew.

## What was wrong with the learning, and what changed

Every game, a lesson, practising, a test and the Boss exam were read in the code and most of them played by a script in a real browser, with made-up classes in English and Hebrew.

**Was fine and stayed.** Guessing doesn't pay in any game: a wrong balloon gives the other one a paper ball, a wrong word in the hunt costs a heart, a wrong arch makes you crash, and only a first try counts. Every wrong answer has its own explanation.

| What was wrong | Now |
|---|---|
| What you got wrong in a game was forgotten when the page closed, and never got into "My mistakes". What waited there never came up in a game. | One list for games, practising and tests about your class, and every second question of the next game is one of them. (Not the Boss exam: there you answer together. And not the quick topics, which have no class.) |
| Knowing something you once missed was worth no more than anything else. | A heart back in the hunt, a bigger boost on the rails. |
| Repeating went through one part at a time, up to ten questions each. | Three about each part, all mixed, at most five parts. |
| You could read the idea and then answer the question about it, and that counted as knowing. | Only after your first try. |
| A question could be guessed because its right answer was much longer than the others. | Such questions are thrown away when a course is read. |
| Nothing told you that a friend knew what you didn't. | After a race, a duel or hockey: "Dana got this one. Ask how.", once. |
| Phone held sideways, practising: after an answer the question was scrolled away. | Question and explanation on one side, answers on the other, nothing scrolls. |
| Phone held sideways, lesson: the third answer was hidden behind "Hand up". | All answers fit. |
| Phone held sideways, Boss exam: a friend's clue could stand below the edge of the screen while you waited for it. | Smaller letters there, and what is being read out scrolls into view by itself. |
| Railway: "Escape Blot" was cut off on both sides. | Two lines. |

Tried in a real browser: a question missed in one ride was the second question of the next visit; in a race of two the loser saw who knew the answer; nothing was written to the browser's console.

### Ideas, not built

- **Stuck together.** In the hunt, only a friend can see the answers to *your* question, on their phone, and has to describe them without reading them out. Laughing and explaining in one.
- **Bluff.** Everybody writes a wrong answer that sounds right; you win by fooling the others and by finding the real one. Thinking up a good wrong answer takes knowing the right one. Needs a way to keep out bad words.
- **Michael gets it wrong.** Now and then Michael says something false in a lesson, and the class has to catch him. A hamster who blushes is better than a red cross.
- **What nobody knew.** Before a test: the three questions most of you missed this week, without names. For that, mistakes would have to leave everybody's own device, which they don't now, so only if you want that.

### Five things to try with friends

1. A race with at least two people, about real homework. *Watch:* does anybody say out loud how they knew it, after "Ask how"?
2. The hunt, two evenings in a row. *Watch:* does somebody notice that yesterday's mistakes come back, and is it "ha, I know this one" or a groan?
3. The Boss exam with three people in voice. *Watch:* do you argue about the answer, or does one person decide?
4. A lesson with four people. *Watch:* when does the first one look at another screen?
5. Let somebody play who is bad at the topic. *Watch:* do they still have a chance, and do they want another go?
