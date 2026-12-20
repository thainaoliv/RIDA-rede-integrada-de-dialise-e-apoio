// Tela Entrar (ESPECIFICACAO 4.7). Quem confere a senha é o servidor (api/entrar.php).
import { inicioDa, SEM_BANCO, DEMONSTRACAO } from "./conta.js";

const $ = (id) => document.getElementById(id);
const SENHA_DEMO = "demo2026";

function mostrarErro(texto) {
  $("erro").textContent = texto;
}

async function entrar(usuario, senha, demonstracao) {
  mostrarErro("");
  $("entrar").disabled = true;
  let resposta = null;
  let dados = null;
  try {
    resposta = await fetch("api/entrar.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usuario, senha }),
    });
    dados = await resposta.json();
  } catch {
    // Sem servidor PHP, sem internet ou resposta que não é JSON.
  }
  $("entrar").disabled = false;

  if (resposta?.ok && dados?.perfil) {
    guardarUsuario(usuario);
    sessionStorage.removeItem(SEM_BANCO);
    location.replace(inicioDa(dados.perfil));
    return;
  }
  if (resposta?.status === 401) return mostrarErro("Usuário ou senha incorretos.");
  if (resposta?.status === 429) return mostrarErro(dados?.erro ?? "Muitas tentativas. Espere 1 minuto e tente de novo.");

  // O banco não respondeu: as contas de demonstração entram no modo sem banco.
  if (demonstracao) {
    guardarUsuario(usuario);
    sessionStorage.setItem(SEM_BANCO, JSON.stringify({ ...DEMONSTRACAO[usuario], motivo: dados?.motivo ?? (resposta ? `o servidor respondeu com erro ${resposta.status} em api/entrar.php.` : "o servidor não respondeu.") }));
    location.replace(inicioDa(DEMONSTRACAO[usuario].perfil));
    return;
  }
  mostrarErro("Não foi possível falar com o servidor. Tente de novo ou use uma conta de demonstração.");
}

$("formulario").addEventListener("submit", (e) => {
  e.preventDefault();
  const usuario = $("usuario").value.trim().toLowerCase();
  const senha = $("senha").value;
  if (!usuario || !senha) return mostrarErro("Preencha usuário e senha.");
  entrar(usuario, senha, false);
});

// Mostrar ou esconder a senha digitada.
$("mostrar").addEventListener("click", () => {
  const ver = $("senha").type === "password";
  $("senha").type = ver ? "text" : "password";
  $("mostrar").textContent = ver ? "Esconder" : "Mostrar";
  $("mostrar").setAttribute("aria-pressed", String(ver));
});

// Esqueci minha senha: só explica a quem pedir. Não há e-mail no sistema.
$("esqueci").addEventListener("click", () => {
  const abrir = $("dica-senha").hidden;
  $("dica-senha").hidden = !abrir;
  $("esqueci").setAttribute("aria-expanded", String(abrir));
});

// Lembrar meu usuário: guarda só o nome de usuário neste navegador. A senha nunca.
const LEMBRAR = "sira-usuario";
const lembrado = localStorage.getItem(LEMBRAR);
if (lembrado) {
  $("usuario").value = lembrado;
  $("lembrar").checked = true;
}
function guardarUsuario(usuario) {
  if ($("lembrar").checked) localStorage.setItem(LEMBRAR, usuario);
  else localStorage.removeItem(LEMBRAR);
}

for (const b of document.querySelectorAll("[data-usuario]")) {
  b.addEventListener("click", () => {
    $("usuario").value = b.dataset.usuario;
    $("senha").value = SENHA_DEMO;
    entrar(b.dataset.usuario, SENHA_DEMO, true);
  });
}

// Quem já entrou vai direto para a sua tela.
fetch("api/eu.php")
  .then((r) => (r.ok ? r.json() : null))
  .then((conta) => { if (conta?.perfil) location.replace(inicioDa(conta.perfil)); })
  .catch(() => {});
