import type { Analysis } from "@/services/analysis";
export function segments(source: string, findings: Analysis["requirements"]) {
  const chars = Array.from(source);
  const spans = findings
    .flatMap((f) =>
      f.status === "Missing"
        ? []
        : f.evidence.map((e) => ({ ...e, id: f.id, status: f.status })),
    )
    .filter(
      (e) =>
        e.start_offset >= 0 &&
        e.end_offset <= chars.length &&
        e.end_offset > e.start_offset &&
        chars.slice(e.start_offset, e.end_offset).join("") === e.quote,
    );
  const cuts = [
    ...new Set([
      0,
      chars.length,
      ...spans.flatMap((s) => [s.start_offset, s.end_offset]),
    ]),
  ].sort((a, b) => a - b);
  return cuts
    .slice(1)
    .map((end, i) => ({
      text: chars.slice(cuts[i], end).join(""),
      matches: spans.filter(
        (s) => s.start_offset <= cuts[i] && s.end_offset >= end,
      ),
    }));
}
export default function Evidence({
  source,
  findings,
  selected,
  choose,
}: {
  source: string;
  findings: Analysis["requirements"];
  selected: string;
  choose: (id: string) => void;
}) {
  return (
    <blockquote tabIndex={-1} id="evidence">
      {segments(source, findings).map(({ text, matches }, i) => {
        if (!matches.length) return text;
        const ids = [...new Set(matches.map((m) => m.id))];
        const index = ids.indexOf(selected);
        return (
          <button
            key={i}
            data-evidence={JSON.stringify(ids)}
            data-status={
              matches.find((m) => m.id === selected)?.status ??
              matches[0].status
            }
            aria-pressed={index >= 0}
            title={findings
              .filter((f) => ids.includes(f.id))
              .map((f) => f.title)
              .join(" / ")}
            onClick={() => choose(ids[(index + 1) % ids.length])}
          >
            {text}
          </button>
        );
      })}
    </blockquote>
  );
}
