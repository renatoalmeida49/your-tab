import type { FastifyInstance } from "fastify";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { ensureIndexes } from "../src/db.js";

let mongo: MongoMemoryServer;
let client: MongoClient;
let db: Db;
let app: FastifyInstance;

// O "TOKEN" DO GOOGLE NOS TESTES É O PRÓPRIO googleId; "invalido" FALHA
async function verifyGoogleToken(credential: string) {
  if (credential === "invalido") throw new Error("token inválido");

  return {
    googleId: credential,
    email: `${credential}@exemplo.com`,
    name: credential,
  };
}

const VERSION = {
  id: "v1",
  name: "",
  instrument: "guitar",
  tuning: ["E", "B", "G", "D", "A", "E"],
  tone: "F",
  parts: [
    { id: "a", type: "textField", info: { text: "Intro" } },
    { id: "b", type: "verse", info: { chords: "Fmaj7   G7" } },
    { id: "c", type: "tab", info: { text: "e|--1--|" } },
  ],
};

const SONG = {
  title: "Garota de Ipanema",
  artist: "Tom Jobim",
  versions: [VERSION],
};

const BASS = {
  ...VERSION,
  id: "v2",
  name: "Show",
  instrument: "bass",
  tuning: ["G", "D", "A", "E"],
  tone: "G",
};

async function login(googleId: string): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/google",
    payload: { credential: googleId },
  });
  const session = response.cookies.find(({ name }) => name === "session");

  return `session=${session!.value}`;
}

function as(cookie: string) {
  return (
    method: "GET" | "POST" | "PUT" | "DELETE",
    url: string,
    payload?: object
  ) => app.inject({ method, url, payload, headers: { cookie } });
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  client = await MongoClient.connect(mongo.getUri());
  db = client.db("test");
  await ensureIndexes(db);
  app = await buildApp({
    db,
    verifyGoogleToken,
    googleClientId: "client-id-de-teste",
    jwtSecret: "x".repeat(32),
    corsOrigin: "http://localhost:5173",
    secureCookie: false,
  });
});

afterAll(async () => {
  await app.close();
  await client.close();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all(
    ["ciphers", "playlists", "shares"].map((name) =>
      db.collection(name).deleteMany({})
    )
  );
});

describe("autenticação", () => {
  it("login com Google cria o usuário e abre a sessão", async () => {
    const api = as(await login("alice"));
    const me = await api("GET", "/api/auth/me");

    expect(me.statusCode).toBe(200);
    expect(me.json().user).toMatchObject({
      email: "alice@exemplo.com",
      name: "alice",
    });
  });

  it("logar de novo reaproveita o mesmo usuário", async () => {
    const first = (
      await as(await login("bruno"))("GET", "/api/auth/me")
    ).json();
    const second = (
      await as(await login("bruno"))("GET", "/api/auth/me")
    ).json();

    expect(second.user.id).toBe(first.user.id);
  });

  it("token do Google inválido responde 401", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/google",
      payload: { credential: "invalido" },
    });

    expect(response.statusCode).toBe(401);
  });

  it("sem sessão, /me responde que não há usuário", async () => {
    for (const cookie of ["", "session=forjado"]) {
      const me = await as(cookie)("GET", "/api/auth/me");

      expect(me.statusCode).toBe(200);
      expect(me.json()).toEqual({ user: null });
    }
  });

  it("logout encerra a sessão", async () => {
    const response = await as(await login("alice"))("POST", "/api/auth/logout");
    const session = response.cookies.find(({ name }) => name === "session");

    expect(response.statusCode).toBe(204);
    expect(session?.value).toBe("");
  });

  it("entrega o client id do Google", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/config",
    });

    expect(response.json()).toEqual({ googleClientId: "client-id-de-teste" });
  });

  it("rotas protegidas exigem sessão", async () => {
    for (const url of ["/api/ciphers", "/api/playlists"]) {
      expect((await app.inject({ method: "GET", url })).statusCode).toBe(401);
    }
    expect(
      (await as("session=forjado")("GET", "/api/ciphers")).statusCode
    ).toBe(401);
  });
});

