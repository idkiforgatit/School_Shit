// Whether this computer is too slow for the whole picture. It takes its time to be sure: loading, a hitch or another program must not take anything away from you.
const SLOW = 26; // ms for a picture
const STRETCH = 2000; // ms, and the middle one of its pictures counts
const MINUTE = 30; // stretches

const middle = (all: number[]) => [...all].sort((a, b) => a - b)[all.length >> 1];

/**
 * Tell what you get how long every picture took, or nothing for one that doesn't count.
 * `simplify` switches to a simpler picture and back, `remember` is for the next visits.
 */
export function createJudge(simplify: (on: boolean) => void, remember: () => void) {
  let frames: number[] = [];
  let took = 0;
  let last: number[] = []; // the middles of the last stretches
  let state: "whole" | "trying" | "simple" | "done" = "whole";
  let before = 0; // how slow it was
  let twice = false;
  const go = (to: typeof state) => void ([state, last] = [to, []]);
  const sure = () => {
    remember();
    go("done");
  };
  return (ms?: number) => {
    if (state === "done") return;
    if (ms === undefined) return void ([frames, took] = [[], 0]);
    frames.push(ms);
    took += ms;
    if (took < STRETCH) return;
    last.push(middle(frames));
    [frames, took] = [[], 0];
    if (state === "whole") {
      last = last.slice(-6);
      const slow = last.filter((v) => v > SLOW).length;
      if (last.length === 6 && !slow) twice = false;
      if (slow < 5) return;
      before = middle(last);
      simplify(true);
      if (twice) return sure();
      twice = true;
      go("trying");
    } else if (state === "trying") {
      if (last.length < 4) return;
      if (middle(last.slice(1)) < before * 0.85) return go("simple");
      simplify(false); // that was no use: something else holds it up, or the screen itself shows no more
      go("done");
    } else if (last.length === MINUTE) {
      if (middle(last.slice(-5)) > SLOW * 0.75) return sure();
      simplify(false); // perhaps something else kept it busy
      go("whole");
    }
  };
}
