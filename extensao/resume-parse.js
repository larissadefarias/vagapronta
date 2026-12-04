// VagaPronta — lê o currículo em PDF (no próprio navegador, sem enviar para lugar nenhum)
// e sugere dados para o perfil. Usa o pdf.js (Mozilla, licença Apache 2.0) em lib/pdfjs.

const VP_UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

// Texto do PDF, linha por linha.
async function vpPdfText(dataUrl) {
  if (typeof pdfjsLib === "undefined") throw new Error("Leitor de PDF indisponível.");
  pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("lib/pdfjs/pdf.worker.min.js");
  const b64 = String(dataUrl).split(",")[1] || "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const pdf = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true }).promise;
  const lines = [];
  for (let p = 1; p <= Math.min(pdf.numPages, 4); p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    let cur = "", lastY = null;
    for (const it of tc.items) {
      const y = it.transform ? Math.round(it.transform[5]) : null;
      if (lastY != null && y != null && Math.abs(y - lastY) > 3 && cur.trim()) { lines.push(cur.trim()); cur = ""; }
      cur += (cur && !cur.endsWith(" ") && it.str && !it.str.startsWith(" ") ? " " : "") + it.str;
      if (it.hasEOL && cur.trim()) { lines.push(cur.trim()); cur = ""; }
      if (y != null) lastY = y;
    }
    if (cur.trim()) lines.push(cur.trim());
  }
  return lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}

