// VagaPronta — distância entre a sua cidade e a cidade da vaga, calculada no próprio computador.
// Usa a lista de municípios de cidades.js. Nada é enviado para a internet.

const VP_RAIO_OPTIONS = ["Só na minha cidade", "10 km", "20 km", "30 km", "50 km", "Qualquer distância"];

function vpUfCode(s) {
  if (!s) return null;
  const t = String(s).trim();
  if (/^[A-Za-z]{2}$/.test(t)) {
    const up = t.toUpperCase();
    return Object.values(VP_UF_NAMES).includes(up) ? up : null;
  }
  const n = vpNorm(t);
  for (const [name, uf] of Object.entries(VP_UF_NAMES)) if (vpNorm(name) === n) return uf;
  return null;
}

function vpFindCity(name, uf) {
  const list = VP_CITIES[uf];
  if (!list) return null;
  const n = vpNorm(name);
  const c = list.find((x) => vpNorm(x[0]) === n);
  return c ? { city: c[0], uf, lat: c[1], lon: c[2] } : null;
}

function vpDistanceKm(a, b) {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Procura o local da vaga no texto do topo da página: "Niterói - RJ", "São Paulo, SP", "Rio de Janeiro/RJ"...
function vpDetectJobLocation(text) {
  const head = (text || "").slice(0, 5000);
  if (/\b(100% remot[oa]|totalmente remot[oa]|trabalho remoto|vaga remota|modelo remoto|remote)\b/i.test(head.slice(0, 1500))) {
    return { remote: true };
  }
  const re = /([A-Za-zÀ-ÿ'’. -]{2,60}?)\s*(?:-|–|,|\/|\()\s*([A-Z]{2})\b/g;
  let m;
  while ((m = re.exec(head))) {
    const uf = m[2];
    if (!VP_CITIES[uf]) continue;
    const words = m[1].trim().split(/\s+/);
    // tenta "as últimas N palavras" antes da UF, da maior para a menor
    for (let n = Math.min(6, words.length); n >= 1; n--) {
      const found = vpFindCity(words.slice(-n).join(" "), uf);
      if (found) return found;
    }
  }
  return null;
}

function vpRaioKm(option) {
  if (!option || option === "Só na minha cidade") return 0;
  if (option === "Qualquer distância") return Infinity;
  return parseFloat(option) || 0;
}

// Responde "Mora perto ou tem fácil acesso ao local?": "Sim" só quando dá para afirmar com segurança.
function vpRegionAnswer(profile, raioOption, location) {
  if (!location) return null;
  if (location.remote) return { answer: "Sim", reason: "vaga remota" };
  const uf = vpUfCode(profile && profile.estado);
  const home = uf && vpFindCity(profile.cidade, uf);
  if (!home) return null;
  const km = vpDistanceKm(home, location);
  const same = home.city === location.city && home.uf === location.uf;
  const limit = vpRaioKm(raioOption);
  if (same || km <= limit) return { answer: "Sim", reason: same ? "mesma cidade" : `${Math.round(km)} km`, km };
  return null; // longe: deixa para a pessoa decidir
}
