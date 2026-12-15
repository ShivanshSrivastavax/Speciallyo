import { z } from "zod";

export const followUpSchema = z.object({
  type: z.enum(["letter_only", "date_plan", "two_options"]).default("letter_only"),
  note: z.string().max(5000).default(""),
  option1: z.string().max(120).default(""),
  option2: z.string().max(120).default(""),
  twoOptionsPrompt: z.string().max(200).default(""),
});

export function readFollowUp(stored: string | null) {
  if (stored) {
    try {
      const result = followUpSchema.safeParse(JSON.parse(stored));
      if (result.success) return result.data;
    } catch {
      // Existing proposals may store a plain-text letter.
    }
  }
  return { type: "letter_only" as const, note: stored || "", option1: "", option2: "", twoOptionsPrompt: "" };
}
