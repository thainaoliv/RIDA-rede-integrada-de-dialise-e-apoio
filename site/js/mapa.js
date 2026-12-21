// Mapa da rede: Leaflet (na pasta vendor) com ruas do OpenStreetMap.
// Se as ruas não carregarem, as cidades e os números continuam aparecendo.
import * as L from "../vendor/leaflet/leaflet.js";

// Endereço exigido pela política de uso do OpenStreetMap. Para trocar de mapa, mude só aqui.
const RUAS = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const SANTOS = [-23.96, -46.333];
// Lado em que o nome da cidade aparece, para não ficar um sobre o outro.
const LADO = { Santos: "top", "São Vicente": "left", "Praia Grande": "left", Cubatão: "left", Guarujá: "right", Bertioga: "top", Mongaguá: "right", Itanhaém: "right", Peruíbe: "right" };

// rede.json guarda a posição em km a partir de Santos
export const posicao = (c) => [SANTOS[0] + c.y / 110.6, SANTOS[1] + c.x / 101.7];

export function criarMapa(elemento, clinicas, aoTocar = () => {}) {
  // Em tela estreita os nomes ficariam uns sobre os outros: só os números aparecem,
  // e a lista de cidades abaixo do mapa traz os nomes.
  const estreito = elemento.clientWidth < 560;
  const tamanho = estreito ? 24 : 34;
  const mapa = L.map(elemento, { zoomSnap: 0.25, scrollWheelZoom: false });
  mapa.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  const folga = estreito ? [[20, 20], [20, 30]] : [[34, 62], [64, 40]];
  const ajustar = () => mapa.fitBounds(clinicas.map(posicao), { paddingTopLeft: folga[0], paddingBottomRight: folga[1] });
  ajustar();
  L.tileLayer(RUAS, {
    maxZoom: 19, className: "ruas", referrerPolicy: "strict-origin-when-cross-origin",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(mapa);
  const camada = L.layerGroup().addTo(mapa);

  // recebem: { idDaClinica: quantidade }, paradas: [idDaClinica]
  function mostrar({ paradas = [], recebem = {} } = {}) {
    camada.clearLayers();
    const porId = Object.fromEntries(clinicas.map((c) => [c.id, c]));
    for (const p of paradas) {
      for (const [id, n] of Object.entries(recebem)) {
        if (n) L.polyline([posicao(porId[p]), posicao(porId[id])], { color: "#0B57A4", weight: 2 + n / 4, opacity: 0.75, interactive: false }).addTo(camada);
      }
    }
    for (const c of clinicas) {
      const parou = paradas.includes(c.id);
      const n = recebem[c.id] || 0;
      const ponto = document.createElement("span");
      ponto.textContent = parou ? "×" : n || "";
      const estado = parou ? "com interrupção" : n ? `recebe ${n}` : "funcionando";
      const marca = L.marker(posicao(c), {
        icon: L.divIcon({ html: ponto, className: parou ? "clinica parada" : n ? "clinica recebe" : "clinica", iconSize: [tamanho, tamanho] }),
        title: `${c.cidade}, clínica ${c.nome}: ${estado}`, zIndexOffset: parou ? 500 : 0, keyboard: true,
      }).addTo(camada);
      marca.getElement().setAttribute("aria-label", `${c.cidade}, clínica ${c.nome}: ${estado}`);
      marca.on("click", () => aoTocar(c.id));
      marca.on("keypress", (e) => e.originalEvent.key === "Enter" && aoTocar(c.id));
      if (estreito) continue;
      const nome = document.createElement("span");
      nome.textContent = parou ? `${c.cidade} com interrupção` : c.cidade;
      const lado = LADO[c.cidade] || "right";
      marca.bindTooltip(nome, { permanent: true, direction: lado, offset: { top: [0, -16], left: [-16, 0], right: [16, 0] }[lado], className: parou ? "cidade parada" : "cidade" });
    }
  }
  mostrar();
  return { mapa, mostrar, ajustar };
}
