/**
 * OpenRouter chat-completion bodies.
 * A schema-valid answer is one recommendation per window; the malformed builders are the shapes
 * `requestRecommendations` turns into `invalid-output` or `unavailable`.
 */
import type { Verdict } from "@/types";

export interface RecommendationEntry {
  windowIndex: number;
  summary: string;
  routeAdvice: string;
  styleTips: string[];
  verdict: Verdict;
}

const SUMMARY = "Mild and fairly calm, good for a steady ride.";
const ROUTE_ADVICE = "Start into the wind and finish with it behind you.";
const STYLE_TIPS: readonly string[] = ["Keep a steady cadence.", "Layer up for the cooler start."];

export function recommendationEntry(
  windowIndex: number,
  overrides: Partial<Omit<RecommendationEntry, "windowIndex">> = {},
): RecommendationEntry {
  return {
    windowIndex,
    summary: overrides.summary ?? SUMMARY,
    routeAdvice: overrides.routeAdvice ?? ROUTE_ADVICE,
    styleTips: overrides.styleTips ?? [...STYLE_TIPS],
    verdict: overrides.verdict ?? "go",
  };
}

/** Model message content: the JSON object `parseRecommendations` accepts or rejects. */
export function recommendationContent(entries: readonly RecommendationEntry[]): string {
  return JSON.stringify({ recommendations: entries });
}

export interface ChatCompletionBody {
  error?: unknown;
  choices: {
    error?: unknown;
    message: { content?: string | null };
  }[];
}

export function chatCompletionWithContent(content: string | null): ChatCompletionBody {
  return { choices: [{ message: { content } }] };
}

/** Choice message with no `content` field. The client treats that as unavailable. */
export function chatCompletionMissingContent(): ChatCompletionBody {
  return { choices: [{ message: {} }] };
}

/**
 * Provider `error` beside a schema-valid answer.
 * The client must reject the body before it reads `content`.
 */
export function chatCompletionProviderError(content: string): ChatCompletionBody {
  return {
    error: { message: "provider error" },
    choices: [{ message: { content } }],
  };
}
