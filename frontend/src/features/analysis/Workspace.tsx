import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Clipboard, ArrowRight, LoaderCircle } from "lucide-react";
import { analyse } from "@/services/analysis";
import Results from "./Results";
const schema = z.object({
  source: z.string().refine((s) => !!s.trim(), "Enter a client request."),
});
export default function Workspace({ active }: { active: boolean }) {
  const preview = import.meta.env.DEV && location.pathname === "/preview";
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
  const analysis = useMutation({ mutationFn: analyse });
  const [note, setNote] = useState("");
  function insert(text: string) {
    clearErrors();
    setValue("source", text, { shouldValidate: !!text });
    setFocus("source");
    setNote("");
    analysis.reset();
  }
  const sample = useQuery({
    queryKey: ["sample"],
    enabled: active,
    queryFn: async () =>
      preview
        ? (await import("./fixture")).sample
        : "We need a booking site for our studio by Friday. No login. Maybe take a deposit?",
  });
  return (
    <section id="workspace">
      {preview && <strong>Development preview · Fixture data only</strong>}
      <small>Guest workspace</small>
      <h2>What did your client say?</h2>
      <form onSubmit={handleSubmit(({ source }) => analysis.mutate(source))}>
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
        <textarea
          id="source"
          dir="auto"
          rows={7}
          placeholder="Paste the original message here, in English, Telugu or both…"
          {...register("source", {
            onChange: () => {
              analysis.reset();
              setNote("");
            },
          })}
        />
        <div className="row">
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
        <p role="alert">
          {note || errors.source?.message || analysis.error?.message}
        </p>
        <div className="row">
          <span>
            Guest drafts stay in memory until you refresh or close this page.
          </span>
          <button
            className="primary"
            disabled={!source.trim() || analysis.isPending}
          >
            {analysis.isPending ? (
              <>
                <LoaderCircle className="spin" />
                Checking…
              </>
            ) : (
              <>
                Analyse <ArrowRight />
              </>
            )}
          </button>
        </div>
      </form>
      {analysis.data && analysis.variables === source && (
        <Results data={analysis.data} source={source} />
      )}
    </section>
  );
}
