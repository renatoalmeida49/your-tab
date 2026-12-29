import { MongoClient, type Collection, type Db, type ObjectId } from "mongodb";
import type { VersionFields } from "./ciphers/schema.js";
import type { ShareType } from "./shares/schema.js";

export interface UserDoc {
  _id: ObjectId;
  googleId: string;
  email: string;
  name: string;
  picture?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ANTES DAS VERSÕES, OS CAMPOS DE UMA SÓ FICAVAM DIRETO NA CIFRA. CONTINUA
// ASSIM NO BANCO ATÉ ELA SER SALVA DE NOVO (LEIA COM versionsOf)
export interface CipherDoc extends Partial<Omit<VersionFields, "id" | "name">> {
  _id: ObjectId;
  userId: ObjectId;
  title: string;
  artist: string;
  versions?: VersionFields[];
  // ORDEM DO ACERVO (MENOR PRIMEIRO). CIFRA ANTIGA PODE NÃO TER: GANHA AO
  // LISTAR (VER ensurePositions)
  position?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlaylistDoc {
  _id: ObjectId;
  userId: ObjectId;
  name: string;
  // ORDEM DA LISTA = ORDEM DO REPERTÓRIO
  cipherIds: ObjectId[];
  // id DA CIFRA -> id DA VERSÃO. SEM ENTRADA (OU VERSÃO QUE NÃO EXISTE MAIS):
  // A PRIMEIRA DA CIFRA
  versions?: Record<string, string>;
  createdAt: Date;
  updatedAt: Date;
}

// LINK PÚBLICO DE LEITURA PARA UMA PLAYLIST OU CIFRA
export interface ShareDoc {
  _id: ObjectId;
  token: string;
  userId: ObjectId;
  type: ShareType;
  targetId: ObjectId;
  createdAt: Date;
}

export interface Collections {
  users: Collection<UserDoc>;
  ciphers: Collection<CipherDoc>;
  playlists: Collection<PlaylistDoc>;
  shares: Collection<ShareDoc>;
}

export function collections(db: Db): Collections {
  return {
    users: db.collection<UserDoc>("users"),
    ciphers: db.collection<CipherDoc>("ciphers"),
    playlists: db.collection<PlaylistDoc>("playlists"),
    shares: db.collection<ShareDoc>("shares"),
  };
}

export async function ensureIndexes(db: Db): Promise<void> {
  const { users, ciphers, playlists, shares } = collections(db);

  await Promise.all([
    users.createIndex({ googleId: 1 }, { unique: true }),
    ciphers.createIndex({ userId: 1, position: 1 }),
    playlists.createIndex({ userId: 1, updatedAt: -1 }),
    playlists.createIndex({ cipherIds: 1 }),
    shares.createIndex({ token: 1 }, { unique: true }),
    shares.createIndex({ type: 1, targetId: 1 }, { unique: true }),
    shares.createIndex({ userId: 1 }),
  ]);
}

export async function connect(
  url: string,
  dbName: string
): Promise<{ client: MongoClient; db: Db }> {
  const client = await MongoClient.connect(url);
  const db = client.db(dbName);

  await ensureIndexes(db);

  return { client, db };
}
