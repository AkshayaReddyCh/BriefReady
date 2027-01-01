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
        [
          q.allow_other !== false && "Other",
          q.allow_unsure !== false && (q.group ? "Not sure yet" : "Unsure"),
        ]
          .filter(Boolean)
          .join(" / "),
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
    window.prompt("Copy manually with Ctrl+C or ⌘C", text);
    report("Manual copy opened.");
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

export function printDocument(title: string, text: string) {
  const previous = document.activeElement;
  const frame = document.createElement("iframe");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;width:1px;height:1px;bottom:0;border:0";
  document.body.append(frame);
  const doc = frame.contentDocument!,
    win = frame.contentWindow!;
  doc.title = title;
  const h = doc.createElement("h1");
  h.textContent = title;
  const body = doc.createElement("div");
  body.textContent = text;
  doc.body.append(h, body);
  const style = doc.createElement("style");
  style.textContent =
    '@page{margin:20mm}body{white-space:pre-wrap;overflow-wrap:anywhere;font:12pt/1.7 "Noto Sans Telugu","Nirmala UI",sans-serif;color:#361d19}';
  doc.head.append(style);
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules))
        if (
          rule.cssText.includes("Noto Sans Telugu") &&
          rule.cssText.startsWith("@font-face")
        )
          style.textContent += rule.cssText;
    } catch {
      /* External sheets may be inaccessible. */
    }
  }
  win.onafterprint = () => frame.remove();
  void doc.fonts.load('12pt "Noto Sans Telugu"', "తెలుగు").finally(() => {
    win.print();
    if (previous instanceof HTMLElement)
      previous.focus({ preventScroll: true });
  });
}
