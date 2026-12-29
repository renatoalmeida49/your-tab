import type { PlaylistDoc } from "../db.js";

// A VERSÃO ESCOLHIDA DE CADA CIFRA. SÓ DAS QUE ESTÃO NA PLAYLIST: A ESCOLHA DE
// UMA CIFRA QUE SAIU (OU FOI EXCLUÍDA) NÃO APARECE MAIS
export function playlistVersions(
  playlist: Pick<PlaylistDoc, "cipherIds" | "versions">
): Record<string, string> {
  const ids = new Set(playlist.cipherIds.map((id) => id.toHexString()));

  return Object.fromEntries(
    Object.entries(playlist.versions ?? {}).filter(([id]) => ids.has(id))
  );
}
