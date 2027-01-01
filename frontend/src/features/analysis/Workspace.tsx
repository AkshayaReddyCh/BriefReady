import { useState, useRef, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { Clipboard, ArrowRight, LoaderCircle, Mic, MicOff } from "lucide-react";
import { analyse } from "@/services/analysis";
import LiveProject from "./LiveProject";
import type { LiveAnalysis } from "@/services/analysis";
const schema = z.object({
  source: z.string().refine((s) => !!s.trim(), "Enter a client request."),
});
export default function Workspace({
  active,
  account,
  accountLabel,
  demo,
}: {
  active: boolean;
  account?: { id: string; email: string } | null;
  accountLabel?: string;
  demo?: {
    scenarios: string[][];
    run: (source: string) => void;
    title: string;
  };
}) {
  const preview = import.meta.env.DEV && !!demo;
  const {
    register,
    handleSubmit,
    setValue,
    clearErrors,
    watch,
    setFocus,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { source: "" } });
  const source = watch("source");

  const current = useRef<AbortController | null>(null);
  const [result, save] = useState<LiveAnalysis | null>(null),
    [pending, busy] = useState(false),
    [slow, delay] = useState(false),
    [failure, fail] = useState("");
  function cancel() {
    current.current?.abort();
    current.current = null;
    busy(false);
    delay(false);
  }
  function reset() {
    cancel();
    fail("");
    save(null);
  }
  useEffect(() => {
    if (!active) cancel();
    return () => current.current?.abort();
  }, [active]);
  async function submit({ source }: { source: string }) {
    if (demo) return demo.run(source);
    if (current.current) return;
    if (Array.from(source).length > 12000) {
      fail("Shorten the request to 12,000 characters.");
      return;
    }
    const task = (current.current = new AbortController());
    busy(true);
    fail("");
    delay(false);
    const timer = setTimeout(() => {
      if (current.current === task) delay(true);
    }, 12000);
    try {
      const data = await analyse(source, task.signal);
      if (current.current === task) save(data);
    } catch (e) {
      if (current.current === task) fail((e as Error).message);
    } finally {
      clearTimeout(timer);
      if (current.current === task) cancel();
    }
  }

  const [mask, masking] = useState(false);
  const masked = source
    .replace(/[\w.+-]+@[\w.-]+\.\w+/g, "[email]")
    .replace(/\+?\d[\d ()-]{6,}\d/g, "[phone]");
  const [note, setNote] = useState("");
  const [listening, setListening] = useState(false);
  const [speechLang, setSpeechLang] = useState("en-IN");
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    return () => recognitionRef.current?.stop();
  }, []);

  function toggleMic() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => unknown;
          webkitSpeechRecognition?: new () => unknown;
        }
      ).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;
    if (!SpeechRec) {
      setNote(
        "Speech-to-text is not supported in this browser. Please type or paste.",
      );
      return;
    }
    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      onresult: (e: {
        results: ArrayLike<
          ArrayLike<{ transcript: string }> & { isFinal: boolean }
        >;
      }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = speechLang;
    rec.interimResults = false;
    rec.continuous = true;
    const baseText = source.trim();
    rec.onresult = (e) => {
      const spoken = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ")
        .trim();
      const combined = [baseText, spoken].filter(Boolean).join(" ");
      clearErrors();
      setValue("source", combined, { shouldValidate: !!combined });
    };
    rec.onerror = () => {
      setListening(false);
      setNote("Microphone unavailable or permission denied.");
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setNote("");
    setListening(true);
    rec.start();
  }

  function insert(text: string) {
    clearErrors();
    setValue("source", text, { shouldValidate: !!text });
    setFocus("source");
    setNote("");
    reset();
  }
  const sample = useQuery({
    queryKey: ["sample"],
    enabled: active,
    queryFn: async () =>
      preview
        ? (await import("./fixture")).sample
        : "We need a booking site for our studio by Friday. No login. Maybe take a deposit?",
  });
  if (result)
    return (
      <LiveProject
        data={result}
        account={account ?? null}
        back={() => {
          reset();
          requestAnimationFrame(() => setFocus("source"));
        }}
      />
    );
  return (
    <section id="workspace">
      {preview && <strong>Local demo · Limited sentence rules · No AI</strong>}
      <small>{demo?.title ?? accountLabel ?? "Guest workspace"}</small>
      <h2>What did your client say?</h2>
      <p>
        {preview
          ? "Ask or paste the message in any language. Local rules flag decisions and draft questions for you to check."
          : "Ask or paste the original request in any language for a scope review, clarification questions, and a draft brief. Remove sensitive details first."}
      </p>
      <form onSubmit={handleSubmit(submit)}>
        <div className="row">
          <label htmlFor="source">Client request</label>
          <button
            type="button"
            disabled={!sample.data}
            onClick={() => insert(sample.data!)}
          >
            Use sample request
          </button>
        </div>
        {demo && (
          <select
            aria-label="Load scenario"
            value=""
            onChange={(e) => insert(e.target.value)}
          >
            <option disabled value="">
              Choose a sample scenario…
            </option>
            {demo.scenarios.map(([name, value]) => (
              <option value={value} key={name}>
                {name}
              </option>
            ))}
          </select>
        )}
        <textarea
          id="source"
          dir="auto"
          rows={7}
          placeholder="Ask or paste your client's request in any language…"
          {...register("source", {
            onChange: () => {
              reset();
              setNote("");
            },
          })}
        />
        <div className="row">
          <button
            type="button"
            aria-pressed={listening}
            onClick={toggleMic}
            title="Speak client request"
          >
            {listening ? <MicOff /> : <Mic />}
            {listening ? "Stop Mic" : "Speak"}
          </button>
          {listening && (
            <select
              aria-label="Speech language"
              value={speechLang}
              onChange={(e) => setSpeechLang(e.target.value)}
              style={{ width: "auto", minHeight: 40, padding: "4px 10px", margin: 0, borderRadius: 999, fontSize: "0.875rem" }}
            >
              <option value="en-IN">English</option>
              <option value="te-IN">తెలుగు</option>
              <option value="hi-IN">हिन्दी</option>
              <option value="mr-IN">मराठी</option>
              <option value="kn-IN">ಕನ್ನಡ</option>
            </select>
          )}
          <button
            type="button"
            onClick={async () => {
              try {
                insert(await navigator.clipboard.readText());
              } catch {
                setNote(
                  "Clipboard unavailable. Paste directly with Ctrl+V or ⌘V.",
                );
              }
            }}
          >
            <Clipboard />
            Paste
          </button>
          <button type="button" onClick={() => insert("")}>
            Clear
          </button>
          <span>{Array.from(source).length} characters</span>
        </div>
        {demo && (
          <>
            <label>
              <input
                type="checkbox"
                checked={mask}
                onChange={() => masking(!mask)}
              />{" "}
              Preview email & phone masking
            </label>
            {mask && (
              <div>
                <p>{masked}</p>Pattern matching can miss sensitive data.{" "}
                <button type="button" onClick={() => insert(masked)}>
                  Apply masking
                </button>
              </div>
            )}
          </>
        )}
        <p role="alert">{note || errors.source?.message || failure}</p>
        <div className="row">
          <span>
            {demo
              ? "Analyses are saved in this browser. Use fictional data only."
              : "Results stay in this tab. Editing the request cancels an active analysis."}
          </span>
          <button className="primary" disabled={!source.trim() || pending}>
            {pending ? (
              <>
                <LoaderCircle className="spin" />
                Analysing brief…
              </>
            ) : (
              <>
                {failure ? "Retry" : "Analyse"} <ArrowRight />
              </>
            )}
          </button>
        </div>
        {pending && (
          <div className="row">
            <span role="status">
              {slow
                ? "Still reviewing your brief. You can cancel and keep your request."
                : "Reviewing requirements and generating questions…"}
            </span>
            <button type="button" onClick={cancel}>
              Cancel
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
