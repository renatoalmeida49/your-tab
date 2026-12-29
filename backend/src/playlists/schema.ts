import { z } from "zod";
import { objectIdString } from "../ids.js";

export const playlistSchema = z.object({
  name: z.string().trim().min(1).max(200),
  cipherIds: z.array(objectIdString).max(500).default([]),
  // AUSENTE: MANTÉM AS ESCOLHAS QUE A PLAYLIST JÁ TINHA
  versions: z.record(objectIdString, z.string().min(1).max(64)).optional(),
});
