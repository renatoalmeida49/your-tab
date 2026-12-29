import { z } from "zod";
import { objectIdString } from "../ids.js";

// ESPELHA src/types/song.ts DO FRONTEND: A CIFRA É SALVA NO MESMO FORMATO
// QUE O EDITOR USA, ENTÃO ABRIR E SALVAR NÃO PERDE NADA
const part = z.discriminatedUnion("type", [
  z.object({
    id: z.string().min(1),
    type: z.literal("tab"),
    info: z.object({ text: z.string() }),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("verse"),
    info: z.object({ chords: z.string() }),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("textField"),
    info: z.object({ text: z.string() }),
  }),
]);

// UMA ABA DO EDITOR: A MÚSICA PARA UM INSTRUMENTO, COM TOM E CONTEÚDO PRÓPRIOS
const versionSchema = z.object({
  id: z.string().min(1).max(64),
  // VAZIO: O APP MOSTRA O NOME DO INSTRUMENTO
  name: z.string().trim().max(60).default(""),
  // guitar: VIOLÃO; electric: GUITARRA
  instrument: z.enum(["guitar", "electric", "bass", "ukulele"]),
  tuning: z.array(z.string().max(4)).min(1).max(12),
  tone: z.string().max(10).default(""),
  parts: z.array(part).max(1000),
});

export type VersionFields = z.infer<typeof versionSchema>;

// versions É OBRIGATÓRIO: UMA ABA DO NAVEGADOR AINDA NO FORMATO ANTIGO RECEBE
// 400 EM VEZ DE APAGAR AS OUTRAS VERSÕES DA MÚSICA
export const cipherSchema = z.object({
  title: z.string().trim().max(200).default(""),
  artist: z.string().trim().max(200).default(""),
  versions: z
    .array(versionSchema)
    .min(1)
    .max(10)
    .refine(
      (versions) =>
        new Set(versions.map(({ id }) => id)).size === versions.length,
      { message: "versão repetida" }
    ),
});

export type CipherFields = z.infer<typeof cipherSchema>;

// A ORDEM NOVA DO ACERVO: TODAS AS CIFRAS DO USUÁRIO, CADA UMA UMA VEZ
export const cipherOrderSchema = z.object({
  ids: z
    .array(objectIdString)
    .max(5000)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "cifra repetida",
    }),
});