function vpTitleCase(s) {
  const small = new Set(["da", "de", "do", "das", "dos", "e"]);
  return s.toLowerCase().split(" ").map((w, i) => (i && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}

// Tira dados do texto do currículo. Só devolve o que encontrou com segurança.
function vpParseResume(lines) {
  const text = lines.join("\n");
  const out = {};
  const head = lines.slice(0, 15);

  const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(text);
  if (email) out.email = email[0].toLowerCase();

  const phone = /(?:\+?55\s*)?\(?\b([1-9]\d)\)?[\s.-]*(9?\s?\d{4})[\s.-]?(\d{4})\b/.exec(text);
  if (phone) out.telefone = `(${phone[1]}) ${phone[2].replace(/\s/g, "")}-${phone[3]}`;

  const li = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_%-]+\/?/i.exec(text);
  if (li) out.linkedin = li[0].startsWith("http") ? li[0] : "https://" + li[0];
  const port = /(?:https?:\/\/)?(?:github\.com\/[A-Za-z0-9_-]+|[a-z0-9-]+\.(?:netlify\.app|vercel\.app|github\.io)[^\s]*)/i.exec(text);
  if (port) out.portfolio = port[0].startsWith("http") ? port[0] : "https://" + port[0];

  // Nome: primeira linha "de nome" no topo (2 a 6 palavras, só letras).
  for (const l of head) {
    const n = vpNorm(l);
    if (/(curriculo|curriculum|resume|vitae|cv\b|email|telefone|celular|endereco|objetivo|resumo)/.test(n)) continue;
    if (/[@\d:/|]/.test(l)) continue;
    const words = l.trim().split(/\s+/);
    if (words.length >= 2 && words.length <= 6 && /^[A-Za-zÀ-ÿ'´ ]+$/.test(l)) {
      out.nomeCompleto = l === l.toUpperCase() ? vpTitleCase(l) : l.trim();
      break;
    }
  }

  const cep = /\b(\d{5})-?(\d{3})\b/.exec(text.replace(/\d{5}-?\d{3}(?=\d)/g, ""));
  if (cep && /cep|\d{5}-\d{3}/i.test(text)) out.cep = `${cep[1]}-${cep[2]}`;

  // Cidade - UF, Cidade/UF ou Cidade, UF (nas primeiras linhas, onde ficam os contatos).
  const ufRe = new RegExp(`([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'´ ]{2,40}?)\\s*[-–/,]\\s*(${VP_UFS.join("|")})\\b`);
  for (const l of head) {
    const m = ufRe.exec(l);
    if (m) {
      const city = m[1].replace(/^.*(?:bairro|cidade|endere[cç]o|residente em|reside em)\s*:?\s*/i, "").split(/[,|•·]/).pop().trim();
      if (city && city.split(" ").length <= 5 && !/\d/.test(city)) { out.cidade = city === city.toUpperCase() ? vpTitleCase(city) : city; out.estado = m[2]; }
      break;
    }
  }

  // Endereço: "Rua das Flores, 100 - Centro, São Paulo/SP"
  const addr = /\b((?:rua|r\.|avenida|av\.|travessa|estrada|rodovia|alameda|pra[cç]a|largo)\s+[^,\n]{2,60},\s*(?:n[º°o.]*\s*)?\d+[A-Za-z]?)(?:\s*[-–]\s*([A-Za-zÀ-ÿ' ]{3,40}?))?(?=\s*[,/–-]|\s*$)/im.exec(text);
  if (addr) { out.endereco = addr[1].trim(); if (addr[2] && !VP_UFS.includes(addr[2].trim())) out.bairro = addr[2].trim(); }

  const nasc = /(nascimento|nascida?|nasc\.?)\s*(?:em)?\s*:?\s*(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/i.exec(text);
  if (nasc) out.dataNascimento = vpDateISO(`${nasc[2]}/${nasc[3]}/${nasc[4]}`);

  const n = vpNorm(text);
  const civ = [["uniao estavel", "União estável"], ["solteir", "Solteiro(a)"], ["casad", "Casado(a)"], ["divorciad", "Divorciado(a)"], ["separad", "Separado(a)"], ["viuv", "Viúvo(a)"]];
  const civLine = lines.find((l) => /estado civil|solteir|casad[oa]\b|divorciad|vi[uú]v/i.test(l) && l.length < 80);
  if (civLine) { const c = civ.find(([k]) => vpNorm(civLine).includes(k)); if (c) out.estadoCivil = c[1]; }
  if (/\bbrasileir[oa]\b/.test(n)) out.nacionalidade = "Brasileira";

  const reg = /\b(COREN|CRM|CRP|CRN|CREA|CAU|OAB|CREFITO|CRF|CRO)\s*[-/]?\s*([A-Z]{2})?\s*(?:n[ºo°.]*\s*)?:?\s*([\d.]{3,})/i.exec(text);
  if (reg) out.registro = `${reg[1].toUpperCase()}${reg[2] ? "-" + reg[2].toUpperCase() : ""} ${reg[3]}`;

  // Escolaridade: só quando está claro.
  if (/(pos graduacao|pos-graduacao|especializacao|mba|mestrado|doutorado)/.test(n)) out.escolaridade = "Pós-graduação";
  else if (/(graduacao|bacharelado|licenciatura|tecnologo|faculdade|universidade|ensino superior|analise e desenvolvimento de sistemas|sistemas de informacao|ciencia da computacao|engenharia|administracao de empresas|ciencias contabeis|direito|psicologia|pedagogia)/.test(n))
    out.escolaridade = /(cursando|em andamento|previsao de conclusao|conclusao prevista|\d+o periodo|\d+ periodo|\d+o semestre)/.test(n) ? "Superior cursando" : "Superior completo";
  else if (/(curso tecnico|tecnico em|tecnica em)/.test(n)) out.escolaridade = "Técnico completo";
  else if (/ensino medio completo/.test(n)) out.escolaridade = "Ensino médio completo";

  // Resumo / objetivo: o parágrafo depois do título.
  const hi = lines.findIndex((l) => /^(resumo( profissional)?|perfil( profissional)?|sobre mim|objetivo( profissional)?|apresenta[cç][aã]o)\s*:?$/i.test(l.trim()));
  if (hi >= 0) {
    const body = [];
    for (const l of lines.slice(hi + 1)) {
      if (l.length < 40 && (l === l.toUpperCase() || /^(experi|forma|educa|habilid|compet|cursos|idiomas|qualifica)/i.test(l))) break;
      body.push(l);
      if (body.join(" ").length > 700) break;
    }
    const t = body.join(" ").trim();
    if (t.length >= 40) out.apresentacao = t.slice(0, 800);
  }
  return out;
}

const VP_RESUME_LABELS = {
  nomeCompleto: "Nome", email: "E-mail", telefone: "Celular", endereco: "Endereço", bairro: "Bairro", cidade: "Cidade", estado: "Estado", cep: "CEP",
  dataNascimento: "Nascimento", estadoCivil: "Estado civil", nacionalidade: "Nacionalidade", linkedin: "LinkedIn",
  portfolio: "Portfólio", registro: "Registro profissional", escolaridade: "Escolaridade", apresentacao: "Resumo profissional"
};

// Só o que ainda está vazio no perfil/área (nunca troca o que a pessoa já preencheu).
function vpResumeSuggestions(found, state, area) {
  const p = state.profile || {}, f = (area && area.fields) || {};
  const areaKeys = new Set(PROFILE_FIELDS.filter((x) => x.scope === "area").map((x) => x.key));
  return Object.entries(found).filter(([k, v]) => v && !(areaKeys.has(k) ? f[k] : p[k]))
    .map(([k, v]) => ({ key: k, value: v, area: areaKeys.has(k), label: VP_RESUME_LABELS[k] || k }))
    .sort((a, b) => Object.keys(VP_RESUME_LABELS).indexOf(a.key) - Object.keys(VP_RESUME_LABELS).indexOf(b.key));
}

async function vpApplyResumeSuggestions(areaId, list) {
  const st = await vpMigrate();
  const profile = { ...(st.profile || {}) };
  for (const s of list) if (!s.area && !profile[s.key]) profile[s.key] = s.value;
  await vpSet({ profile });
  await vpUpdateArea(areaId, (a) => { a.fields = a.fields || {}; for (const s of list) if (s.area && !a.fields[s.key]) a.fields[s.key] = s.value; return a; });
}