describe("cifras", () => {
  it("cria, lê, lista, edita e apaga", async () => {
    const api = as(await login("alice"));

    const created = await api("POST", "/api/ciphers", SONG);
    expect(created.statusCode).toBe(201);
    const { id } = created.json();

    expect((await api("GET", `/api/ciphers/${id}`)).json()).toMatchObject(SONG);

    const list = (await api("GET", "/api/ciphers")).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id, title: SONG.title });
    expect(list[0].versions).toEqual([
      { id: "v1", name: "", instrument: "guitar", tone: "F" },
    ]);

    const edited = await api("PUT", `/api/ciphers/${id}`, {
      ...SONG,
      versions: [{ ...VERSION, tone: "G" }],
    });
    expect(edited.json().versions[0].tone).toBe("G");

    expect((await api("DELETE", `/api/ciphers/${id}`)).statusCode).toBe(204);
    expect((await api("GET", `/api/ciphers/${id}`)).statusCode).toBe(404);
  });

  it("rejeita cifra com formato inválido", async () => {
    const api = as(await login("alice"));
    const response = await api("POST", "/api/ciphers", {
      ...SONG,
      versions: [{ ...VERSION, parts: [{ id: "a", type: "solo", info: {} }] }],
    });

    expect(response.statusCode).toBe(400);
  });

  it("um usuário não vê nem altera cifras de outro", async () => {
    const alice = as(await login("alice"));
    const bruno = as(await login("bruno"));
    const { id } = (await alice("POST", "/api/ciphers", SONG)).json();

    expect((await bruno("GET", "/api/ciphers")).json()).toEqual([]);
    expect((await bruno("GET", `/api/ciphers/${id}`)).statusCode).toBe(404);
    expect((await bruno("PUT", `/api/ciphers/${id}`, SONG)).statusCode).toBe(
      404
    );
    expect((await bruno("DELETE", `/api/ciphers/${id}`)).statusCode).toBe(404);
    expect((await alice("GET", `/api/ciphers/${id}`)).statusCode).toBe(200);
  });

  it("id malformado responde 404", async () => {
    const api = as(await login("alice"));

    expect((await api("GET", "/api/ciphers/nao-e-um-id")).statusCode).toBe(404);
  });

  it("cifra nova entra no topo; editar não muda a ordem", async () => {
    const api = as(await login("alice"));
    const a = (await api("POST", "/api/ciphers", SONG)).json().id;
    const b = (await api("POST", "/api/ciphers", SONG)).json().id;

    await api("PUT", `/api/ciphers/${a}`, { ...SONG, title: "Editada" });

    const ids = (await api("GET", "/api/ciphers"))
      .json()
      .map(({ id }: { id: string }) => id);
    expect(ids).toEqual([b, a]);
  });

  it("reordena o acervo", async () => {
    const api = as(await login("alice"));
    const a = (await api("POST", "/api/ciphers", SONG)).json().id;
    const b = (await api("POST", "/api/ciphers", SONG)).json().id;
    const c = (await api("POST", "/api/ciphers", SONG)).json().id;
    const ids = async () =>
      (await api("GET", "/api/ciphers"))
        .json()
        .map(({ id }: { id: string }) => id);

    const response = await api("PUT", "/api/ciphers/order", { ids: [a, c, b] });
    expect(response.statusCode).toBe(204);
    expect(await ids()).toEqual([a, c, b]);

    // A PRÓXIMA NOVA CONTINUA ENTRANDO NO TOPO
    const d = (await api("POST", "/api/ciphers", SONG)).json().id;
    expect(await ids()).toEqual([d, a, c, b]);
  });

  it("ordem que não bate com o acervo responde 409", async () => {
    const alice = as(await login("alice"));
    const bruno = as(await login("bruno"));
    const a = (await alice("POST", "/api/ciphers", SONG)).json().id;
    const b = (await alice("POST", "/api/ciphers", SONG)).json().id;
    const outra = (await bruno("POST", "/api/ciphers", SONG)).json().id;

    for (const ids of [[a], [a, b, outra], [a, outra]]) {
      const response = await alice("PUT", "/api/ciphers/order", { ids });
      expect(response.statusCode).toBe(409);
    }
    const repeated = await alice("PUT", "/api/ciphers/order", { ids: [a, a] });
    expect(repeated.statusCode).toBe(400);
  });

  it("cifras sem posição (antigas) ficam na ordem de atualização", async () => {
    const api = as(await login("alice"));
    const a = (await api("POST", "/api/ciphers", SONG)).json().id;
    const b = (await api("POST", "/api/ciphers", SONG)).json().id;
    const c = (await api("POST", "/api/ciphers", SONG)).json().id;
    const ciphers = db.collection("ciphers");

    await ciphers.updateMany({}, { $unset: { position: "" } });
    for (const [id, minute] of [
      [a, 3],
      [b, 1],
      [c, 2],
    ] as const) {
      await ciphers.updateOne(
        { _id: new ObjectId(id) },
        { $set: { updatedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)) } }
      );
    }

    const d = (await api("POST", "/api/ciphers", SONG)).json().id;
    const ids = (await api("GET", "/api/ciphers"))
      .json()
      .map(({ id }: { id: string }) => id);
    expect(ids).toEqual([d, a, c, b]);
  });
});

