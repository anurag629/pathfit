// The three steps from the landing page to a chat (D-045): add a key, pick a chat, talk.
import { cx } from "../ds/cx.ts";

export function ChatSteps({ at, keyHeld }: { at: 1 | 2; keyHeld: boolean }) {
  const steps = [
    { n: 1, text: keyHeld ? "Model key added" : "Add a model key", done: keyHeld && at > 1 },
    { n: 2, text: "Pick a chat", done: false },
    { n: 3, text: "Talk", done: false },
  ];
  return (
    <ol className="chat-steps" aria-label="Steps to start a chat">
      {steps.map((s, i) => (
        <li
          key={s.n}
          className={cx(
            "chat-steps__step",
            s.n === at && "chat-steps__step--current",
            s.done && "chat-steps__step--done",
            s.n === 3 && "chat-steps__step--end",
          )}
          aria-current={s.n === at ? "step" : undefined}
        >
          {i > 0 ? (
            <span
              className={cx("chat-steps__line", steps[i - 1]?.done && "chat-steps__line--done")}
              aria-hidden="true"
            />
          ) : null}
          <span className="chat-steps__mark" aria-hidden="true" />
          {s.n} · {s.text}
        </li>
      ))}
    </ol>
  );
}
