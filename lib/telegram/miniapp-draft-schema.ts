import { z } from "zod";
import { childInput } from "@/lib/community/validation";

const fields = z.object({
  firstName: z.string().max(100),
  lastName: z.string().max(100),
  phone: z.string().max(25),
  dateOfBirth: z.string().max(10),
  city: z.string().max(150),
  cityId: z.string().max(4).nullable(),
  maritalStatus: z.enum(["", "single", "married", "divorced", "widowed"]),
  spouseName: z.string().max(150),
  hasChildren: z.boolean(),
  childrenData: z.array(childInput).max(20),
  agreedToPrivacy: z.boolean(),
}).strict().partial();
const gender = z.enum(["male", "female"]);
export const draftAnswers = z.discriminatedUnion("affiliation", [
  z.object({ affiliation: z.literal("maternal"), gender }).strict(),
  z.object({ affiliation: z.literal("giyur"), gender, giyurStage: z.enum(["advanced", "completed"]) }).strict(),
]);
export const schema = z.object({
  expires: z.number().int(),
  answers: draftAnswers.optional(),
  fields: fields.optional(),
}).strict();

export type DraftAnswers = z.infer<typeof draftAnswers>;
export type DraftFields = z.infer<typeof fields>;
export type Draft = Omit<z.infer<typeof schema>, "expires">;
