import { z } from "zod";
import { apiClient, ApiError } from "./api";
export const statuses = [
  "Confirmed",
  "Ambiguous",
  "Contradictory",
  "Missing",
  "Client clarification",
  "Excluded",
  "Optional",
  "Requires client clarification",
] as const;
export const analysisSchema = z.object({
  interpretation: z.string(),
  brief: z.string(),
  deliverables: z.array(z.string()),
  clarity: z.number().min(0).max(100),
  requirements: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      status: z.enum(statuses),
      interpretation: z.string(),
      explanation: z.string(),
      consequences: z.string().optional(),
      impact: z.string(),
      suggestion: z.string(),
      priority: z.string().optional(),
      blocking: z.boolean().optional(),
      answer: z.string().optional(),
      related: z.array(z.string()),
      evidence: z.array(
        z.object({
          start_offset: z.number().int().nonnegative(),
          end_offset: z.number().int(),
          quote: z.string(),
        }),
      ),
    }),
  ),
  questions: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        type: z.enum([
          "radio",
          "checkbox",
          "select",
          "date",
          "number",
          "text",
          "long",
        ]),
        options: z.array(z.string()),
        required: z.boolean().optional(),
        priority: z.string().optional(),
        category: z.string().optional(),
        group: z.string().optional(),
        tier: z.string().optional(),
        why_it_matters: z.string().optional(),
        allow_other: z.boolean().optional(),
        allow_unsure: z.boolean().optional(),
        canonical_options: z.array(z.string()).nullish(),
        canonical_when: z
          .object({ id: z.string(), value: z.string() })
          .nullish(),
        language_code: z.enum(["en", "te", "hi", "mr", "kn"]).optional(),
        te: z.string().optional(),
        requirement: z.string().optional(),
        when: z.object({ id: z.string(), value: z.string() }).optional(),
      }),
    )
    .optional(),
});
export type Analysis = z.infer<typeof analysisSchema>;
export type Question = NonNullable<Analysis["questions"]>[number];

const score = z.number().int().min(0).max(100),
  count = z.number().int().nonnegative(),
  strings = z.array(z.string());
const metrics = z.object({
  clarity: score,
  completeness: score,
  questionnaire_coverage: score,
  scope_confidence: score,
  project_readiness: score,
  blocking: count,
  clarification_needed: count,
  readiness_reason: z.string(),
  ready_for_development: z.boolean(),
  metrics_breakdown: z.record(
    z.object({
      score,
      formula: z.string(),
      explanation: z.string(),
      improvement_suggestion: z.string(),
    }),
  ),
});
const finding = analysisSchema.shape.requirements.element
  .extend({
    status: z.enum([
      "Confirmed",
      "Missing",
      "Ambiguous",
      "Excluded",
      "Optional",
      "Contradictory",
      "Requires client clarification",
    ]),
    reason: z.string(),
    why_it_matters: z.string(),
    consequences: z.string(),
    suggested_clarification: z.string(),
    dependencies: strings,
    blocking: z.boolean(),
    priority: z.string(),
  })
  .transform((r) => ({
    ...r,
    explanation: r.reason || r.explanation,
    impact: r.why_it_matters || r.impact,
    suggestion: r.suggested_clarification || r.suggestion,
    related: r.dependencies,
    evidence: r.status === "Missing" ? [] : r.evidence,
  }));
const question = analysisSchema.shape.questions.unwrap().element;
export const liveSchema = analysisSchema.extend({
  source: z.string(),
  mode: z.literal("gemini"),
  language: z.string(),
  domain: z.string(),
  metrics,
  requirements: z.array(finding),
  questions: z.array(
    question
      .extend({
        te: z.string().nullish(),
        when: question.shape.when.nullable(),
        group: z.string(),
        priority: z.string(),
        tier: z.string(),
      })
      .transform((q) => ({
        ...q,
        te: q.te ?? undefined,
        options: q.canonical_options ?? q.options,
        when: q.canonical_when ?? q.when ?? undefined,
      })),
  ),
  explicit_facts: strings,
  unresolved_decisions: strings,
  exclusions: strings,
  interpretations_and_recommendations: strings,
  exploratory_suggestions: strings,
  workflow_steps: z
    .array(
      z.object({
        id: z.string(),
        step_number: z.number().int().positive(),
        title: z.string(),
        description: z.string(),
        actor: z.string(),
        status: z.enum(["confirmed", "blocked", "conditional", "optional"]),
        requirement_id: z.string(),
        question_id: z.string().nullable().optional(),
        next_steps: strings,
      }),
    )
    .optional(),
  warnings: strings,
});
export type LiveAnalysis = z.infer<typeof liveSchema>;
const errors: Record<number, string> = {
  422: "Check that the request contains text and is at most 12,000 characters.",
  429: "Analysis rate limit reached. Wait a moment before retrying.",
  502: "Could not complete a verified analysis. Try again.",
  503: "Analysis service is unavailable. Check the backend configuration.",
  504: "Analysis timed out. Try again.",
};
export async function analyse(
  source: string,
  signal: AbortSignal = new AbortController().signal,
  questionnaireLanguage?: "en" | "te" | "hi" | "mr" | "kn",
): Promise<LiveAnalysis> {
  const timeout = AbortSignal.timeout(65000);
  try {
    const raw = await apiClient.analyse(
      source,
      AbortSignal.any([signal, timeout]),
      questionnaireLanguage,
    );
    const result = liveSchema.parse(raw);
    if (result.source !== source) throw new SyntaxError();
    return result;
  } catch (e) {
    if (signal.aborted) throw signal.reason;
    if (
      timeout.aborted ||
      (e instanceof DOMException && e.name === "TimeoutError")
    )
      throw Error(errors[504]);
    if (e instanceof ApiError)
      throw Error(errors[e.status] ?? "Analysis failed. Please retry.");
    if (e instanceof SyntaxError || e instanceof z.ZodError)
      throw Error("Invalid analysis response. Your request is unchanged.");
    throw Error(
      "Cannot reach BriefReady. Check the backend connection and retry.",
    );
  }
}
