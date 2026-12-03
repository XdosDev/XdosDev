import { z } from "zod";
import { AGENT_LIMITS } from "@/config/ai";

export const startRunSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(2, "Tell the AI what you'd like.")
    .max(AGENT_LIMITS.maxPromptChars, `Keep your message under ${AGENT_LIMITS.maxPromptChars} characters.`),
});

export const chatQuerySchema = z.object({
  beforeSeq: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(300).default(200),
});
