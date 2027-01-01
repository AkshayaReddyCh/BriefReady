import { env } from "@/utils/env";

export interface HealthResponse {
  status: string;
  application: string;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${env.apiBaseUrl}${path}`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    ...init,
  });

  if (!response.ok) {
    throw new ApiError(
      `Request failed with status ${response.status}`,
      response.status,
    );
  }

  return (await response.json()) as T;
}

export const apiClient = {
  analyse: (
    source: string,
    signal: AbortSignal,
    questionnaireLanguage?: "en" | "te" | "hi" | "mr" | "kn",
  ) =>
    request<unknown>("/api/v1/analysis?mode=gemini", {
      method: "POST",
      body: JSON.stringify(
        questionnaireLanguage && questionnaireLanguage !== "en"
          ? { source, questionnaire_language: questionnaireLanguage }
          : { source },
      ),
      signal,
      cache: "no-store",
    }),
  getHealth: () => request<HealthResponse>("/health"),
};
