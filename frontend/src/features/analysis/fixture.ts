import type { Analysis, Question } from "@/services/analysis";
export const sample =
  "మాకు a booking site కావాలి. Launch Friday. Launch Monday. No login. Maybe deposits?";
const span = (quote: string) => {
  const start_offset = Array.from(
    sample.slice(0, sample.indexOf(quote)),
  ).length;
  return {
    quote,
    start_offset,
    end_offset: start_offset + Array.from(quote).length,
  };
};
export const fixture: Analysis = {
  interpretation: "A booking website with no sign-in.",
  brief:
    "Build a booking site without login. Confirm launch date and deposits.",
  deliverables: ["Booking site", "Guest booking flow"],
  clarity: 40,
  requirements: [
    {
      id: "site",
      title: "Booking site",
      status: "Confirmed",
      interpretation: "Customers need a booking website.",
      explanation: "The website is explicitly requested.",
      impact: "Defines the primary deliverable.",
      suggestion: "What can people book?",
      related: ["login"],
      evidence: [span("మాకు a booking site కావాలి.")],
    },
    {
      id: "date",
      title: "Launch date",
      status: "Contradictory",
      interpretation: "Two launch days are specified.",
      explanation: "Friday and Monday cannot both be the single launch day.",
      impact: "The delivery plan depends on this date.",
      suggestion: "Which date is final?",
      related: [],
      evidence: [span("Launch Friday."), span("Launch Monday.")],
    },
    {
      id: "payment",
      title: "Deposits",
      status: "Ambiguous",
      interpretation: "Payment may be required.",
      explanation: "Maybe leaves the choice open.",
      impact: "Could require a payment provider.",
      suggestion: "Require deposits?",
      related: [],
      evidence: [span("Maybe deposits?")],
    },
    {
      id: "login",
      title: "Accounts",
      status: "Excluded",
      interpretation: "No login flow.",
      explanation: "Sign-in is expressly ruled out.",
      impact: "Bookings need a guest flow.",
      suggestion: "How should guests manage bookings?",
      related: ["site"],
      evidence: [span("No login.")],
    },
    {
      id: "budget",
      title: "Budget",
      status: "Missing",
      interpretation: "Unknown budget.",
      explanation: "No amount supplied.",
      impact: "Hosting choices remain open.",
      suggestion: "What is the spending limit?",
      related: [],
      evidence: [],
    },
  ],
  questions: (
    ["radio", "number", "checkbox", "select", "date", "text"] as const
  ).map((type, i): Question => ({
    type,
    id: String(i),
    label: [
      "Require deposits?",
      "Deposit amount",
      "Booking channels",
      "Preferred reminder",
      "Launch date",
      "Anything else?",
    ][i],
    options:
      [["Yes", "No"], [], ["Online", "Phone"], ["Email", "SMS"]][i] ?? [],
    when: i === 1 ? { id: "0", value: "Yes" } : undefined,
  })),
};
