// The air hockey table you see: puck, mallets and your hand. The rules are in hockey.ts.
import * as T from "three";
import { createHockey, type News } from "./hockey";
import type { Match } from "./match";
import { HOCKEY } from "./plan";
import { dye, prop } from "./props";
import type { Question } from "./questions";
import { sounds } from "./sounds";
import type { Stage } from "./stage";
import { strike } from "./piano-sound";

export type Rink = ReturnType<typeof createRink>;

export function createRink(stage: Stage, next: () => Question, skill: number, tell: (news: News) => void, match?: Match) {
  const game = createHockey(next, skill, match);
  const table = new T.Group();
  table.position.set(HOCKEY.x, HOCKEY.y, HOCKEY.z);
  const puck = prop(table, "basement/puck", [0, 0, 0]);
  // Yours is yellow, the other one blue
  const mallets = ["#f2a81d", "#3f86c6"].map((tint) => {
    const mallet = prop(table, "basement/mallet", [0, 0, 0]);
    mallet.traverse((node) => {
      if (node instanceof T.Mesh && node.geometry.attributes.color) node.geometry = dye(node.geometry.clone(), tint);
    });
    return mallet;
  });
  stage.room.add(table);

  const hand = { x: 0, z: (HOCKEY.long / 2) * 0.7 };
  const flat = new T.Plane(new T.Vector3(0, 1, 0), -HOCKEY.y);
  const hit = new T.Vector3();
  const react = (all: News[]) => {
    for (const news of all) {
      if (news.kind === "hit") sounds.clack(0.4 + news.hard);
      if (news.kind === "goal") sounds.whoosh();
      if (news.kind === "right" || (news.kind === "settled" && news.who === 0 && !news.hint)) for (const [i, note] of [7, 11, 14].entries()) setTimeout(() => strike(note)(), i * 70);
      if (news.kind === "wrong" || ((news.kind === "settled" || news.kind === "missed") && news.who === 0 && news.hint)) sounds.wrong();
      tell(news);
    }
  };
  return {
    game,
    /** Your hand goes to a client pixel. */
    aim(x: number, y: number) {
      if (!stage.ray(x, y).intersectPlane(flat, hit)) return;
      hand.x = hit.x - HOCKEY.x;
      hand.z = hit.z - HOCKEY.z;
    },
    answer: (i: number) => react(game.answer(i)),
    /** Every frame. `right` and `ahead` are the keys, -1 to 1. */
    tick(delta: number, right: number, ahead: number) {
      if (right || ahead) {
        const [me] = game.mallets;
        hand.x = me.x + right * 0.16;
        hand.z = me.z - ahead * 0.16;
      }
      react(game.tick(delta, hand));
      puck.position.set(game.seen.x, 0, game.seen.z);
      puck.visible = !game.asking && !game.over;
      for (const [i, { x, z }] of game.mallets.entries()) mallets[i].position.set(x, 0, z);
    },
    dispose() {
      stage.room.remove(table);
      for (const mallet of mallets) mallet.traverse((node) => node instanceof T.Mesh && node.geometry.dispose()); // the puck belongs to props.ts
    },
  };
}
