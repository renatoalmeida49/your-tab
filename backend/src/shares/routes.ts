import { randomBytes } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { ObjectId } from "mongodb";
import { toCipher } from "../ciphers/doc.js";
import type { Collections, ShareDoc } from "../db.js";
import { playlistVersions } from "../playlists/doc.js";
import { shareSchema } from "./schema.js";

interface Options {
  db: Collections;
}

type TokenParams = { Params: { token: string } };

function toShare({ token, type, targetId }: ShareDoc) {
  return { token, type, targetId: targetId.toHexString() };
}

// OS LINKS DO USUÁRIO (EXIGE SESSÃO)
export const shareRoutes: FastifyPluginAsync<Options> = async (app, { db }) => {
  app.get("/", async (request) => {
    const shares = await db.shares.find({ userId: request.userId }).toArray();

    return shares.map(toShare);
  });

  // UM LINK POR PLAYLIST OU CIFRA: COMPARTILHAR DE NOVO DEVOLVE O MESMO
  app.post("/", async (request, reply) => {
    const { type, targetId } = shareSchema.parse(request.body);
    const owned = { _id: new ObjectId(targetId), userId: request.userId };
    const found =
      type === "playlist"
        ? await db.playlists.countDocuments(owned)
        : await db.ciphers.countDocuments(owned);

    if (!found) return reply.code(404).send({ error: "Item não encontrado" });

    const share = await db.shares.findOneAndUpdate(
      { type, targetId: owned._id },
      {
        $setOnInsert: {
          // ALEATÓRIO: O ObjectId SERIA PREVISÍVEL
          token: randomBytes(16).toString("base64url"),
          userId: request.userId,
          createdAt: new Date(),
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    if (!share) throw new Error("Falha ao salvar o link");

    return toShare(share);
  });

  app.delete<TokenParams>("/:token", async (request, reply) => {
    const { deletedCount } = await db.shares.deleteOne({
      token: request.params.token,
      userId: request.userId,
    });

    if (!deletedCount) {
      return reply.code(404).send({ error: "Link não encontrado" });
    }

    return reply.code(204).send();
  });
};

// O QUE O LINK MOSTRA. SEM SESSÃO E SÓ LEITURA: QUEM TEM O TOKEN VÊ A VERSÃO
// ATUAL DA PLAYLIST OU DA CIFRA
export const sharedRoutes: FastifyPluginAsync<Options> = async (
  app,
  { db }
) => {
  app.get<TokenParams>("/:token", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    reply.header("X-Robots-Tag", "noindex");

    const missing = () =>
      reply.code(404).send({ error: "Link não encontrado" });
    const share = await db.shares.findOne({ token: request.params.token });

    if (!share) return missing();

    const { type, targetId, userId } = share;

    if (type === "cipher") {
      const cipher = await db.ciphers.findOne({ _id: targetId, userId });

      if (!cipher) return missing();

      return {
        type,
        name: cipher.title,
        cipherIds: [targetId.toHexString()],
        versions: {},
        ciphers: [toCipher(cipher)],
      };
    }

    const playlist = await db.playlists.findOne({ _id: targetId, userId });

    if (!playlist) return missing();

    const ciphers = await db.ciphers
      .find({ _id: { $in: playlist.cipherIds }, userId })
      .toArray();

    return {
      type,
      name: playlist.name,
      cipherIds: playlist.cipherIds.map((id) => id.toHexString()),
      versions: playlistVersions(playlist),
      ciphers: ciphers.map(toCipher),
    };
  });
};
