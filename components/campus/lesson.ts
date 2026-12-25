// A lesson: what Michael says, writes and asks. Plain data plus a pure reducer. The one here is ours, the ones about your own material are Claude's (teacher.ts).
import { createQuiz, own, type Topic } from "./questions";
import { type Lang, later, spoken, t } from "./say";

/** An answer without a hint is the correct one. */
type Answer = { label: string; hint?: string };

export type Beat = {
  say: string;
  /** A line Michael adds to the board while saying this. */
  board?: string;
  /** Makes this beat a question: the lesson waits here for the student. */
  answers?: Answer[];
  /** Who raises a hand if the student hasn't after a while. */
  friend?: string;
};

const write = (): Beat[] => [
  { say: t("Hi everyone, I'm Michael. Today we find x. Here is our problem."), board: "3x + 5 = 20" },
  {
    say: t("What should we do first? Raise your hand if you know."),
    friend: "Maya",
    answers: [
      { label: t("Subtract 5") },
      { label: t("Divide by 3"), hint: t("That can work, but it gives messy fractions. What would undo the + 5?") },
    ],
  },
  { say: t("Yes. Take 5 away from both sides."), board: "3x = 15" },
  {
    say: t("Now how do we get x by itself?"),
    friend: "Leo",
    answers: [
      { label: t("Subtract 3"), hint: t("Not quite. 3x means 3 times x. What undoes times 3?") },
      { label: t("Divide by 3") },
    ],
  },
  { say: t("x is 5. Check it: 3 times 5, plus 5, is 20. Nice work, everyone."), board: "x = 5" },
];
const written: Partial<Record<Lang, Beat[]>> = {};
/** Our own lesson in the language of now, the same list every time. */
export const ourBeats = () => (written[spoken()] ??= write());

/** A short lesson of questions, for a subject we wrote none for. */
export function askingBeats(topic: Topic): Beat[] {
  const { next } = createQuiz(topic, 1);
  return [
    { say: t`Hi everyone, I'm Michael. Today: ${topic.name}. Raise your hand when you know something.`, board: topic.name },
    ...[1, 2, 3].flatMap((): Beat[] => {
      const { ask, options, why } = next();
      return [{ say: ask, answers: options.slice(0, 4).map(({ text, hint }) => ({ label: text, hint })) }, { say: why }];
    }),
    { say: t("That was it for today. Nice work, everyone.") },
  ];
}

export type LessonState = { beats: Beat[]; beat: number; say: string; hand: boolean; friend?: string };

/** `next` is Michael moving on unasked; `wait` is nobody raising a hand for a while; `learn` is another lesson. */
export type LessonAction = "next" | "wait" | "hand" | "restart" | { answer: string } | { learn: Beat[] };

const at = (beats: Beat[], beat: number): LessonState => ({ beats, beat, say: beats[beat].say, hand: false });

export const START = at(ourBeats(), 0);

/** What the board has room for: the last three lines. */
export const boardLines = ({ beats, beat }: LessonState) => beats.slice(0, beat + 1).flatMap((b) => b.board ?? []).slice(-3);

export function lesson(state: LessonState, action: LessonAction): LessonState {
  const { beats, beat } = state;
  const { say, answers, friend = beat % 2 ? later("Maya") : later("Leo") } = beats[beat];
  if (action === "restart") return at(beats, 0);
  if (action === "next") {
    // A hand raised early stays up, so the answers show as soon as Michael asks
    return answers || beat === beats.length - 1 ? state : { ...at(beats, beat + 1), hand: state.hand };
  }
  if (action === "hand") {
    const hand = !state.hand;
    return { ...state, hand, say: hand && answers ? t("Go ahead, what's your idea?") : say };
  }
  if (action === "wait") {
    if (!answers || state.hand || state.friend) return state;
    return { ...state, friend, say: t`${t(friend)} has an idea too. I'll wait a little longer for you. ${own(say)}` };
  }
  if ("learn" in action) return action.learn === beats ? state : at(action.learn, 0);
  const answer = state.hand && answers?.find((a) => a.label === action.answer);
  if (!answer) return state;
  return answer.hint ? { ...state, say: answer.hint } : at(beats, beat + 1);
}
