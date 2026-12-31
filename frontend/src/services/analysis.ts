import { z } from "zod";
import { apiClient } from "./api";
export const statuses = [
  "Confirmed",
  "Ambiguous",
  "Contradictory",
  "Missing",
  "Client clarification",
  "Excluded",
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
      impact: z.string(),
      suggestion: z.string(),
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
        type: z.enum(["radio", "checkbox", "select", "date", "number", "text"]),
        options: z.array(z.string()),
        when: z.object({ id: z.string(), value: z.string() }).optional(),
      }),
    )
    .optional(),
});
export type Analysis = z.infer<typeof analysisSchema>;
export type Question = NonNullable<Analysis["questions"]>[number];
export async function analyse(source: string): Promise<Analysis> {
  if (import.meta.env.DEV && location.pathname === "/preview") {
    const { sample, fixture } = await import("../features/analysis/fixture");
    if (source !== sample)
      throw Error("Use the sample request for this preview.");
    return analysisSchema.parse(fixture);
  }
  try {
    await apiClient.getHealth();
  } catch {
    throw Error(
      "Cannot reach BriefReady. Your request is still here. Try again later.",
    );
  }
  throw Error(
    "The server is online. Guest analysis isn’t available yet. Your request hasn’t been sent.",
  );
}
