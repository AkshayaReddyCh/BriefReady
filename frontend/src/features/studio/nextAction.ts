import type { DesignStatus } from "@/services/workflow";

export type StudioStage =
  | "Understand"
  | "Clarify"
  | "Play My Project"
  | "Design & Agreement"
  | "Brief";

export const STUDIO_STAGES: StudioStage[] = [
  "Understand",
  "Clarify",
  "Play My Project",
  "Design & Agreement",
  "Brief",
];

/** Maps legacy 6-section tab labels to the new 5-stage Studio architecture. */
export function mapLegacyStage(legacy: string): StudioStage | "History" {
  switch (legacy) {
    case "Overview":
    case "Requirements":
    case "Understand":
      return "Understand";
    case "Clarify":
    case "Questionnaires":
    case "Responses":
    case "Review":
      return "Clarify";
    case "Play My Project":
      return "Play My Project";
    case "Align":
    case "Alignment":
    case "Design & Agreement":
      return "Design & Agreement";
    case "Brief":
    case "Resources":
      return "Brief";
    case "Activity":
    case "Versions":
    case "History":
      return "History";
    default:
      return "Understand";
  }
}

export interface NextActionInput {
  hasAnalysis: boolean;
  analysisFailed?: boolean;
  blockingCount: number;
  contradictionCount: number;
  questionCount: number;
  hasPublishedLink?: boolean;
  hasPendingResponse?: boolean;
  hasStagedReview?: boolean;
  isVisualProject?: boolean;
  designStatus?: DesignStatus | null;
  functionalAgreedCount?: number;
}

export interface NextAction {
  label: string;
  description: string;
  stage: StudioStage;
  kind:
    | "retry"
    | "review_answers"
    | "update_analysis"
    | "review_questions"
    | "share"
    | "waiting"
    | "design"
    | "align"
    | "brief";
}

/**
 * Single centralized source of truth for the workspace's ONE primary next action.
 * Never fakes completion and never forces visual alignment on nonvisual projects.
 */
export function getNextAction(input: NextActionInput): NextAction {
  if (input.analysisFailed) {
    return {
      label: "Retry analysis",
      description: "Your request text is safe. Run the analysis again.",
      stage: "Understand",
      kind: "retry",
    };
  }
  if (!input.hasAnalysis) {
    return {
      label: "Run initial analysis",
      description: "Extract requirements, conflicts and open decisions first.",
      stage: "Understand",
      kind: "update_analysis",
    };
  }
  if (input.hasPendingResponse) {
    return {
      label: "Review client answers",
      description:
        "The client responded. Inspect their answers before updating scope.",
      stage: "Clarify",
      kind: "review_answers",
    };
  }
  if (input.hasStagedReview) {
    return {
      label: "Update analysis",
      description: "A staged preview is ready. Review changes and apply.",
      stage: "Clarify",
      kind: "update_analysis",
    };
  }
  if (input.contradictionCount > 0) {
    return {
      label: "Resolve conflicts",
      description: `${input.contradictionCount} conflicting statement${input.contradictionCount === 1 ? "" : "s"} must be resolved before building.`,
      stage: "Design & Agreement",
      kind: "align",
    };
  }
  if (
    input.isVisualProject &&
    input.designStatus &&
    ["preferences_received", "awaiting_approval", "one_approved", "rejected", "review_required"].includes(
      input.designStatus,
    )
  ) {
    return {
      label:
        input.designStatus === "preferences_received"
          ? "Propose visual direction"
          : "Review visual agreement",
      description:
        "Align on how the product should look before finalizing the brief.",
      stage: "Design & Agreement",
      kind: "design",
    };
  }
  if (input.hasPublishedLink && input.blockingCount > 0) {
    return {
      label: "Waiting for client",
      description:
        "Your clarification link is active. Review answers when they arrive.",
      stage: "Clarify",
      kind: "waiting",
    };
  }
  if (input.questionCount > 0 && input.blockingCount > 0) {
    return {
      label: "Review questions",
      description: `${input.blockingCount} open decision${input.blockingCount === 1 ? "" : "s"} need client input.`,
      stage: "Clarify",
      kind: "review_questions",
    };
  }
  if (
    input.isVisualProject &&
    (!input.designStatus || input.designStatus === "not_started")
  ) {
    return {
      label: "Explore visual references",
      description:
        "Share curated website designs so the client can point to what they like.",
      stage: "Design & Agreement",
      kind: "design",
    };
  }
  if (input.blockingCount > 0) {
    return {
      label: "Share questionnaire",
      description: "Send a secure link to gather remaining decisions.",
      stage: "Clarify",
      kind: "share",
    };
  }
  return {
    label: "Finalize brief",
    description: "Review scope, deliverables and agreements before starting work.",
    stage: "Brief",
    kind: "brief",
  };
}

/** Heuristic: determines whether a project likely needs visual website/UI references. */
export function isLikelyVisualProject(
  source: string,
  domain?: string,
  designStatus?: DesignStatus | null,
): boolean {
  if (designStatus === "not_applicable") return false;
  if (
    designStatus &&
    designStatus !== "not_started"
  ) {
    return true;
  }
  const text = `${source} ${domain ?? ""}`.toLowerCase();
  const nonVisualOnly =
    /\b(cli|api only|backend only|database migration|script|cron job|firmware|data pipeline|logo only|copywriting only|spreadsheet)\b/.test(
      text,
    );
  if (nonVisualOnly && !/\b(website|web app|portal|dashboard|store|app|site|ui)\b/.test(text)) {
    return false;
  }
  return true;
}

export function formatDesignStatus(status?: DesignStatus | null): string {
  switch (status) {
    case "not_applicable":
      return "Not needed";
    case "awaiting_preferences":
      return "Awaiting client picks";
    case "preferences_received":
      return "Client picks received";
    case "awaiting_approval":
      return "Proposal pending";
    case "one_approved":
      return "1 of 2 approved";
    case "rejected":
      return "Changes requested";
    case "agreed":
      return "Visually agreed";
    case "review_required":
      return "Review needed";
    default:
      return "Not started";
  }
}
