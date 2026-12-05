// VagaPronta — lê o currículo em PDF (no próprio navegador, sem enviar para lugar nenhum)
// e sugere dados para o perfil. Usa o pdf.js (Mozilla, licença Apache 2.0) em lib/pdfjs.

const VP_UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
const VP_ROLE_RE = /^(tecnic|enfermeir|analista|auxiliar|assistente|desenvolvedor|engenheir|estagiari|recepcion|vendedor|atendente|gerente|coordenador|supervisor|operador|motorista|professor|cuidador|secretari|consultor|programador|designer|administrador|caixa|repositor|estoquista|jovem aprendiz|aprendiz|medic|farmaceutic|fisioterapeut|nutricionist|psicolog|advogad|contador|porteir|faxineir|zelador|garcom|cozinheir|balconist|promotor)/;

// Texto do PDF, linha por linha (com o tamanho da letra de cada linha em .sizes).
async function vpPdfText(dataUrl) {
  if (typeof pdfjsLib === "undefined") throw new Error("Leitor de PDF indisponível.");
  pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("lib/pdfjs/pdf.worker.min.js");
  const b64 = String(dataUrl).split(",")[1] || "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const pdf = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true }).promise;
  const segs = [];
  for (let p = 1; p <= Math.min(pdf.numPages, 4); p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    segs.push(...vpLayoutLines(tc.items));
  }
  const keep = segs.map((sg) => ({ t: vpSplitWords(vpUnspace(sg.t).replace(/\s+/g, " ").trim()), h: sg.h })).filter((x) => x.t);
  const lines = keep.map((x) => x.t);
  lines.sizes = keep.map((x) => x.h);
  return lines;
}

// Monta as linhas respeitando colunas: currículos em duas colunas (Canva, Word) não podem
// ter o texto da esquerda grudado no da direita.
function vpLayoutLines(items) {
  const its = items.filter((it) => it.str && it.str.trim() && it.transform)
    .map((it) => ({ s: vpUnspace(it.str), x: it.transform[4], y: it.transform[5], w: it.width || it.str.length * 4, h: Math.abs(it.transform[3]) || 10 }));
  if (!its.length) return [];
  const pageW = Math.max(...its.map((i) => i.x + i.w), 1);
  const minX = Math.min(...its.map((i) => i.x));
  // Calha entre colunas: uma faixa vertical que nenhum texto atravessa, com bastante texto dos dois lados.
  let colX = null, bestScore = 0;
  const allow = Math.max(2, Math.round(its.length * 0.03)); // alguns textos longos podem invadir a calha
  for (let x = minX + (pageW - minX) * 0.2; x <= minX + (pageW - minX) * 0.75; x += 2) {
    const cross = its.filter((i) => i.x < x - 1 && i.x + i.w > x + 1).length;
    if (cross > allow) continue;
    const left = its.filter((i) => i.x + i.w <= x + 1).length, right = its.filter((i) => i.x >= x).length;
    const score = Math.min(left, right) - cross * 3;
    if (score > bestScore && Math.min(left, right) >= 8) { bestScore = score; colX = x; }
  }
  // a coluna da direita começa no primeiro texto que nasce depois da calha
  if (colX != null) colX = Math.min(...its.filter((i) => i.x >= colX).map((i) => i.x)) - 1;
  // agrupa por linha (mesmo y)
  its.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const it of its) {
    const r = rows.find((r) => Math.abs(r.y - it.y) <= Math.max(2, it.h * 0.35));
    if (r) r.items.push(it); else rows.push({ y: it.y, items: [it] });
  }
  // dentro da linha, separa trechos com espaço grande entre eles (ou que cruzam a calha)
  const segs = [];
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
    let cur = null;
    for (const it of r.items) {
      const gap = cur ? it.x - cur.x1 : 0;
      const crosses = cur && colX != null && cur.x < colX && it.x >= colX;
      if (cur && (gap > Math.max(18, it.h * 1.8) || crosses)) { segs.push(cur); cur = null; }
      if (!cur) cur = { x: it.x, x1: it.x + it.w, y: r.y, h: it.h, parts: [it], gaps: [] };
      else { cur.gaps.push(gap); cur.parts.push(it); cur.x1 = it.x + it.w; cur.h = Math.max(cur.h, it.h); }
    }
    if (cur) segs.push(cur);
  }
  for (const sg of segs) sg.t = vpJoinParts(sg.parts, sg.gaps);
  const col = (sg) => (colX != null && sg.x >= colX ? 1 : 0);
  const byPos = (a, b) => b.y - a.y || a.x - b.x;
  return [...segs.filter((sg) => !col(sg)).sort(byPos), ...segs.filter((sg) => col(sg)).sort(byPos)];
}

