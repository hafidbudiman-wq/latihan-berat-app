import "server-only";
import data from "@/data/exercises.json";
import type { Exercise, ExerciseSummary } from "./types";
import { imageUrl } from "./labels";
import { dumbbellAlternatives } from "./alternatives";

const EXERCISES = data as Exercise[];
const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

let ALTS: Map<string, Exercise[]> | null = null;
/** Pengganti versi dumbel (dihitung sekali saat build). */
export function getAlternatives(id: string): Exercise[] {
  ALTS ??= new Map(EXERCISES.map((e) => [e.id, dumbbellAlternatives(e, EXERCISES, 3)]));
  return ALTS.get(id) ?? [];
}

export function getExercise(id: string): Exercise | undefined {
  return BY_ID.get(id);
}

export function toSummary(e: Exercise): ExerciseSummary {
  return {
    id: e.id,
    name: e.name,
    equipment: e.equipment,
    level: e.level,
    primaryMuscles: e.primaryMuscles,
    secondaryMuscles: e.secondaryMuscles,
    image: e.images[0] ? imageUrl(e.images[0]) : null,
    frames: e.images.map(imageUrl),
    alt: getAlternatives(e.id)[0]?.id ?? null,
  };
}

export function allSummaries(): ExerciseSummary[] {
  return EXERCISES.map(toSummary);
}

export function allIds(): string[] {
  return EXERCISES.map((e) => e.id);
}
