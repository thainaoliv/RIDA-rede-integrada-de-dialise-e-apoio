// Protege as telas do sistema. Cada página diz no <body data-perfil="..."> quem pode abri-la.
// Esconder a tela não basta: os dados de verdade só saem do servidor depois de conferir a sessão.

export const SEM_BANCO = "sira-sem-banco";

// Contas de demonstração para o modo sem banco (iguais às de banco/3-contas.sql).
export const DEMONSTRACAO = {
  coordenacao: { usuario: "coordenacao", perfil: "coordenacao", clinica: null, nome: "Coordenação regional" },
  cedro: { usuario: "cedro", perfil: "unidade", clinica: "cedro", nome: "Clínica Cedro, São Vicente" },
};

export const inicioDa = (perfil) => (perfil === "coordenacao" ? "rede.html" : "unidade.html");

async function quemEntrou() {
  const guardada = sessionStorage.getItem(SEM_BANCO);
  if (guardada) return { ...JSON.parse(guardada), semBanco: true };
  try {
    const resposta = await fetch("api/eu.php");
    return resposta.ok ? await resposta.json() : null;
  } catch {
    return null;
  }
}

async function sair() {
  if (!sessionStorage.getItem(SEM_BANCO)) {
    try { await fetch("api/sair.php", { method: "POST" }); } catch { /* sai mesmo assim */ }
  }
  sessionStorage.removeItem(SEM_BANCO);
  sessionStorage.removeItem("sira-cenario");
  location.replace("entrar.html");
}

function mostrarConta(conta) {
  const caixa = document.querySelector(".conta");
  if (caixa) {
    const nome = document.createElement("strong");
    nome.textContent = conta.nome;
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "sair";
    botao.textContent = "Sair";
    botao.addEventListener("click", sair);
    caixa.replaceChildren(document.createTextNode("Conta"), nome, botao);
  }
  for (const e of document.querySelectorAll("[data-conta]")) e.textContent = conta[e.dataset.conta] ?? "";

  if (conta.semBanco) {
    const aviso = document.createElement("p");
    aviso.className = "atencao sem-banco";
    aviso.textContent = `Modo sem banco: nada será salvo. Motivo: ${conta.motivo ?? "o servidor não respondeu."}`;
    document.querySelector("main")?.prepend(aviso);
  }
}

const perfil = document.body.dataset.perfil;
if (perfil) {
  const conta = await quemEntrou();
  if (!conta) location.replace("entrar.html");
  else if (conta.perfil !== perfil) location.replace(inicioDa(conta.perfil));
  else mostrarConta(conta);
}
