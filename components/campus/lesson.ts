// The scripted lesson, until Michael is a real AI. Plain data plus a pure reducer.

/** An answer without a hint is the correct one. */
type Answer = { label: string; hint?: string };

type Beat = {
  say: string;
  /** A line Michael adds to the board while saying this. */
  board?: string;
  /** Makes this beat a question: the lesson waits here for the student. */
  answers?: Answer[];
  /** Who raises a hand if the student hasn't after a while. */
  friend?: string;
};

export const BEATS: Beat[] = [
  { say: "Hi everyone, I'm Michael. Today we find x. Here is our problem.", board: "3x + 5 = 20" },
  {
    say: "What should we do first? Raise your hand if you know.",
    friend: "Maya",
    answers: [
      { label: "Subtract 5" },
      { label: "Divide by 3", hint: "That can work, but it gives messy fractions. What would undo the + 5?" },
    ],
  },
  { say: "Yes. Take 5 away from both sides.", board: "3x = 15" },
  {
    say: "Now how do we get x by itself?",
    friend: "Leo",
    answers: [
      { label: "Subtract 3", hint: "Not quite. 3x means 3 times x. What undoes times 3?" },
      { label: "Divide by 3" },
    ],
  },
  { say: "x is 5. Check it: 3 times 5, plus 5, is 20. Nice work, everyone.", board: "x = 5" },
];

export type LessonState = { beat: number; say: string; hand: boolean; friend?: string };

/** `next` is Michael moving on unasked; `wait` is nobody raising a hand for a while. */
export type LessonAction = "next" | "wait" | "hand" | "restart" | { answer: string };

const at = (beat: number): LessonState => ({ beat, say: BEATS[beat].say, hand: false });

export const START = at(0);

export const boardLines = (beat: number) => BEATS.slice(0, beat + 1).flatMap((b) => b.board ?? []);

export function lesson(state: LessonState, action: LessonAction): LessonState {
  const { say, answers, friend } = BEATS[state.beat];
  if (action === "restart") return START;
  if (action === "next") {
    // A hand raised early stays up, so the answers show as soon as Michael asks
    return answers || state.beat === BEATS.length - 1 ? state : { ...at(state.beat + 1), hand: state.hand };
  }
  if (action === "hand") {
    const hand = !state.hand;
    return { ...state, hand, say: hand && answers ? "Go ahead, what's your idea?" : say };
  }
  if (action === "wait") {
    if (!answers || state.hand || state.friend) return state;
    return { ...state, friend, say: `${friend} has an idea too. I'll wait a little longer for you. ${say}` };
  }
  const answer = state.hand && answers?.find((a) => a.label === action.answer);
  if (!answer) return state;
  return answer.hint ? { ...state, say: answer.hint } : at(state.beat + 1);
}
