import { describe, expect, it } from "vitest";
import {
  getNextAction,
  isLikelyVisualProject,
  mapLegacyStage,
} from "./nextAction";
import { recommendReferences } from "../design-studio/referenceLibrary";

describe("Project Studio next action & stage mapping", () => {
  it("prioritizes retry, client responses, conflicts and design appropriately", () => {
    expect(
      getNextAction({
        hasAnalysis: true,
        analysisFailed: true,
        blockingCount: 3,
        contradictionCount: 0,
        questionCount: 3,
      }).label,
    ).toBe("Retry analysis");

    expect(
      getNextAction({
        hasAnalysis: true,
        hasPendingResponse: true,
        blockingCount: 3,
        contradictionCount: 1,
        questionCount: 3,
      }).label,
    ).toBe("Review client answers");

    expect(
      getNextAction({
        hasAnalysis: true,
        blockingCount: 2,
        contradictionCount: 1,
        questionCount: 2,
      }).label,
    ).toBe("Resolve conflicts");

    expect(
      getNextAction({
        hasAnalysis: true,
        blockingCount: 0,
        contradictionCount: 0,
        questionCount: 0,
        isVisualProject: true,
        designStatus: "not_started",
      }).label,
    ).toBe("Explore visual references");

    // Nonvisual project skips design and finalizes brief directly
    expect(
      getNextAction({
        hasAnalysis: true,
        blockingCount: 0,
        contradictionCount: 0,
        questionCount: 0,
        isVisualProject: false,
      }).label,
    ).toBe("Finalize brief");
  });

  it("detects visual vs nonvisual projects honestly", () => {
    expect(isLikelyVisualProject("I need a bakery website")).toBe(true);
    expect(isLikelyVisualProject("CLI database migration script only")).toBe(
      false,
    );
    expect(
      isLikelyVisualProject("Bakery website", "", "not_applicable"),
    ).toBe(false);
  });

  it("maps legacy tab names without breaking navigation", () => {
    expect(mapLegacyStage("Overview")).toBe("Understand");
    expect(mapLegacyStage("Requirements")).toBe("Understand");
    expect(mapLegacyStage("Questionnaires")).toBe("Clarify");
    expect(mapLegacyStage("Responses")).toBe("Clarify");
    expect(mapLegacyStage("Alignment")).toBe("Design & Agreement");
    expect(mapLegacyStage("Resources")).toBe("Brief");
    expect(mapLegacyStage("Activity")).toBe("History");
    expect(mapLegacyStage("Versions")).toBe("History");
  });
});

describe("Design Alignment Studio recommendations", () => {
  it("recommends domain-relevant references with explicit fallback", () => {
    const bakery = recommendReferences("Simple bakery website");
    expect(bakery.category).toBe("business");
    expect(bakery.fallback).toBe(false);
    expect(bakery.references.some((r) => r.id === "neighbourhood")).toBe(true);

    const hospital = recommendReferences("Hospital appointment booking app");
    expect(hospital.category).toBe("healthcare");
    expect(hospital.references.some((r) => r.id === "care-desk")).toBe(true);

    const portfolio = recommendReferences("Photography portfolio site");
    expect(portfolio.category).toBe("portfolio");
    expect(portfolio.references.some((r) => r.id === "quiet-form")).toBe(true);

    const generic = recommendReferences("Custom internal coordination idea");
    expect(generic.fallback).toBe(true);
    expect(generic.references.length).toBeGreaterThanOrEqual(4);
  });
});