describe("playlists", () => {
  it("guarda as cifras na ordem enviada", async () => {
    const api = as(await login("alice"));
    const a = (await api("POST", "/api/ciphers", SONG)).json().id;
    const b = (await api("POST", "/api/ciphers", SONG)).json().id;

    const created = await api("POST", "/api/playlists", {
      name: "Repertório Luau",
      cipherIds: [b, a, b],
    });
    expect(created.statusCode).toBe(201);

    const { id } = created.json();
    const reordered = await api("PUT", `/api/playlists/${id}`, {
      name: "Luau",
      cipherIds: [a, b],
    });
    expect(reordered.json()).toMatchObject({ name: "Luau", cipherIds: [a, b] });
    expect((await api("GET", "/api/playlists")).json()).toHaveLength(1);
  });

  it("não aceita cifra de outro usuário", async () => {
    const alice = as(await login("alice"));
    const bruno = as(await login("bruno"));
    const { id } = (await alice("POST", "/api/ciphers", SONG)).json();

    const response = await bruno("POST", "/api/playlists", {
      name: "Roubada",
      cipherIds: [id],
    });

    expect(response.statusCode).toBe(400);
  });

  it("apagar a cifra tira ela das playlists", async () => {
    const api = as(await login("alice"));
    const a = (await api("POST", "/api/ciphers", SONG)).json().id;
    const b = (await api("POST", "/api/ciphers", SONG)).json().id;
    const { id } = (
      await api("POST", "/api/playlists", {
        name: "Luau",
        cipherIds: [a, b, a],
      })
    ).json();

    await api("DELETE", `/api/ciphers/${a}`);

    expect((await api("GET", `/api/playlists/${id}`)).json().cipherIds).toEqual(
      [b]
    );
  });

  it("apaga a playlist sem apagar as cifras", async () => {
    const api = as(await login("alice"));
    const a = (await api("POST", "/api/ciphers", SONG)).json().id;
    const { id } = (
      await api("POST", "/api/playlists", { name: "Luau", cipherIds: [a] })
    ).json();

    expect((await api("DELETE", `/api/playlists/${id}`)).statusCode).toBe(204);
    expect((await api("GET", `/api/playlists/${id}`)).statusCode).toBe(404);
    expect((await api("GET", `/api/ciphers/${a}`)).statusCode).toBe(200);
  });
});

