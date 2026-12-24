import { RiDeleteBack2Line } from "@remixicon/react";
import { type FormEvent, useRef, useState } from "react";
import { InputBase } from "@/components/base/input/input";
import { cx } from "@/utils/cx";
import { later, ltr, t } from "../say";
import { TouchButton } from "../ui";
import { type AppProps, Scroll, useWanted } from "./parts";
import { isRecord, useSaved } from "./saved";
import { type Answer, CARRIES_ON, carryOn, write } from "./sums";

type Done = { sum: string; answer: string };

const NONE: Done[] = [];
const isDone = (v: unknown): v is Done => isRecord(v) && typeof v.sum === "string" && typeof v.answer === "string";
const check = (stored: unknown) => (Array.isArray(stored) ? stored.filter(isDone) : undefined);

const LONGEST = 200;
const KEEP = 20;

/** What is on the key, what it types, and what a screen reader says. */
type Key = [label: string, types?: string, says?: string];
const KEYS: Key[] = [
  ["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["√", "√(", later("square root")], ["π", "π", later("pi")],
  ["("], [")"], ["x²", "^2", later("squared")], ["xʸ", "^", later("to the power of")], ["%", "%", later("percent")],
  ["7"], ["8"], ["9"], ["÷", "÷", later("divided by")], ["C", "", later("clear")],
  ["4"], ["5"], ["6"], ["×", "×", later("times")], ["⌫", "", later("delete")],
  ["1"], ["2"], ["3"], ["−", "−", later("minus")], ["=", "", later("equals")],
  ["0"], ["."], ["+", "+", later("plus")],
];

export function Calculator({ wanted }: AppProps) {
  const [done, change] = useSaved("sums", NONE, check);
  const [sum, setSum] = useState("");
  const [problem, setProblem] = useState("");
  const [answered, setAnswered] = useState(false);
  const [last, setLast] = useState<Answer>();
  const field = useRef<HTMLInputElement>(null);

  let soFar = "";
  try {
    if (sum && !answered) soFar = write(carryOn(sum, last));
  } catch {
    // Half a sum has no answer yet. "=" says what is wrong.
  }

  const set = (to: string, isAnswer = false) => {
    let text = to;
    if (last && !isAnswer) {
      if (answered && text.startsWith(`${sum}^`) && /^−|×/.test(sum)) {
        // −4 squared is (−4)^2: without the brackets it would say something else
        text = `(${sum})${text.slice(sum.length)}`;
        setLast({ ...last, text: `(${sum})` });
      } else if (!text.startsWith(last.text)) setLast(undefined);
    }
    setSum(text);
    setAnswered(isAnswer);
    setProblem("");
  };

  useWanted(wanted, (what) => set(what));

  /** Swaps part of the sum for `text` and leaves the cursor behind it. */
  const put = (input: HTMLInputElement, text: string, from: number, to: number) => {
    const next = input.value.slice(0, from) + text + input.value.slice(to);
    if (next.length > LONGEST) return;
    input.value = next;
    input.setSelectionRange(from + text.length, from + text.length);
    set(next);
  };

  /** Types into the field where the cursor is. */
  const type = (text: string) => {
    const input = field.current;
    if (!input) return;
    const all = input.value.length;
    if (answered && !CARRIES_ON.test(text)) put(input, text, 0, all);
    else put(input, text, input.selectionStart ?? all, input.selectionEnd ?? all);
  };

  const erase = () => {
    const input = field.current;
    if (!input) return;
    const to = input.selectionEnd ?? input.value.length;
    const from = input.selectionStart ?? to;
    put(input, "", from === to ? Math.max(0, from - 1) : from, to);
  };

  const solve = (e?: FormEvent) => {
    e?.preventDefault();
    if (!sum.trim()) return;
    try {
      const value = carryOn(sum, last);
      const answer = write(value);
      if (answer !== sum) change((all) => [{ sum, answer }, ...all].slice(0, KEEP));
      set(answer, true);
      setLast({ text: answer, value });
    } catch (error) {
      setProblem((error as Error).message);
    }
  };

  const press = ([label, types]: Key) => {
    if (label === "=") solve();
    else if (label === "C") set("");
    else if (label === "⌫") erase();
    else type(types ?? label);
  };

  return (
    // Sums go from left to right in every language
    <div dir="ltr" className="flex h-full flex-col gap-2 p-3 pt-0 @xl:flex-row @xl:gap-3">
      <form onSubmit={solve} className="flex min-h-0 min-w-0 flex-1 flex-col gap-1">
        <InputBase
          ref={field}
          data-focus-first
          aria-label={t("Sum")}
          aria-describedby="sum-note"
          inputMode="none" // the keys below are the keyboard on a phone
          autoComplete="off"
          maxLength={LONGEST}
          placeholder="0"
          value={sum}
          onChange={(e) => {
            const typed = (e.nativeEvent as InputEvent).data;
            set(answered && typed && !CARRIES_ON.test(typed) ? typed : e.target.value);
          }}
          fieldClassName="h-14 shrink-0 rounded-2xl px-3"
          className="font-display h-14 text-end text-title-1-medium"
        />
        <p
          id="sum-note"
          role="status"
          dir="auto"
          className={cx("h-5 shrink-0 truncate px-3 text-right text-body-medium", problem ? "text-text-error-primary" : "text-text-secondary")}
        >
          {problem || (soFar && soFar !== sum ? `= ${soFar}` : "")}
        </p>
        <Scroll>
          {done.length ? (
            <ul aria-label={t("Last answers")}>
              {done.map((one, i) => (
                <li key={done.length - i}>
                  <button
                    type="button"
                    aria-label={t`Use ${ltr(one.answer)}, the answer to ${ltr(one.sum)}`}
                    onClick={() => type(/[−×]/.test(one.answer) ? `(${one.answer})` : one.answer)}
                    className="flex min-h-11 w-full cursor-pointer items-baseline justify-end gap-2 rounded-xl px-2 py-2.5 outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset"
                  >
                    <span className="min-w-0 truncate text-body-regular text-text-secondary">{one.sum} =</span>
                    <span className="font-display shrink-0 text-headline-medium text-text-primary">{one.answer}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p dir="auto" className="px-2 py-2.5 text-right text-body-regular text-text-secondary">{t("Your last answers show up here.")}</p>
          )}
        </Scroll>
      </form>
      {/* No focus change on click, so the cursor stays in the sum */}
      <div className="grid shrink-0 auto-rows-[minmax(2.75rem,1fr)] grid-cols-5 gap-1.5 @xl:flex-1" onMouseDown={(e) => e.preventDefault()}>
        {KEYS.map((key) => {
          const [label, , says] = key;
          const number = /^[\d.]$/.test(label);
          return (
            <TouchButton
              key={label}
              variant={label === "=" ? "primary" : "secondary"}
              aria-label={says && t(says)}
              onClick={() => press(key)}
              className={cx(
                "h-auto rounded-xl px-0 text-title-3-medium",
                !number && label !== "=" && "border-transparent bg-background-secondary-default shadow-none hover:border-transparent hover:bg-background-secondary-hover",
                label === "=" && "row-span-2",
                label === "0" && "col-span-2",
                (label === "√" || label === "π") && "font-sans", // Gabarito doesn't have them
              )}
            >
              {label === "⌫" ? <RiDeleteBack2Line className="size-5" aria-hidden /> : label}
            </TouchButton>
          );
        })}
      </div>
    </div>
  );
}
