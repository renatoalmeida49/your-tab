let lastId = 0;

// ÚNICO NESTE NAVEGADOR: PARA PARTES E VERSÕES DE UMA MÚSICA
export function createId(): string {
  lastId++;

  return `${Date.now().toString(36)}${lastId}`;
}
