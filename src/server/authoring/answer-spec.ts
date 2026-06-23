import { z } from "zod";

const textSpec = z.object({
  type: z.literal("text"),
  answer: z.string().min(1),
  caseSensitive: z.boolean().optional(),
});

const multipleChoiceSpec = z
  .object({
    type: z.literal("multiple_choice"),
    options: z.array(z.string().min(1)).min(2),
    correctIndex: z.number().int().nonnegative(),
  })
  .refine((s) => s.correctIndex < s.options.length, {
    message: "correctIndex must be within options range",
    path: ["correctIndex"],
  });

const qrSpec = z.object({ type: z.literal("qr"), code: z.string().min(1) });
const photoSpec = z.object({ type: z.literal("photo") });
const locationOnlySpec = z.object({ type: z.literal("location_only") });

export const answerSpecSchema = z.discriminatedUnion("type", [
  textSpec,
  multipleChoiceSpec,
  qrSpec,
  photoSpec,
  locationOnlySpec,
]);

export type AnswerSpec = z.infer<typeof answerSpecSchema>;

export function parseAnswerSpec(value: unknown): AnswerSpec {
  return answerSpecSchema.parse(value);
}
