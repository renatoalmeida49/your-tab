import { test, expect } from "./helpers";
import type { FakeApi } from "./fake-api";
import type { Page } from "@playwright/test";

function song(title: string, tone: string) {
  return {
    title,
    artist: `Artista ${title}`,
    instrument: "guitar",
    tuning: ["e", "B", "G", "D", "A", "E"],
    tone,
    parts: [{ id: "p1", type: "verse", info: { chords: `${tone} G` } }],
  };
}

function setup(api: FakeApi) {
  const first = api.addCipher(song("Primeira", "C"));
  const second = api.addCipher(song("Segunda", "D"));
  // ORDEM DIFERENTE DA DO ACERVO
  const playlist = api.addPlaylist("Show", [first.id, second.id]);

  return { first, second, playlist };
}

async function openLibrary(page: Page): Promise<void> {
  await page.locator(".account-menu__trigger").click();
  await page.locator(".account-menu__library").click();
}

test.describe("dono", () => {
  test("compartilha a playlist, copia e desativa o link", async ({
    page,
    api,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    api.signIn();
    const { playlist } = setup(api);

    await page.goto("/");
    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();
    await page.locator(".library__share-playlist").click();

    const token = () => api.shares[0]?.token;
    const url = page.locator(".share__url");

    await expect(url).toHaveValue(/\/s\/token\d+$/);
    expect(api.shares).toEqual([
      { token: token(), type: "playlist", targetId: playlist.id },
    ]);

    await page.locator(".share__copy").click();
    await expect(page.locator(".share__copy")).toContainText("copiado");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      await url.inputValue()
    );

    await page.locator(".share__disable").click();
    await page.locator(".confirm__accept").click();
    await expect(page.locator(".share")).toHaveCount(0);
    await expect(page.locator(".library__playlist")).toBeVisible();
    expect(api.shares).toEqual([]);
  });

  test("compartilha uma cifra e marca a que já tem link", async ({
    page,
    api,
  }) => {
    api.signIn();
    const { first, second } = setup(api);
    api.addShare("cipher", first.id);

    await page.goto("/");
    await openLibrary(page);

    const shareOf = (title: string) =>
      page
        .locator(".library__cipher")
        .filter({ hasText: title })
        .locator(".library__share-cipher");

    await expect(shareOf("Primeira")).toHaveClass(/library__share--active/);
    await expect(shareOf("Segunda")).not.toHaveClass(/library__share--active/);

    await shareOf("Segunda").click();
    await expect(page.locator(".share__url")).toHaveValue(/\/s\//);
    expect(api.shares[1]).toMatchObject({
      type: "cipher",
      targetId: second.id,
    });

    // ESC FECHA SÓ O MODAL DE CIMA
    await page.keyboard.press("Escape");
    await expect(page.locator(".share")).toHaveCount(0);
    await expect(page.locator(".library")).toBeVisible();
  });
});

test.describe("quem recebe o link", () => {
  test("sem conta, abre a playlist e toca no palco", async ({ page, api }) => {
    const { playlist } = setup(api);

    await page.goto(`/s/${api.addShare("playlist", playlist.id)}`);

    await expect(page.locator(".shared__name")).toHaveText("Show");
    await expect(page.locator(".shared__info strong")).toHaveText([
      "Primeira",
      "Segunda",
    ]);
    await expect(page.locator(".app-bar")).toHaveCount(0);

    await page.locator(".shared__play").click();
    const stage = page.locator(".stage");

    await expect(stage.locator("h1")).toHaveText("Primeira");
    await page.keyboard.press("ArrowRight");
    await expect(stage.locator("h1")).toHaveText("Segunda");

    await stage.getByRole("button", { name: "acima" }).click();
    await expect(stage.locator(".stage__tone")).toHaveText("D#");

    await page.keyboard.press("Escape");
    await expect(stage).toHaveCount(0);

    // TOCAR A PARTIR DE UMA MÚSICA
    await page.locator(".shared__song").nth(1).click();
    await expect(stage.locator("h1")).toHaveText("Segunda");
    expect(api.writes).toEqual([]);
  });

  test("link desativado mostra o aviso", async ({ page, api }) => {
    api.expectedStatuses = [404];
    await page.goto("/s/nao-existe");

    await expect(page.locator(".shared__missing")).toBeVisible();
  });

  test("falhou ao carregar: tenta de novo", async ({ page, api }) => {
    api.expectedStatuses = [500];
    const { first } = setup(api);
    const token = api.addShare("cipher", first.id);

    await page.route(
      "**/api/shared/*",
      (route) => route.fulfill({ status: 500, body: "{}" }),
      { times: 1 }
    );
    await page.goto(`/s/${token}`);
    await page.locator(".shared__retry").click();

    await expect(page.locator(".shared__name")).toHaveText("Primeira");
  });

  test("logado, salva uma cópia sem duplicar cifra igual", async ({
    page,
    api,
  }) => {
    api.signIn();
    const { first, second, playlist } = setup(api);

    await page.goto(`/s/${api.addShare("playlist", playlist.id)}`);
    await page.locator(".shared__copy").click();

    await expect(page.locator(".shared__copy")).toContainText("Salvo");
    await expect(page.locator(".shared__copy")).toBeDisabled();
    // AS CIFRAS JÁ ESTAVAM NO ACERVO: SÓ A PLAYLIST É CRIADA
    expect(api.writes).toEqual([
      {
        method: "POST",
        path: "/playlists",
        body: {
          name: "Show",
          cipherIds: [first.id, second.id],
          versions: {},
        },
      },
    ]);
  });

  test("sem conta, salvar pede login; fechar desiste", async ({
    page,
    api,
  }) => {
    const { playlist } = setup(api);

    await page.goto(`/s/${api.addShare("playlist", playlist.id)}`);
    await page.locator(".shared__copy").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".shared__copy")).toBeEnabled();
    expect(api.writes).toEqual([]);
  });

  test("os atalhos do editor não valem no link", async ({ page, api }) => {
    api.signIn();
    const { first } = setup(api);

    await page.goto(`/s/${api.addShare("cipher", first.id)}`);
    await expect(page.locator(".shared__name")).toHaveText("Primeira");
    await page.keyboard.press("Control+s");
    await page.keyboard.press("Control+k");

    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(api.writes).toEqual([]);
  });
});
