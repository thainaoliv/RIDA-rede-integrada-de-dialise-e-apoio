// De onde vêm os dados: do banco (api/) ou, no modo sem banco, de dados/rede.json.
import { SEM_BANCO } from "./conta.js";
// Ficam em cenario.js, que os testes conseguem carregar; repassadas aqui para as telas.
export { limparTexto, sessoesDoPlano, mesmoPlano } from "./cenario.js";

export const semBanco = () => Boolean(sessionStorage.getItem(SEM_BANCO));

// Iguais a MOTIVOS_PARADA em api/dados.php.
export const MOTIVOS = {
  agua: "Falta de água",
  energia: "Falta de energia",
  maquina: "Máquina com defeito",
  chuva_estrada: "Chuva ou estrada",
  obra: "Obra",
  outro: "Outro",
};

// "Falta de água" ou, para Outro, o texto escrito pela equipe.
export const nomeDoMotivo = (motivo, texto) => (motivo === "outro" && texto ? `Outro: ${texto}` : MOTIVOS[motivo] ?? "");

export async function carregarRede() {
  const resposta = await fetch(semBanco() ? "dados/rede.json" : "api/rede.php");
  if (!resposta.ok) {
    let motivo = "";
    try { motivo = (await resposta.json()).motivo ?? ""; } catch { /* sem motivo */ }
    throw new Error(motivo);
  }
  return resposta.json();
}

// Último plano aprovado nesta simulação, ou null.
export async function planoAprovado() {
  if (semBanco()) return null;
  try {
    const resposta = await fetch("api/plano.php");
    return resposta.ok ? (await resposta.json()).plano : null;
  } catch {
    return null;
  }
}

// Manda o plano para o servidor. Devolve { plano } ou { erro }.
export async function aprovarPlano(pedido) {
  try {
    const resposta = await fetch("api/plano.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pedido),
    });
    const dados = await resposta.json();
    if (!resposta.ok) return { erro: dados.erro === "banco" ? dados.motivo ?? "O banco não respondeu. Tente de novo." : dados.erro };
    return dados;
  } catch {
    return { erro: "Não foi possível falar com o servidor. Tente de novo." };
  }
}