describe("compartilhar por link", () => {
  const visitor = (token: string) =>
    app.inject({ method: "GET", url: `/api/shared/${token}` });

  async function setup() {
    const api = as(await login("alice"));
    const a = (
      await api("POST", "/api/ciphers", { ...SONG, title: "A" })
    ).json().id;
    const b = (
      await api("POST", "/api/ciphers", { ...SONG, title: "B" })
    ).json().id;
    const playlist = (
      await api("POST", "/api/playlists", { name: "Show", cipherIds: [b, a] })
    ).json().id;
    const share = async (type: string, targetId: string) =>
      (await api("POST", "/api/shares", { type, targetId })).json().token;

    return { api, a, b, playlist, share };
  }

  it("a playlist abre sem sessão, na ordem, sem dados do dono", async () => {
    const { a, b, playlist, share } = await setup();
    const response = await visitor(await share("playlist", playlist));

    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["x-robots-tag"]).toBe("noindex");
    expect(response.json()).toMatchObject({
      type: "playlist",
      name: "Show",
      cipherIds: [b, a],
    });
    expect(response.json().ciphers).toHaveLength(2);
    expect(response.json().ciphers[0].versions).toEqual([VERSION]);
    expect(response.body).not.toMatch(/userId|alice|position/);
  });

  it("o link mostra sempre a versão atual", async () => {
    const { api, a, playlist, share } = await setup();
    const token = await share("playlist", playlist);

    await api("PUT", `/api/ciphers/${a}`, { ...SONG, title: "A2" });
    await api("PUT", `/api/playlists/${playlist}`, {
      name: "Show 2",
      cipherIds: [a],
    });

    const shared = (await visitor(token)).json();

    expect(shared).toMatchObject({ name: "Show 2", cipherIds: [a] });
    expect(shared.ciphers).toHaveLength(1);
    expect(shared.ciphers[0]).toMatchObject({ title: "A2" });
  });

  it("a cifra avulsa abre sozinha", async () => {
    const { a, share } = await setup();

    expect((await visitor(await share("cipher", a))).json()).toMatchObject({
      type: "cipher",
      name: "A",
      cipherIds: [a],
      ciphers: [{ id: a, title: "A" }],
    });
  });

  it("compartilhar de novo devolve o mesmo link; desativar troca", async () => {
    const { api, playlist, share } = await setup();
    const [token, again] = await Promise.all([
      share("playlist", playlist),
      share("playlist", playlist),
    ]);

    expect(again).toBe(token);
    expect((await api("GET", "/api/shares")).json()).toEqual([
      { token, type: "playlist", targetId: playlist },
    ]);

    expect((await api("DELETE", `/api/shares/${token}`)).statusCode).toBe(204);
    expect((await visitor(token)).statusCode).toBe(404);
    expect((await api("DELETE", `/api/shares/${token}`)).statusCode).toBe(404);
    expect(await share("playlist", playlist)).not.toBe(token);
  });

  it("outro usuário não compartilha, não vê e não desativa", async () => {
    const { a, playlist, share } = await setup();
    const token = await share("playlist", playlist);
    const other = as(await login("bruno"));

    for (const payload of [
      { type: "playlist", targetId: playlist },
      { type: "cipher", targetId: a },
    ]) {
      expect((await other("POST", "/api/shares", payload)).statusCode).toBe(
        404
      );
    }
    expect((await other("GET", "/api/shares")).json()).toEqual([]);
    expect((await other("DELETE", `/api/shares/${token}`)).statusCode).toBe(
      404
    );
    expect((await visitor(token)).statusCode).toBe(200);
  });

  it("excluir a playlist ou a cifra derruba o link", async () => {
    const { api, a, playlist, share } = await setup();
    const tokens = [
      await share("playlist", playlist),
      await share("cipher", a),
    ];

    await api("DELETE", `/api/playlists/${playlist}`);
    await api("DELETE", `/api/ciphers/${a}`);

    for (const token of tokens) {
      expect((await visitor(token)).statusCode).toBe(404);
    }
    expect((await api("GET", "/api/shares")).json()).toEqual([]);
  });

  it("gerenciar links exige sessão", async () => {
    const anonymous = as("");

    expect((await anonymous("GET", "/api/shares")).statusCode).toBe(401);
    expect((await anonymous("POST", "/api/shares", {})).statusCode).toBe(401);
    expect((await anonymous("DELETE", "/api/shares/x")).statusCode).toBe(401);
  });

  it("recusa tipo ou id inválido", async () => {
    const { api, a } = await setup();

    for (const payload of [
      { type: "user", targetId: a },
      { type: "cipher", targetId: "x" },
    ]) {
      expect((await api("POST", "/api/shares", payload)).statusCode).toBe(400);
    }
  });
});

