import type { Question } from "@/services/analysis";
export function formatQuestions(items: Question[]) {
  return items
    .map((q, i) =>
      [
        String(i + 1) + ". " + q.label,
        q.when &&
          "If " +
            items.find((p) => p.id === q.when?.id)?.label +
            " = " +
            q.when.value,
        ...q.options.map((x) => "• " + x),
        "Other / Unsure",
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");
}
export async function copy(text: string, report: (s: string) => void) {
  try {
    await navigator.clipboard.writeText(text);
    report("Copied to clipboard.");
  } catch {
    report("Clipboard blocked. Try Export.");
  }
}
export function save(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