// Junta os pedaços de texto de um trecho. Em letras espaçadas ("J O V E M  A P R E N D I Z"),
// só põe espaço onde o vão é bem maior que o vão normal entre letras.
function vpJoinParts(parts, gaps) {
  const singles = parts.filter((p) => p.s.trim().length <= 1).length;
  if (parts.length >= 4 && singles / parts.length > 0.7) {
    const g = gaps.filter((x) => x >= 0).sort((a, b) => a - b);
    const med = g.length ? g[Math.floor(g.length / 2)] : 0;
    let t = parts[0].s;
    for (let i = 1; i < parts.length; i++) t += (gaps[i - 1] > med * 1.6 + 0.5 && !t.endsWith(" ") && parts[i].s.trim() ? " " : "") + parts[i].s;
    return t;
  }
  let t = parts[0].s;
  for (let i = 1; i < parts.length; i++) t += (gaps[i - 1] > parts[i].h * 0.15 && !t.endsWith(" ") && !parts[i].s.startsWith(" ") ? " " : "") + parts[i].s;
  return t;
}

// "P E R F I L" ou "J O V E M   A P R E N D I Z" (letras espaçadas num pedaço só) viram "PERFIL" / "JOVEM APRENDIZ".
function vpUnspace(l) {
  const parts = l.trim().split(/ {2,}/);
  const fixed = parts.map((p) => {
    const toks = p.split(" ");
    const singles = toks.filter((t) => t.length === 1).length;
    return toks.length >= 3 && singles / toks.length >= 0.8 ? toks.join("") : p;
  });
  return fixed.join(" ");
}

// "ASSISTENTEADMINISTRATIVA" (letras espaçadas que perderam o espaço entre as palavras) → "ASSISTENTE ADMINISTRATIVA".
const VP_WORDS = new Set(("assistente administrativa administrativo auxiliar tecnica tecnico tecnologa tecnologo em de da do das dos e enfermagem jovem aprendiz analista " +
  "desenvolvedor desenvolvedora recepcionista vendedor vendedora administracao gestao financeiro financeira contabil recursos humanos marketing atendimento " +
  "ao cliente operador operadora caixa estoque logistica engenheiro engenheira professor professora cuidador cuidadora secretaria secretario designer grafico " +
  "programador programadora suporte ti dados ciencia sistemas comercial supervisor supervisora gerente coordenador coordenadora motorista medica medico " +
  "psicologa psicologo nutricionista fisioterapeuta farmaceutica farmaceutico estagiario estagiaria pessoal departamento informatica seguranca trabalho " +
  "vendas compras produção producao qualidade projetos social servicos gerais limpeza cozinha cozinheira cozinheiro saude perfil profissional experiencia " +
  "formacao academica complementar competencias habilidades idiomas contato objetivo objetivos informacoes adicionais cursos qualificacoes").split(" "));
function vpSplitWords(s) {
  const n = vpNorm(s).replace(/\s/g, "");
  if (n.length < 12 || n.length !== s.replace(/\s/g, "").length) return s;
  const best = new Array(n.length + 1).fill(null); best[0] = [];
  for (let i = 0; i < n.length; i++) {
    if (!best[i]) continue;
    for (let j = i + 1; j <= n.length; j++) if (VP_WORDS.has(n.slice(i, j)) && (!best[j] || best[j].length > best[i].length + 1)) best[j] = [...best[i], j];
  }
  if (!best[n.length]) return s;
  const raw = s.replace(/\s/g, "");
  let out = "", prev = 0;
  for (const cut of best[n.length]) { out += (out ? " " : "") + raw.slice(prev, cut); prev = cut; }
  return out;
}

