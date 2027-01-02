// The Simulations a Lesson can show, by the name its MDX uses. See docs/authoring.md.
import type { Locale } from "@lgbg/content";
import type { ComponentType } from "react";
import { PipelineSimulation } from "./pipeline";

export const SIMULATIONS: Record<string, ComponentType<{ locale: Locale }>> = { PipelineSimulation };
