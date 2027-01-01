import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Player } from "./Walkthrough";
import type { Snapshot } from "@/services/workflow";

const snapshot: Snapshot = {
  source: "Build a simple bakery website. No online orders.",
  requirements: [
    { id: "r_project", title: "Bakery website", status: "Confirmed" },
    { id: "r_payment", title: "Payment handling", status: "Missing" },
    { id: "r_payment_purpose", title: "Payment purpose", status: "Missing" },
    { id: "r_ordering", title: "Online ordering", status: "Excluded" },
  ],
  questions: [
    {
      id: "q_payment_purpose",
      label: "What should payments cover?",
      options: ["Custom cake deposit", "Consultation fee"],
      requirement: "r_payment_purpose",
    },
  ],
};

const graph = {
  actors: [{ id: "Customer", responsibilities: ["Visits the storefront"] }],
  journeys: [],
  entry: "step_start",
  excluded: ["r_ordering"],
  nodes: [
    {
      id: "step_start",
      actor: "Customer",
      actor_is_suggested: true,
      action: "Visit the storefront",
      response: "Displays bakery website",
      requirement: "r_project",
      kind: "confirmed",
      evidence: [
        { start_offset: 15, end_offset: 29, quote: "bakery website" },
      ],
    },
    {
      id: "step_payment",
      actor: "Customer",
      action: "Clarify what the payment covers",
      response: "Scope paused until purpose is confirmed",
      requirement: "r_payment",
      kind: "blocked",
      pause: true,
      question_id: "q_payment_purpose",
      dependencies: ["r_payment_purpose"],
      blocked_by: ["r_payment_purpose"],
    },
    {
      id: "step_deposit",
      actor: "Customer",
      action: "Pay custom cake deposit",
      response: "Deposit recorded (hypothetical)",
      requirement: "r_payment",
      kind: "hypothetical",
    },
    {
      id: "step_consult",
      actor: "Customer",
      action: "Pay consultation fee",
      response: "Fee recorded (hypothetical)",
      requirement: "r_payment",
      kind: "hypothetical",
    },
    {
      id: "step_excluded",
      actor: "Customer",
      action: "Online checkout",
      requirement: "r_ordering",
      kind: "confirmed",
    },
  ],
  edges: [
    { source: "step_start", target: "step_payment" },
    {
      source: "step_payment",
      target: "step_deposit",
      label: "If deposit",
      kind: "what-if",
    },
    {
      source: "step_payment",
      target: "step_consult",
      label: "If consultation",
      kind: "what-if",
    },
    { source: "step_payment", target: "step_excluded", label: "If ordering" },
  ],
};

describe("Stage 6A Walkthrough Player", () => {
  it("grounds confirmed nodes, pauses at blockers, navigates what-if branches, and rewinds via path history", () => {
    const clarify = vi.fn();
    render(
      <Player
        graph={graph}
        snapshot={snapshot}
        version={1}
        clarify={clarify}
      />,
    );

    // Entry node shows confirmed quote + suggested role
    expect(
      screen.getByRole("heading", { name: "Visit the storefront" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/\(suggested role\)/i)).toBeInTheDocument();
    expect(screen.getByText("bakery website")).toBeInTheDocument();

    // Advance along edge to blocked pause node
    fireEvent.click(screen.getByRole("button", { name: "Next step" }));
    expect(screen.getByText(/Blocked by Payment purpose/i)).toBeInTheDocument();
    expect(screen.getByText(/Depends on:/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "If ordering" })).toBeNull();

    // Open clarification question inline and hand off to questionnaire
    fireEvent.click(screen.getByRole("button", { name: "Clarify this step" }));
    expect(screen.getByText("What should payments cover?")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Open in questionnaire" }),
    );
    expect(clarify).toHaveBeenCalledWith("q_payment_purpose");

    // Take hypothetical branch 1
    fireEvent.click(screen.getByRole("button", { name: "If deposit" }));
    expect(
      screen.getByRole("heading", { name: "Pay custom cake deposit" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/What-if path · scope unchanged/i)).toBeInTheDocument();

    // Rewind via clickable route/path button back to decision node and pick branch 2
    fireEvent.click(
      screen.getAllByRole("button", {
        name: /Clarify what the payment covers/i,
      })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: "If consultation" }));
    expect(
      screen.getByRole("heading", { name: "Pay consultation fee" }),
    ).toBeInTheDocument();
  });

  it("downgrades confirmed nodes with invalid evidence offsets", () => {
    const tampered = {
      ...graph,
      nodes: [
        {
          ...graph.nodes[0],
          evidence: [{ start_offset: 0, end_offset: 5, quote: "WRONG" }],
        },
        ...graph.nodes.slice(1),
      ],
    };
    render(<Player graph={tampered} snapshot={snapshot} version={1} />);
    expect(screen.getByText(/Evidence unavailable/i)).toBeInTheDocument();
  });
});