// Procura uma cidade brasileira pelo nome (usa a lista do IBGE em cidades.js, se carregada).
function vpLookupCity(name, ufHint) {
  if (typeof VP_CITIES === "undefined") return null;
  const n = vpNorm(name);
  if (!n || n.length < 3) return null;
  const hits = [];
  for (const [uf, list] of Object.entries(VP_CITIES)) for (const c of list) if (vpNorm(c[0]) === n) hits.push({ city: c[0], uf });
  if (!hits.length) return null;
  if (ufHint) { const h = hits.find((x) => x.uf === ufHint); if (h) return h; }
  if (hits.length === 1) return hits[0];
  const big = { "rio de janeiro": "RJ", "sao paulo": "SP", "belo horizonte": "MG", "salvador": "BA", "fortaleza": "CE", "recife": "PE", "curitiba": "PR", "porto alegre": "RS", "brasilia": "DF", "manaus": "AM", "belem": "PA", "goiania": "GO" };
  return big[n] ? hits.find((x) => x.uf === big[n]) || null : null;
}

function vpTitleCase(s) {
  const small = new Set(["da", "de", "do", "das", "dos", "e", "em", "a", "o", "para", "com", "na", "no"]);
  return s.toLowerCase().split(" ").map((w, i) => (i && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}
const vpNiceCase = (s) => (s === s.toUpperCase() ? vpTitleCase(s) : s);

// "03/2015", "25/03/2015", "2015", "Atual" → { y, m }
function vpParseMonth(s, end) {
  const n = vpNorm(s);
  if (/atual|momento|presente|hoje|atualmente/.test(n)) { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1 }; }
  const m = /(?:(\d{1,2})\/)?(?:(\d{1,2})\/)?((?:19|20)\d{2})/.exec(s);
  if (!m) return null;
  const month = m[2] ? +m[2] : m[1] ? +m[1] : (end ? 12 : 1);
  return { y: +m[3], m: Math.min(Math.max(month, 1), 12) };
}

const VP_HEADINGS = /^(perfil|perfilprofissional|resumo|resumoprofissional|sobremim|objetivo|objetivos|objetivoprofissional|objetivosprofissionais|apresentacao|experiencia|experiencias|experienciaprofissional|experienciasprofissionais|historicoprofissional|formacao|formacaoacademica|formacaocomplementar|educacao|escolaridade|competencias|habilidades|conhecimentos|cursos|cursoscomplementares|qualificacoes|qualificacoesprofissionais|idiomas|linguagens|linguas|certificados|certificacoes|contato|contatos|informacoespessoais|dadospessoais|informacoesadicionais|referencias|disponibilidade|cnh|atividadesextracurriculares|voluntariado)$/;

// Tira dados do texto do currículo. Só devolve o que encontrou com segurança.
function vpParseResume(lines) {
  const sizes = lines.sizes || [];
  const text = lines.join("\n");
  const out = {};
  const n = vpNorm(text);
  const squash = (l) => vpNorm(l).replace(/\s/g, "");
  const isHeading = (l) => l.length < 45 && VP_HEADINGS.test(squash(l));
  const sectionIdx = (re) => lines.findIndex((l) => isHeading(l) && re.test(squash(l)));
  const section = (re) => {
    const i = sectionIdx(re);
    if (i < 0) return [];
    const r = [];
    for (const l of lines.slice(i + 1)) { if (isHeading(l)) break; r.push(l); }
    return r;
  };
  const isContact = (l) => /@|\d{4}[\s-]*\d{4}|www\.|https?:|linkedin|^(rua|av\.|avenida|travessa|estrada)\b/i.test(l);
  const nameLike = (l) => /^[A-Za-zÀ-ÿ'´ ]+$/.test(l) && l.trim().split(/\s+/).length <= 4 && !isHeading(l) &&
    !VP_ROLE_RE.test(vpNorm(l)) && !/(curriculo|curriculum|resume|vitae)/.test(vpNorm(l));

  // ---------- Nome e cargo que procura (embaixo do nome) ----------
  let nameEnd = -1;
  if (sizes.length === lines.length && sizes.length) {
    // Nome = o texto com a maior letra do currículo (pode estar em duas linhas).
    const max = Math.max(...sizes);
    const idx = lines.map((l, i) => i).filter((i) => sizes[i] >= max * 0.85 && nameLike(lines[i]));
    if (idx.length) {
      const first = idx[0];
      const parts = [lines[first]];
      nameEnd = first;
      for (let k = first + 1; k < lines.length && k <= first + 2; k++) if (idx.includes(k)) { parts.push(lines[k]); nameEnd = k; } else break;
      const name = parts.join(" ").replace(/\s+/g, " ").trim();
      if (name.split(" ").length >= 2) out.nomeCompleto = vpNiceCase(name);
      else nameEnd = -1;
    }
  }
  if (!out.nomeCompleto) {
    for (let i = 0; i < Math.min(lines.length, 30); i++) {
      const l = lines[i];
      if (!nameLike(l) || isContact(l)) continue;
      let name = l.trim(), end = i;
      const nx = lines[i + 1];
      if (nx && nameLike(nx) && nx.split(" ").length <= 2 && (l.split(" ").length <= 3)) { name += " " + nx.trim(); end = i + 1; }
      if (name.split(" ").length < 2) continue;
      out.nomeCompleto = vpNiceCase(name); nameEnd = end;
      break;
    }
  }
  if (nameEnd >= 0) {
    const hl = lines.slice(nameEnd + 1, nameEnd + 3).find((l) => l.length <= 45 && /^[A-Za-zÀ-ÿ'´ /&-]+$/.test(l) && !isHeading(l) && !isContact(l));
    if (hl) out._headline = vpNiceCase(hl.trim());
  }

  // ---------- Contato ----------
  const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(text);
  if (email) out.email = email[0].toLowerCase();
  const phone = /(?:\+?55\s*)?\(?\b([1-9]\d)\)?\s*(9?\s?\d{4})\s*[.-]?\s*(\d{4})\b/.exec(text);
  if (phone) out.telefone = `(${phone[1]}) ${phone[2].replace(/\s/g, "")}-${phone[3]}`;
  const li = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_%-]+\/?/i.exec(text);
  if (li) out.linkedin = li[0].startsWith("http") ? li[0] : "https://" + li[0];
  const port = /(?:https?:\/\/)?(?:github\.com\/[A-Za-z0-9_-]+|[a-z0-9-]+\.(?:netlify\.app|vercel\.app|github\.io)[^\s]*|www\.[a-z0-9-]+\.[a-z.]{2,}[^\s]*)/i.exec(text);
  if (port && !/linkedin/i.test(port[0])) out.portfolio = port[0].startsWith("http") ? port[0] : "https://" + port[0];

  const cep = /\bCEP[:\s]*(\d{5})-?(\d{3})\b/i.exec(text) || /\b(\d{5})-(\d{3})\b/.exec(text);
  if (cep) out.cep = `${cep[1]}-${cep[2]}`;

  // Endereço: "Rua das Flores, 100 - Centro, São Paulo/SP". O endereço pode quebrar em duas linhas.
  const joined = lines.map((l, i) => (/^(rua|r\.|avenida|av\.|travessa|estrada|rodovia|alameda|pra[cç]a|largo)\s/i.test(l) && lines[i + 1] && !isHeading(lines[i + 1]) && !isContact(lines[i + 1]) ? l + " " + lines[i + 1] : l));
  const STREET = /\b(rua|r\.|avenida|av\.|travessa|estrada|rodovia|alameda|pra[cç]a|largo)\s/i;
  let addrLine = joined.find((l) => STREET.test(l) && /,\s*(?:n[º°o.]*\s*)?\d+/.test(l));
  if (addrLine) addrLine = addrLine.slice(STREET.exec(addrLine).index);
  if (addrLine) {
    const m = /^(.+?,\s*(?:n[º°o.]*\s*)?\d+[A-Za-z]?)(.*)$/.exec(addrLine);
    if (m) {
      out.endereco = m[1].trim();
      const rest = m[2].split(/\s*[-–,/|]\s*/).map((x) => x.trim()).filter(Boolean);
      // depois da rua: bairro, cidade, UF (só aceita cidade que existe)
      if (!/\b(estado|pa[ií]s)\b/i.test(m[2])) for (let k = 0; k < rest.length; k++) {
        const uf = VP_UFS.includes(rest[k + 1]) ? rest[k + 1] : null;
        const c = vpLookupCity(rest[k], uf);
        if (c) { out.cidade = c.city; out.estado = c.uf; if (k > 0 && !/\d/.test(rest[k - 1])) out.bairro = rest[k - 1]; break; }
      }
    }
  }
  // Cidade/UF em outra linha: "Cidade - UF", "Bairro, Cidade" ou "Bairro, Cidade - UF".
  if (!out.cidade) {
    const ci = lines.findIndex((l) => /@/.test(l) || /\d{4}[\s-]*\d{4}/.test(l));
    const near = ci >= 0 ? lines.slice(Math.max(0, ci - 4), ci + 6) : [];
    const nameN = out.nomeCompleto ? vpNorm(out.nomeCompleto) : "";
    const cand = [...new Set([...near, ...lines.slice(0, 25)])].filter((l) => !(nameN && nameN.includes(vpNorm(l))) && !isHeading(l));
    for (const l of cand) {
      if (/@|\d{4,}/.test(l) || /\b(estado|pa[ií]s)\b/i.test(l)) continue; // "Cidade, Estado, País" de modelo
      const parts = l.replace(/^(endere[cç]o|cidade|reside em|residente em|mora em)\s*:?\s*/i, "").split(/\s*[,–|•·/]\s*|\s+-\s+/).map((x) => x.trim()).filter(Boolean);
      if (parts.length < 2 && !/^(cidade|reside|residente|mora)/i.test(l)) continue; // cidade sozinha: arriscado (ex.: sobrenome "Santos")
      for (let k = parts.length - 1; k >= 0; k--) {
        const uf = VP_UFS.includes(parts[k + 1]) ? parts[k + 1] : null;
        const c = vpLookupCity(parts[k], uf);
        if (c) {
          out.cidade = c.city; out.estado = c.uf;
          const prev = parts[k - 1];
          if (prev && !/\d/.test(prev) && prev.length < 40 && !vpLookupCity(prev) && !out.bairro && !VP_UFS.includes(prev)) out.bairro = prev;
          break;
        }
      }
      if (out.cidade) break;
    }
  }

  // ---------- Dados pessoais ----------
  const nasc = /(nascimento|nascida?|nasc\.?)\s*(?:em)?\s*:?\s*(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/i.exec(text);
  if (nasc) out.dataNascimento = vpDateISO(`${nasc[2]}/${nasc[3]}/${nasc[4]}`);
  const civ = [["uniao estavel", "União estável"], ["solteir", "Solteiro(a)"], ["casad", "Casado(a)"], ["divorciad", "Divorciado(a)"], ["separad", "Separado(a)"], ["viuv", "Viúvo(a)"]];
  const civLine = lines.find((l) => /estado civil|solteir|casad[oa]\b|divorciad|vi[uú]v/i.test(l) && l.length < 80);
  if (civLine) { const c = civ.find(([k]) => vpNorm(civLine).includes(k)); if (c) out.estadoCivil = c[1]; }
  if (lines.some((l) => /(nacionalidade:?\s*brasileir|^brasileir[oa]\s*(\(a\))?\s*(,\s*(solteir|casad|divorciad|vi[uú]v|uni[aã]o|\d+\s*anos)|$)|,\s*brasileir[oa]\s*(,|$))/i.test(l.trim()))) out.nacionalidade = "Brasileira";
  const reg = /\b(COREN|CRM|CRP|CRN|CREA|CAU|OAB|CREFITO|CRF|CRO)\s*[-/]?\s*([A-Z]{2})?\s*(?:n[ºo°.]*\s*)?:?\s*([\d.]{3,})/i.exec(text);
  if (reg) out.registro = `${reg[1].toUpperCase()}${reg[2] ? "-" + reg[2].toUpperCase() : ""} ${reg[3]}`;

  // ---------- Escolaridade (pelo nível do curso, não pelo nome da escola) ----------
  const ln = lines.map(vpNorm);
  const eduStart = sectionIdx(/^(formacao|formacaoacademica|educacao|escolaridade)$/);
  let eduIdx = [];
  if (eduStart >= 0) { for (let k = eduStart + 1; k < lines.length && !isHeading(lines[k]); k++) eduIdx.push(k); }
  if (!eduIdx.length) eduIdx = ln.map((x, i) => i);
  const findEdu = (re) => eduIdx.find((i) => re.test(ln[i]));
  const nearStudying = (i) => ln.slice(i, i + 3).some((x) => /(cursando|em andamento|previsao de conclusao|conclusao prevista|\d+o? periodo|\d+o? semestre|incompleto)/.test(x));
  const SUP = /(graduacao|bacharel|licenciatura|tecnolog|superior|analise e desenvolvimento de sistemas|sistemas de informacao|ciencia da computacao|engenharia|administracao de empresas|ciencias contabeis|\bdireito\b|psicologia|pedagogia|faculdade de|universidade federal)/;
  const posI = findEdu(/(pos graduacao|especializacao em|\bmba\b|mestrado|doutorado)/);
  const supI = findEdu(SUP);
  const tecI = findEdu(/(curso tecnico|tecnico em|tecnica em|tecnico integrado)/);
  const medI = findEdu(/ensino medio/);
  if (posI != null && !nearStudying(posI)) out.escolaridade = "Pós-graduação";
  else if (supI != null && !(medI != null && medI === supI)) out.escolaridade = nearStudying(supI) ? "Superior cursando" : "Superior completo";
  else if (medI != null && nearStudying(medI) && (tecI == null || tecI === medI)) out._matriculado = "Sim"; // ainda no ensino médio
  else if (tecI != null) out.escolaridade = nearStudying(tecI) ? "Ensino médio completo" : "Técnico completo";
  else if (medI != null) out.escolaridade = "Ensino médio completo";
  if (out.escolaridade === "Superior cursando") out._matriculado = "Sim";

  // ---------- Experiência: cargo e empresa da vaga mais recente + anos de experiência ----------
  const exp = section(/^(experiencia|experiencias|experienciaprofissional|experienciasprofissionais|historicoprofissional)$/);
  const D = "(?:\\d{1,2}\\/){0,2}(?:19|20)\\d{2}";
  const RANGE = new RegExp(`(${D})\\s*(?:-|–|—|a|até|ate)\\s*(${D}|atual|o momento|momento|presente|hoje|atualmente)`, "i");
  const LABEL = /^(area de atuacao|cargo|funcao|empresa|local|atividade|duracao|periodo)\s*:/;
  const isDesc = (x) => /^(atuei|atuacao em|responsavel|realizei|auxili|preparo|organiz|suporte|emissao|apoio|controle|atendimento|agendamento)/.test(vpNorm(x));
  const short = (x) => x && x.length <= 60 && !/^[•·▪*]/.test(x) && !RANGE.test(x) && !/[;.]$/.test(x) && !isHeading(x) && !isDesc(x);
  const jobs = [];
  for (let i = 0; i < exp.length; i++) {
    const l = exp[i];
    const m = RANGE.exec(l);
    if (!m) continue;
    const st = vpParseMonth(m[1]), en = vpParseMonth(m[2], true);
    // linhas desta experiência (até a próxima data)
    let j = i + 1; while (j < exp.length && !RANGE.test(exp[j])) j++;
    const block = exp.slice(i + 1, Math.min(j, i + 6));
    const estagio = /estagi/.test(vpNorm(l + " " + block.join(" ")));
    const rest = (l.slice(0, m.index) + " " + l.slice(m.index + m[0].length)).replace(/[()•·]/g, " ").replace(/^\s*[-–:]\s*|\s*[-–:]\s*$/g, "").replace(/\s+/g, " ").trim();
    let role = null, company = null;
    const around = [];
    if (rest) around.push(rest);
    for (const x of [...block.slice(0, 3), exp[i - 1]]) {
      let t = (x || "").replace(/^[•·▪]\s*/, "").trim();
      const lab = LABEL.exec(t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
      if (lab) {
        const v = t.slice(t.indexOf(":") + 1).trim();
        if (/^(area de atuacao|cargo|funcao)$/.test(lab[1]) && v && !role) role = v.split(/\s*\/\s*/)[0].trim();
        if (lab[1] === "empresa" && v && !company) company = v;
        continue;
      }
      if (x === exp[i - 1] && (jobs.length && exp.indexOf(x) <= jobs[jobs.length - 1].line)) continue;
      if (short(t) && !around.includes(t)) around.push(t);
    }
    const parts = around.flatMap((x) => x.split(/\s+[|]\s+|\s+[-–]\s+/)).map((x) => x.trim())
      .filter((x) => x && !/\d{2,}/.test(x) && !/^(rua|av\.|avenida|travessa)\b/i.test(x) && !vpLookupCity(x));
    if (!role) role = parts.find((x) => VP_ROLE_RE.test(vpNorm(x))) || null;
    if (!company) company = parts.find((x) => x !== role && !VP_ROLE_RE.test(vpNorm(x)) && !/cidade/i.test(x)) || null;
    jobs.push({ line: i, st, en, estagio, role, company });
  }
  const real = jobs.filter((j) => !j.estagio && j.st && j.en);
  const latest = [...(real.length ? real : jobs)].sort((a, b) => ((b.en ? b.en.y * 12 + b.en.m : 0) - (a.en ? a.en.y * 12 + a.en.m : 0)) || ((b.st ? b.st.y * 12 + b.st.m : 0) - (a.st ? a.st.y * 12 + a.st.m : 0)))[0];
  if (latest) { if (latest.role) out.cargoAtual = vpNiceCase(latest.role); if (latest.company) out.empresaAtual = latest.company; }
  // anos de experiência: soma dos períodos (sem contar sobreposição nem estágio)
  if (real.length) {
    const months = new Set();
    for (const j of real) for (let t = j.st.y * 12 + j.st.m; t <= j.en.y * 12 + j.en.m && t - (j.st.y * 12 + j.st.m) < 600; t++) months.add(t);
    const anos = Math.floor(months.size / 12);
    out._anosExp = String(Math.max(anos, months.size >= 6 ? 1 : 0));
  }

  // ---------- CNH, idiomas, disponibilidade ----------
  if (/\bcnh\b|carteira de (habilitacao|motorista)|habilitacao categoria/.test(n)) out._cnh = "Sim";
  const LV = { basico: "Básico", intermediario: "Intermediário", avancado: "Avançado", fluente: "Fluente", nativo: "Fluente" };
  const lvl = (lang) => {
    const i = ln.findIndex((x) => new RegExp(`(^|[^a-z])${lang}([^a-z]|$)`).test(x) && !/curso/.test(x));
    if (i < 0) return null;
    const m = /(basico|intermediario|avancado|fluente|nativo)/.exec(ln[i] + " " + (ln[i + 1] || "").slice(0, 20));
    return m ? LV[m[1]] : null;
  };
  const en = lvl("ingles"); if (en) out._ingles = en;
  const es = lvl("espanhol"); if (es) out._espanhol = es;
  const o = /(pacote office|excel)[^a-z\n]{0,4}(?:\(|-|–|:)?\s*(basico|intermediario|avancado)/.exec(n);
  if (o) out._office = LV[o[2]];
  if (/(disponibilidade (para )?inicio imediato|inicio imediato)/.test(n)) out._inicio = "Sim";

  // ---------- Resumo / objetivo ----------
  const prose = (arr) => arr.filter((l) => !/^[•·▪]/.test(l) && !isContact(l)).join(" ").replace(/\s+/g, " ").trim();
  let sum = prose(section(/^(perfil|perfilprofissional|resumo|resumoprofissional|sobremim|apresentacao|objetivo|objetivos|objetivoprofissional|objetivosprofissionais)$/));
  if (nameEnd >= 0) {
    // Parágrafo logo abaixo do nome, sem título (comum em modelos do Canva)
    const after = [];
    for (const l of lines.slice(nameEnd + 1, nameEnd + 12)) { if (isHeading(l)) break; if (l.length >= 35 || after.length) after.push(l); }
    const p2 = prose(after);
    if (p2.length >= 80 && (sum.length < 80 || p2.length > sum.length * 1.3)) sum = p2;
  }
  if (sum.length >= 40) out.apresentacao = sum.slice(0, 800);
  return out;
}

const VP_RESUME_LABELS = {
  nomeCompleto: "Nome", email: "E-mail", telefone: "Celular", endereco: "Endereço", bairro: "Bairro", cidade: "Cidade", estado: "Estado", cep: "CEP",
  dataNascimento: "Nascimento", estadoCivil: "Estado civil", nacionalidade: "Nacionalidade", linkedin: "LinkedIn",
  portfolio: "Portfólio", registro: "Registro profissional", cargoAtual: "Último cargo", empresaAtual: "Última empresa",
  escolaridade: "Escolaridade", _anosExp: "Anos de experiência", apresentacao: "Resumo profissional",
  _matriculado: "Está estudando", _cnh: "Possui CNH", _ingles: "Inglês", _espanhol: "Espanhol", _office: "Pacote Office",
  _inicio: "Início imediato", _headline: "Vaga que procura"
};

// Dados que vão para lugares especiais (perguntas frequentes, anos de experiência).
const VP_RESUME_SPECIAL = {
  _anosExp: { get: (st, a) => a && a.anosExp, set: (st, a, v) => { a.anosExp = v; } },
  _matriculado: { get: (st, a) => a && a.common && a.common.matriculado, set: (st, a, v) => { a.common = a.common || {}; a.common.matriculado = v; } },
  _cnh: { get: (st) => st.common && st.common.cnh, set: (st, a, v) => { st.common.cnh = v; } },
  _ingles: { get: (st) => st.common && st.common.ingles, set: (st, a, v) => { st.common.ingles = v; } },
  _espanhol: { get: (st) => st.common && st.common.espanhol, set: (st, a, v) => { st.common.espanhol = v; } },
  _office: { get: (st) => st.common && st.common.office, set: (st, a, v) => { st.common.office = v; } },
  _inicio: { get: (st) => st.common && st.common.inicioImediato, set: (st, a, v) => { st.common.inicioImediato = v; } },
  _headline: { get: (st, a) => a && a.name && a.name !== "Minha área", set: (st, a, v) => { a.name = v.slice(0, 40); } },
};

// Só o que ainda está vazio no perfil/área (nunca troca o que a pessoa já preencheu).
function vpResumeSuggestions(found, state, area) {
  const p = state.profile || {}, f = (area && area.fields) || {};
  const areaKeys = new Set(PROFILE_FIELDS.filter((x) => x.scope === "area").map((x) => x.key));
  const filled = (k) => VP_RESUME_SPECIAL[k] ? VP_RESUME_SPECIAL[k].get(state, area) : (areaKeys.has(k) ? f[k] : p[k]);
  return Object.entries(found).filter(([k, v]) => v && !filled(k))
    .map(([k, v]) => ({ key: k, value: v, area: areaKeys.has(k), label: VP_RESUME_LABELS[k] || k }))
    .sort((a, b) => Object.keys(VP_RESUME_LABELS).indexOf(a.key) - Object.keys(VP_RESUME_LABELS).indexOf(b.key));
}

async function vpApplyResumeSuggestions(areaId, list) {
  const st = await vpMigrate();
  const profile = { ...(st.profile || {}) };
  const common = { ...(st.common || {}) };
  const stCopy = { ...st, common };
  for (const s of list) if (!s.area && !VP_RESUME_SPECIAL[s.key] && !profile[s.key]) profile[s.key] = s.value;
  for (const s of list) { const sp = VP_RESUME_SPECIAL[s.key]; if (sp && !sp.area && ["_cnh", "_ingles", "_espanhol", "_office", "_inicio"].includes(s.key) && !sp.get(stCopy)) sp.set(stCopy, null, s.value); }
  await vpSet({ profile, common });
  await vpUpdateArea(areaId, (a) => {
    a.fields = a.fields || {};
    // Área ainda sem nome: usa o último cargo (ex.: "Técnica em enfermagem").
    const cargo = list.find((x) => x.key === "cargoAtual");
    if (cargo && !list.some((x) => x.key === "_headline") && (!a.name || a.name === "Minha área")) a.name = cargo.value.slice(0, 40);
    for (const s of list) {
      const sp = VP_RESUME_SPECIAL[s.key];
      if (sp && ["_anosExp", "_matriculado", "_headline"].includes(s.key)) { if (!sp.get(st, a)) sp.set(st, a, s.value); }
      else if (s.area && !a.fields[s.key]) a.fields[s.key] = s.value;
    }
    return a;
  });
}
