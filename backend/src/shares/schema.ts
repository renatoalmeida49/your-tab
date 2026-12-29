import { z } from "zod";
import { objectIdString } from "../ids.js";

export const shareSchema = z.object({
  type: z.enum(["playlist", "cipher"]),
  targetId: objectIdString,
});

export type ShareType = z.infer<typeof shareSchema>["type"];
