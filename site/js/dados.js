// De onde vêm os dados: do banco (api/) ou, no modo sem banco, de dados/rede.json.
import { SEM_BANCO } from "./conta.js";
// Ficam em cenario.js, que os testes conseguem carregar; repassadas aqui para as telas.
export { MOTIVOS, nomeDoMotivo, limparTexto, sessoesDoPlano, mesmoPlano, transporteDoPlano } from "./cenario.js";

export const semBanco = () => Boolean(sessionStorage.getItem(SEM_BANCO));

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

// Histórico da simulação: { planos, informadas } ou { erro }.
export async function historico() {
  if (semBanco()) return { erro: "Modo sem banco: o histórico de interrupções precisa do banco." };
  return enviar("api/historico.php");
}

// Paradas informadas pelas clínicas nesta simulação. Devolve [] se não der para ler.
export async function paradasInformadas() {
  return (await historico()).informadas ?? [];
}

// Pedidos de ajuda da simulação. Devolve { pedidos } ou { erro }.
export async function pedidosDeAjuda() {
  if (semBanco()) return { erro: "Modo sem banco: os pedidos de ajuda precisam do banco." };
  return enviar("api/pedidos.php");
}

// Marca um pedido como atendido. Devolve { id, situacao } ou { erro }.
export const marcarAtendido = (id) => enviar("api/pedidos.php", { atender: id });

async function enviar(url, corpo) {
  try {
    const resposta = await fetch(url, corpo === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    const dados = await resposta.json();
    if (!resposta.ok) return { erro: dados.erro === "banco" ? dados.motivo ?? "O banco não respondeu. Tente de novo." : dados.erro };
    return dados;
  } catch {
    return { erro: "Não foi possível falar com o servidor. Tente de novo." };
  }
}
