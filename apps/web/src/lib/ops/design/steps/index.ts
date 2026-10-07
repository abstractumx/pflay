import "server-only";
import { backSteps } from "@/lib/ops/design/steps/back";
import { coreSteps } from "@/lib/ops/design/steps/core";
import { frontSteps } from "@/lib/ops/design/steps/front";

// Steps of every designed process (server only; pages pass them to client components).
export const processSteps = { ...coreSteps, ...frontSteps, ...backSteps };
