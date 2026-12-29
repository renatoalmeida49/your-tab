import type { Page } from "@playwright/test";
import {
  test,
  expect,
  addFromMenu,
  answerConfirm,
  placeCaret,
  tabLines,
  tuningLabel,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.locator("#changeTuningBtn").click();
});

type Form = "guitar" | "electric" | "bass" | "ukulele";

function openInstrument(page: Page, name: string) {
  return page.locator(".tuning__menu li", { hasText: name }).click();
}

function presets(page: Page, form: Form) {
  return page.locator(`.${form} .the-button:not([type=submit])`);
}

function confirm(page: Page, form: Form) {
  return page.locator(`.${form} button[type=submit]`).click();
}

test("campo vazio impede confirmar a afinação", async ({ page }) => {
  await page.locator(".guitar input").first().fill("");
  await confirm(page, "guitar");

  await expect(page.locator(".modal")).toBeVisible();
  await expect(tuningLabel(page)).toHaveText("e - B - G - D - A - E");
});

test("editar um campo não altera o preset", async ({ page }) => {
  const dropD = presets(page, "guitar").filter({ hasText: "Drop D" });
  const firstString = page.locator(".guitar input").first();

  await dropD.click();
  await firstString.fill("X");
  await dropD.click();

  await expect(firstString).toHaveValue("e");

  await confirm(page, "guitar");

  await expect(page.locator(".modal")).toHaveCount(0);
  await expect(tuningLabel(page)).toHaveText("e - B - G - D - A - D");
});

test("baixo 1 tom abaixo é F C G D", async ({ page }) => {
  await openInstrument(page, "Baixo");
  await presets(page, "bass").filter({ hasText: "1 tom" }).click();
  await confirm(page, "bass");

  await expect(tuningLabel(page)).toHaveText("F - C - G - D");
});

test("afinação editada do ukulele é salva", async ({ page }) => {
  await openInstrument(page, "Ukulele");
  await page.locator(".ukulele input").first().fill("B");
  await confirm(page, "ukulele");

  await expect(tuningLabel(page)).toHaveText("B - E - C - G");
});

test("violão -> guitarra: mantém a afinação e fica salvo", async ({ page }) => {
  await presets(page, "guitar").filter({ hasText: "Drop D" }).click();
  await confirm(page, "guitar");

  await page.locator("#changeTuningBtn").click();
  await openInstrument(page, "Guitarra");
  await confirm(page, "electric");
  await expect(tuningLabel(page)).toHaveText("e - B - G - D - A - D");

  await page.reload();
  await page.locator("#changeTuningBtn").click();
  await expect(page.locator(".tuning__menu li.active")).toHaveText("Guitarra");
});

test("Cancelar fecha o modal", async ({ page }) => {
  await page.locator(".modal footer .the-button").click();

  await expect(page.locator(".modal")).toHaveCount(0);
});

test("nova tab usa a afinação atual e ela persiste", async ({ page }) => {
  await openInstrument(page, "Baixo");
  await confirm(page, "bass");
  await addFromMenu(page, "tab");

  await page.reload();

  await expect(tuningLabel(page)).toHaveText("G - D - A - E");
  await expect(page.locator(".tab")).toContainText("G|---");
  await expect(page.locator(".tab")).toContainText("E|---");
});

