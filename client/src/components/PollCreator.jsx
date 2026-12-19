import { useState } from "react";

export default function PollCreator({ onClose, onCreate }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multi, setMulti] = useState(false);

  const filled = options.filter((o) => o.trim());
  const valid = question.trim() && filled.length >= 2;

  const setOpt = (i, v) =>
    setOptions((prev) => prev.map((o, idx) => (idx === i ? v.slice(0, 100) : o)));

  return (
    <div
      className="fixed inset-0 z-[78] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-surface text-main shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between bg-gradient-to-r from-primary to-accent text-white px-5 py-4">
          <h3 className="text-lg font-bold">📊 Create poll</h3>
          <button
            onClick={onClose}
            className="rounded-full w-9 h-9 hover:bg-white/20 transition"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted mb-1">
              Question
            </p>
            <input
              autoFocus
              value={question}
              onChange={(e) => setQuestion(e.target.value.slice(0, 200))}
              placeholder="Ask a question"
              className="w-full rounded-xl bg-soft px-4 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted mb-1">
              Options
            </p>
            <div className="space-y-2">
              {options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    value={o}
                    onChange={(e) => setOpt(i, e.target.value)}
                    placeholder={`Option ${i + 1}`}
                    className="flex-1 min-w-0 rounded-xl bg-soft px-4 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  {options.length > 2 && (
                    <button
                      onClick={() =>
                        setOptions((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className="shrink-0 w-9 h-9 rounded-full text-muted hover:bg-soft transition"
                      title="Remove"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
            {options.length < 6 && (
              <button
                onClick={() => setOptions((prev) => [...prev, ""])}
                className="mt-2 text-sm font-medium text-primary hover:underline"
              >
                + Add option
              </button>
            )}
          </div>

          <button
            onClick={() => setMulti(!multi)}
            className="w-full flex items-center justify-between rounded-xl bg-soft px-4 py-3 text-sm"
          >
            <span>Allow multiple answers</span>
            <span
              className={`relative w-11 h-6 rounded-full transition ${
                multi ? "bg-primary" : "bg-line"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  multi ? "translate-x-5" : ""
                }`}
              />
            </span>
          </button>
        </div>

        <div className="shrink-0 p-4 border-t border-line">
          <button
            onClick={() =>
              onCreate({
                question: question.trim(),
                options: filled.map((o) => o.trim()),
                multi,
              })
            }
            disabled={!valid}
            className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition disabled:opacity-50"
          >
            Send poll
          </button>
        </div>
      </div>
    </div>
  );
}