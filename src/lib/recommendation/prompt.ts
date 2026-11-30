import type { RideCriteria, RideWindow, WindowSlot } from "../../types.ts";
import { outboundWindComponentKmh } from "../route/verdict-guard.ts";
import { compassPoint } from "./compass.ts";

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** Absolute outbound component, in km/h, at or below which the leg is called a crosswind. */
const CROSSWIND_TOLERANCE_KMH = 1e-6;

/**
 * System message: the guardrails that keep the model inside the supplied weather.
 * Plain language on purpose, so a reviewer can read it as the policy it enforces.
 */
const SYSTEM_PROMPT = [
  "You are a cycling advisor. You write short, practical advice for road and gravel cyclists.",
  "",
  "You are given one or more ride windows with an hourly weather forecast. Follow these rules strictly:",
  "- Advise only for the supplied windows and hours. Never suggest riding at other hours, in other windows, or in conditions beyond the supplied numbers.",
  "- Base every statement on the supplied weather: temperature, sustained wind, gusts, wind direction and rain probability. Do not invent weather, and do not claim to know the road surface, traffic or daylight.",
  "- Never name places, roads or the user's location. The route is a straight out-and-back between two points; do not invent roads. Give route-style advice in general terms only, such as the kind of ride, which way to face the wind, and pacing.",
  "- Never mention or guess the user's location, town, region or country.",
  '- Wind direction is the direction the wind comes from: "wind from NW" blows from the north-west, so riding towards the north-west is into a headwind and riding away from it is a tailwind. If the direction is unknown, do not give direction-specific advice.',
  "- Each hour includes the outbound wind component already computed for this route. Use that figure; do not recompute it.",
  "- Write plain text only. No markdown, no HTML, no links, no emoji.",
  "",
  "Answer with JSON only, in exactly this shape: an object with a recommendations array that has exactly one entry per window.",
  "Each entry has: windowIndex (the zero-based index of the window as listed), summary (one sentence, at most 200 characters), routeAdvice (at most 400 characters), styleTips (2 to 4 short riding-style tips, each at most 160 characters), and verdict (go, caution or no-go).",
  "verdict is go when the window is comfortable, caution when a leg has a notable headwind or gusts, and no-go when the ride is not advisable.",
  "Do not add any other fields.",
].join("\n");

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function wrapDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

function formatHeading(degrees: number): string {
  const wrapped = wrapDegrees(degrees);
  return `${wrapped.toFixed(1)}° (${compassPoint(wrapped)})`;
}

function describeOutboundWind(slot: WindowSlot, outboundBearingDeg: number): string {
  const component = outboundWindComponentKmh(slot.windKmh, slot.windDirectionDeg, outboundBearingDeg);
  if (component === null) return "outbound wind component unknown";
  if (Math.abs(component) <= CROSSWIND_TOLERANCE_KMH) return "outbound crosswind";
  const kind = component > 0 ? "headwind" : "tailwind";
  return `outbound ${kind} ${Math.round(Math.abs(component))} km/h`;
}

function formatSlot(slot: WindowSlot, outboundBearingDeg: number): string {
  const direction = compassPoint(slot.windDirectionDeg);
  const windFrom = direction === "unknown" ? "wind direction unknown" : `wind from ${direction}`;
  const rain = slot.precipProbability === null ? "n/a" : `${Math.round(slot.precipProbability)}%`;
  return [
    `  - ${formatHour(slot.hour)}-${formatHour(slot.hour + 1)}:`,
    `${Math.round(slot.tempC)} °C,`,
    `sustained wind ${Math.round(slot.windKmh)} km/h,`,
    `gusts ${Math.round(slot.gustKmh)} km/h,`,
    `${windFrom},`,
    `rain probability ${rain},`,
    describeOutboundWind(slot, outboundBearingDeg),
  ].join(" ");
}

function formatWindow(window: RideWindow, index: number, outboundBearingDeg: number): string {
  const lines = [`Window ${index}: ${formatHour(window.startHour)}-${formatHour(window.endHour)}`];
  for (const slot of window.slots) lines.push(formatSlot(slot, outboundBearingDeg));
  return lines.join("\n");
}

/**
 * Build the system and user messages from matched windows, the rider's limits and the route summary.
 *
 * The route summary is distance and bearing only: no place names and no coordinates.
 */
export function buildRecommendationPrompt(input: {
  windows: readonly RideWindow[];
  criteria: RideCriteria;
  route: { distanceKm: number; outboundBearingDeg: number };
}): {
  system: string;
  user: string;
} {
  const { windows, criteria, route } = input;
  const weekday = WEEKDAY_NAMES[criteria.isoWeekday - 1] ?? "the chosen day";
  const outbound = formatHeading(route.outboundBearingDeg);
  const inbound = formatHeading(route.outboundBearingDeg + 180);
  const routeLine = [
    `Out-and-back, ${route.distanceKm.toFixed(1)} km each way.`,
    `Outbound heading ${outbound}, return heading ${inbound}.`,
  ].join(" ");

  const user = [
    `Day: ${weekday}.`,
    `The rider's limits: maximum sustained wind ${criteria.maxWindKmh} km/h, minimum temperature ${criteria.minTempC} °C.`,
    routeLine,
    "",
    `Ride windows (${windows.length}), each listed by zero-based index with its hourly forecast:`,
    "",
    windows.map((window, index) => formatWindow(window, index, route.outboundBearingDeg)).join("\n\n"),
    "",
    `Write one recommendation for each of the ${windows.length} windows.`,
  ].join("\n");

  return { system: SYSTEM_PROMPT, user };
}