test.describe("tabs acompanham a afinação", () => {
  async function chooseBass(page: Page) {
    await openInstrument(page, "Baixo");
    await confirm(page, "bass");
  }

  test.beforeEach(async ({ page }) => {
    // FECHA O MODAL ABERTO NO beforeEach GERAL E CRIA UMA TAB DE VIOLÃO
    await page.locator(".modal footer .the-button").click();
    await addFromMenu(page, "tab");
  });

  test("violão -> baixo: tab vazia passa a ter G D A E", async ({ page }) => {
    await page.locator("#changeTuningBtn").click();
    await chooseBass(page);

    const rows = await tabLines(page);
    expect(rows.map((row) => row.slice(0, 2))).toEqual([
      "G|",
      "D|",
      "A|",
      "E|",
    ]);
  });

  test("notas só nas cordas graves: troca sem perguntar e mantém as notas", async ({
    page,
  }) => {
    await placeCaret(page, 5, 2);
    await page.keyboard.type("3");

    await page.locator("#changeTuningBtn").click();
    await chooseBass(page);

    await expect(page.locator(".modal")).toHaveCount(0);
    await expect(page.locator(".confirm")).toHaveCount(0);
    expect((await tabLines(page))[3].startsWith("E|3")).toBe(true);
  });

  test("notas em corda removida: cancelar mantém afinação e tab", async ({
    page,
  }) => {
    await placeCaret(page, 0, 2);
    await page.keyboard.type("0");

    await page.locator("#changeTuningBtn").click();
    await chooseBass(page);
    await answerConfirm(page, false);

    await expect(page.locator(".modal")).toBeVisible();
    await expect(tuningLabel(page)).toHaveText("e - B - G - D - A - E");
    expect((await tabLines(page))[0].startsWith("e|0")).toBe(true);
  });

  test("notas em corda removida: confirmar aplica a nova afinação", async ({
    page,
  }) => {
    await placeCaret(page, 0, 2);
    await page.keyboard.type("0");

    await page.locator("#changeTuningBtn").click();
    await chooseBass(page);
    await answerConfirm(page, true);

    await expect(tuningLabel(page)).toHaveText("G - D - A - E");
    expect(await tabLines(page)).toHaveLength(4);
  });

  test("baixo -> violão: cordas novas entram no topo", async ({ page }) => {
    await page.locator("#changeTuningBtn").click();
    await chooseBass(page);
    await placeCaret(page, 3, 2);
    await page.keyboard.type("5");

    // A TELA ABRE NO INSTRUMENTO ATUAL (BAIXO)
    await page.locator("#changeTuningBtn").click();
    await openInstrument(page, "Violão");
    await confirm(page, "guitar");

    const rows = await tabLines(page);
    expect(rows.map((row) => row.slice(0, 2))).toEqual([
      "e|",
      "B|",
      "G|",
      "D|",
      "A|",
      "E|",
    ]);
    expect(rows[5].startsWith("E|5")).toBe(true);
    expect(new Set(rows.map((row) => row.length)).size).toBe(1);
  });

  test("rótulos de tamanhos diferentes ficam alinhados", async ({ page }) => {
    await page.locator("#changeTuningBtn").click();
    await presets(page, "guitar").filter({ hasText: "Meio tom" }).click();
    await page.locator(".guitar input").nth(4).fill("A");
    await confirm(page, "guitar");

    const rows = await tabLines(page);
    expect(rows[3].slice(0, 3)).toBe("Db|");
    expect(rows[4].slice(0, 3)).toBe("A |");
  });

  test("mudança de afinação persiste nas tabs", async ({ page }) => {
    await page.locator("#changeTuningBtn").click();
    await chooseBass(page);
    await page.reload();

    expect(await tabLines(page)).toHaveLength(4);
  });
});

test.describe("baixo de 5 e 6 cordas", () => {
  function stringCount(page: Page, count: number) {
    return page.locator(".bass .tuning__count-options button", {
      hasText: String(count),
    });
  }

  test("escolher 5 cordas mostra 5 campos e aplica G D A E B", async ({
    page,
  }) => {
    await openInstrument(page, "Baixo");
    await stringCount(page, 5).click();

    await expect(page.locator(".bass input")).toHaveCount(5);
    await confirm(page, "bass");

    await expect(tuningLabel(page)).toHaveText("G - D - A - E - B");
  });

  test("tela abre no instrumento atual, com todas as cordas", async ({
    page,
  }) => {
    await openInstrument(page, "Baixo");
    await stringCount(page, 6).click();
    await confirm(page, "bass");

    await page.locator("#changeTuningBtn").click();

    await expect(page.locator(".bass input")).toHaveCount(6);
    await expect(stringCount(page, 6)).toHaveAttribute("aria-checked", "true");
  });

  test("5 -> 4 cordas: tira o B e as notas ficam nas suas cordas", async ({
    page,
  }) => {
    await openInstrument(page, "Baixo");
    await stringCount(page, 5).click();
    await confirm(page, "bass");
    await addFromMenu(page, "tab");
    await placeCaret(page, 0, 2);
    await page.keyboard.type("7");

    await page.locator("#changeTuningBtn").click();
    await stringCount(page, 4).click();
    await confirm(page, "bass");

    await expect(tuningLabel(page)).toHaveText("G - D - A - E");
    const rows = await tabLines(page);
    expect(rows).toHaveLength(4);
    expect(rows[0].startsWith("G|7")).toBe(true);
  });
});