describe("versões", () => {
  // COMO FICAVA NO BANCO ANTES DAS VERSÕES
  async function legacy(api: ReturnType<typeof as>) {
    const { id } = (await api("GET", "/api/auth/me")).json().user;
    const { id: _id, name: _name, ...fields } = VERSION;
    const { insertedId } = await db.collection("ciphers").insertOne({
      ...fields,
      title: "Antiga",
      artist: "Tom Jobim",
      userId: new ObjectId(id as string),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return insertedId;
  }

  it("guarda várias versões da mesma música", async () => {
    const api = as(await login("alice"));
    const electric = { ...VERSION, id: "v3", instrument: "electric" };
    const song = { ...SONG, versions: [VERSION, BASS, electric] };
    const { id } = (await api("POST", "/api/ciphers", song)).json();

    expect((await api("GET", `/api/ciphers/${id}`)).json()).toMatchObject(song);
    expect((await api("GET", "/api/ciphers")).json()[0].versions).toEqual([
      { id: "v1", name: "", instrument: "guitar", tone: "F" },
      { id: "v2", name: "Show", instrument: "bass", tone: "G" },
      { id: "v3", name: "", instrument: "electric", tone: "F" },
    ]);
  });

  it("cifra antiga é lida como uma versão e convertida ao salvar", async () => {
    const api = as(await login("alice"));
    const _id = await legacy(api);
    const url = `/api/ciphers/${_id.toHexString()}`;

    expect((await api("GET", url)).json().versions).toEqual([VERSION]);
    expect((await api("GET", "/api/ciphers")).json()[0].versions).toEqual([
      { id: "v1", name: "", instrument: "guitar", tone: "F" },
    ]);

    const versions = [VERSION, BASS];
    const saved = await api("PUT", url, { title: "Antiga", versions });
    const doc = await db.collection("ciphers").findOne({ _id });

    expect(saved.json().versions).toEqual(versions);
    expect(doc?.versions).toEqual(versions);
    for (const field of ["instrument", "tuning", "tone", "parts"]) {
      expect(doc).not.toHaveProperty(field);
    }
  });

  it("recusa o formato antigo, sem versão ou com versão repetida", async () => {
    const api = as(await login("alice"));
    const song = { ...SONG, versions: [VERSION, BASS] };
    const { id } = (await api("POST", "/api/ciphers", song)).json();
    const { versions: _versions, ...info } = SONG;

    for (const body of [
      { ...info, ...VERSION },
      { ...info, versions: [] },
      { ...info, versions: [VERSION, VERSION] },
    ]) {
      const response = await api("PUT", `/api/ciphers/${id}`, body);

      expect(response.statusCode).toBe(400);
    }
    expect(
      (await api("GET", `/api/ciphers/${id}`)).json().versions
    ).toHaveLength(2);
  });

  it("aceita música acima de 1 MB", async () => {
    const api = as(await login("alice"));
    const text = "x".repeat(700_000);
    const parts = [{ id: "a", type: "textField", info: { text } }];
    const response = await api("POST", "/api/ciphers", {
      ...SONG,
      versions: [
        { ...VERSION, parts },
        { ...BASS, parts },
      ],
    });

    expect(response.statusCode).toBe(201);
  });

  it("a playlist guarda a versão de cada cifra, e o link a mostra", async () => {
    const api = as(await login("alice"));
    const song = { ...SONG, versions: [VERSION, BASS] };
    const a = (await api("POST", "/api/ciphers", song)).json().id;
    const b = (await api("POST", "/api/ciphers", song)).json().id;
    const created = await api("POST", "/api/playlists", {
      name: "Casamento",
      cipherIds: [a, b],
      versions: { [a]: "v2" },
    });
    const url = `/api/playlists/${created.json().id}`;

    expect(created.json().versions).toEqual({ [a]: "v2" });

    // SEM versions: MANTÉM
    await api("PUT", url, { name: "Casamento", cipherIds: [b, a] });
    expect((await api("GET", url)).json().versions).toEqual({ [a]: "v2" });

    const both = { [a]: "v2", [b]: "v2" };
    await api("PUT", url, { name: "Show", cipherIds: [b, a], versions: both });

    const { token } = (
      await api("POST", "/api/shares", {
        type: "playlist",
        targetId: created.json().id,
      })
    ).json();
    const shared = await app.inject({ url: `/api/shared/${token}` });

    expect(shared.json().versions).toEqual(both);
    expect(shared.json().ciphers[0].versions).toEqual([VERSION, BASS]);
    expect(shared.body).not.toMatch(/userId|alice/);

    // EXCLUIR A CIFRA LEVA A ESCOLHA JUNTO
    await api("DELETE", `/api/ciphers/${a}`);
    expect((await api("GET", url)).json().versions).toEqual({ [b]: "v2" });
  });

  it("recusa versão da playlist fora do formato", async () => {
    const api = as(await login("alice"));

    for (const versions of [{ x: "v1" }, ["v1"], "v1"]) {
      const response = await api("POST", "/api/playlists", {
        name: "Show",
        versions,
      });

      expect(response.statusCode).toBe(400);
    }
  });
});
