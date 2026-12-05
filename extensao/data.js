// VagaPronta — áreas de vaga, perguntas frequentes e certificados.

// ---------- Perguntas frequentes nos formulários de candidatura ----------
// Levantadas a partir das perguntas de triagem mais usadas na Gupy, LinkedIn, Indeed
// e formulários brasileiros. "area: true" = a resposta muda conforme a área (ex.: enfermagem x TI).
// "re" = expressões que reconhecem a pergunta no site (texto já sem acentos e em minúsculas).
const YN = ["Sim", "Não"];
const VP_COMMON = [
  // Disponibilidade
  { id: "inicioImediato", group: "Disponibilidade", q: "Tem disponibilidade para início imediato?", type: "choice", options: YN,
    re: ["inicio imediato", "comecar imediatamente", "start immediately", "disponibilidade imediata"] },
  { id: "noturno", group: "Disponibilidade", q: "Pode trabalhar no turno da noite?", type: "choice", options: YN,
    re: ["noturn", "turno da noite", "periodo da noite", "night shift"] },
  { id: "fds", group: "Disponibilidade", q: "Pode trabalhar aos fins de semana e feriados?", type: "choice", options: YN,
    re: ["fim de semana", "fins de semana", "finais de semana", "sabado", "domingo", "feriado", "weekend"] },
  { id: "escala", group: "Disponibilidade", q: "Aceita escala de plantão (ex.: 12x36)?", type: "choice", options: YN,
    re: ["12x36", "12 x 36", "plantao", "plantoes", "escala de trabalho", "trabalhar em escala"] },
  { id: "viagens", group: "Disponibilidade", q: "Tem disponibilidade para viagens?", type: "choice", options: YN,
    re: ["viage", "willing to travel", "travel"] },
  { id: "mudanca", noLearn: true, group: "Disponibilidade", q: "Aceita mudar de cidade?", type: "choice", options: YN,
    re: ["mudar de cidade", "mudanca de cidade", "mudanca de estado", "relocat", "realocacao"] },
  { id: "presencial", noLearn: true, group: "Disponibilidade", q: "Aceita trabalho 100% presencial?", type: "choice", options: YN,
    re: ["presencial", "on site", "onsite", "in person"] },
  { id: "hibrido", noLearn: true, group: "Disponibilidade", q: "Aceita trabalho híbrido?", type: "choice", options: YN,
    re: ["hibrid", "hybrid"] },
  // Localização e transporte
  { id: "regiao", noLearn: true, hidden: true, computed: true, group: "Localização e transporte", q: "Mora perto ou tem fácil acesso ao local de trabalho?", type: "choice", options: YN,
    re: ["facil acesso", "acesso ao local", "acesso a regiao", "proximidade", "commute"] },
  { id: "raio", group: "Localização e transporte", q: "Até quantos km de casa você aceita trabalhar?", type: "choice",
    options: ["Só na minha cidade", "10 km", "20 km", "30 km", "50 km", "Qualquer distância"], re: [], setting: true },
  { id: "whatsMsg", group: "Localização e transporte", q: "Aceita receber mensagens da empresa pelo WhatsApp?", type: "choice", options: YN,
    re: ["(mensage|notifica|contato|avisos).{0,30}whats ?app", "receber .{0,40}whats ?app"] },
  { id: "cnh", group: "Localização e transporte", q: "Possui CNH (carteira de motorista)?", type: "choice", options: YN,
    re: ["\\bcnh\\b", "carteira de habilitacao", "carteira de motorista", "driver s licen", "drivers licen"] },
  { id: "veiculo", group: "Localização e transporte", q: "Possui veículo próprio?", type: "choice", options: YN,
    re: ["veiculo proprio", "carro proprio", "moto propria", "own vehicle", "own car"] },
  // Formação e registro (por área)
  { id: "registroAtivo", group: "Formação e registro", area: true, q: "Possui registro ativo no conselho da profissão (COREN, OAB, CREA…)?", type: "choice", options: ["Sim", "Não", "Não se aplica"],
    re: ["(coren|oab|crea|crm|cau|crp|crn|crefito|conselho).{0,25}(ativo|regular|valido)", "(possui|tem) (o )?(registro|coren|oab|crea|crm|cau)", "registro ativo"] },
  { id: "ensinoMedio", group: "Formação e registro", q: "Tem ensino médio completo?", type: "choice", options: YN,
    re: ["ensino medio completo", "concluiu o ensino medio", "high school"] },
  { id: "semestre", group: "Formação e registro", area: true, q: "Qual semestre ou período está cursando?", type: "text", placeholder: "Ex.: 3º semestre",
    re: ["semestre", "periodo (atual|do curso|esta cursando)", "ano do curso"] },
  { id: "formatura", group: "Formação e registro", area: true, q: "Previsão de formatura (mês/ano)?", type: "text", placeholder: "Ex.: 12/2027",
    re: ["previsao de (formatura|conclusao|termino)", "data de (formatura|conclusao)", "graduation date"] },
  { id: "matriculado", group: "Formação e registro", area: true, q: "Está matriculado(a) em algum curso (técnico, faculdade)?", type: "choice", options: YN,
    re: ["matriculad", "cursando", "enrolled", "estudante regular"] },
  // Experiência (por área)
  { id: "expFuncao", group: "Experiência", area: true, q: "Tem experiência na função?", type: "choice", options: YN,
    re: ["experiencia (na|nesta|em|como) (funcao|area|cargo)", "experiencia comprovada", "experiencia previa", "experiencia anterior", "ja atuou (na|como|em)"] },
  { id: "carteira", group: "Experiência", area: true, q: "Tem experiência com carteira assinada na área?", type: "choice", options: YN,
    re: ["carteira assinada", "registro em carteira", "experiencia (em|com) clt"] },
  // Idiomas e ferramentas
  { id: "ingles", group: "Idiomas e ferramentas", q: "Nível de inglês", type: "choice", options: ["Nenhum", "Básico", "Intermediário", "Avançado", "Fluente"],
    re: ["ingles", "english"] },
  { id: "espanhol", group: "Idiomas e ferramentas", q: "Nível de espanhol", type: "choice", options: ["Nenhum", "Básico", "Intermediário", "Avançado", "Fluente"],
    re: ["espanhol", "spanish"] },
  { id: "office", group: "Idiomas e ferramentas", q: "Nível no Pacote Office (Excel, Word)", type: "choice", options: ["Nenhum", "Básico", "Intermediário", "Avançado"],
    re: ["excel", "pacote office", "microsoft office"] },
  // Contratação
  { id: "pj", group: "Contratação", q: "Aceita contratação como PJ?", type: "choice", options: YN,
    re: ["\\bpj\\b", "pessoa juridica"] },
  { id: "temporario", group: "Contratação", q: "Aceita vaga temporária?", type: "choice", options: YN,
    re: ["temporari", "contrato por prazo determinado"] },
  { id: "jaTrabalhou", noLearn: true, group: "Contratação", q: "Já trabalhou nas empresas em que se candidata? (normalmente “Não”)", type: "choice", options: YN,
    re: ["ja trabalhou (nesta|na|para|conosco)", "ex funcionari", "worked (here|for us)", "previously (employed|worked)"] },
  { id: "parente", noLearn: true, group: "Contratação", q: "Tem parentes trabalhando nas empresas? (normalmente “Não”)", type: "choice", options: YN,
    re: ["parente", "familiar trabalha", "relative"] },
  { id: "indicacao", noLearn: true, group: "Contratação", q: "Foi indicado(a) por alguém? (normalmente “Não”)", type: "choice", options: YN,
    re: ["indicad", "indicacao", "referral", "referred"] },
  { id: "comoSoube", group: "Contratação", q: "Como ficou sabendo das vagas?", type: "text", placeholder: "Ex.: LinkedIn",
    re: ["como (ficou sabendo|soube|conheceu)", "how did you (hear|find)"] },
  // Saúde e documentos
  { id: "vacinas", group: "Saúde e documentos", q: "Está com a vacinação em dia?", type: "choice", options: YN,
    re: ["vacina", "vacinacao"] },
  { id: "pcd", group: "Saúde e documentos", q: "Você é pessoa com deficiência (PcD)? (opcional)", type: "choice", options: ["Não", "Sim", "Prefiro não informar"],
    re: ["\\bpcd\\b", "pessoa com deficiencia", "(possui|tem|e) (alguma )?deficiencia", "portador de deficiencia", "disability"] },
  // Vagas internacionais
  { id: "autorizacao", group: "Vagas internacionais", q: "Tem autorização para trabalhar no país da vaga?", type: "choice", options: YN,
    re: ["authorized to work", "work authorization", "autorizacao (para|de) trabalh", "work permit"] },
  { id: "visto", group: "Vagas internacionais", q: "Precisa de patrocínio de visto?", type: "choice", options: YN,
    re: ["sponsorship", "visa sponsor", "patrocinio de visto"] }
];

// Pergunta de anos de experiência (tratada à parte, porque pode citar uma habilidade).
const VP_YEARS_RE = /(quantos anos|anos de experiencia|tempo de experiencia|years of (work )?experience|how many years)/;

function vpMatchCommon(label) {
  const n = vpNorm(label);
  if (!n) return null;
  for (const c of VP_COMMON) {
    if (c.re.some((r) => new RegExp(r).test(n))) return c;
  }
  return null;
}

// ---------- Áreas de vaga ----------
function vpNewArea(name) {
  return { id: "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: name || "Minha área",
    fields: {}, anosExp: "", skills: "", resume: null, common: {}, answers: [] };
}

function vpAreasAllowed(state) {
  return VP_PLANS[vpPeriod(state.plan).tier].areas;
}

// Área em uso (respeitando o limite do plano).
function vpActiveArea(state) {
  const allowed = (state.areas || []).slice(0, vpAreasAllowed(state));
  return allowed.find((a) => a.id === state.activeArea) || allowed[0] || null;
}

// Converte dados da versão antiga (um perfil só) para o formato com áreas.
async function vpMigrate() {
  const s = await vpGet();
  if (Array.isArray(s.areas) && s.areas.length) {
    // Conserta áreas quebradas (sem id ou sem nome) para a lista de áreas não ficar vazia.
    let fixed = false;
    const areas = s.areas.filter((a) => a && typeof a === "object").map((a, i) => {
      const b = { ...a };
      if (!b.id) { b.id = vpNewArea("x").id + i; fixed = true; }
      if (!String(b.name || "").trim()) { b.name = i === 0 ? "Minha área" : `Área ${i + 1}`; fixed = true; }
      if (!b.fields) { b.fields = {}; fixed = true; }
      if (!Array.isArray(b.answers)) { b.answers = []; fixed = true; }
      if (!b.common) { b.common = {}; fixed = true; }
      return b;
    });
    if (areas.length !== s.areas.length) fixed = true;
    if (areas.length) {
      const extra = {};
      // Certificados antigos (de antes de existir separação por área) ficam na 1ª área.
      if ((s.certificates || []).some((c) => !Array.isArray(c.areas))) {
        extra.certificates = s.certificates.map((c) => (Array.isArray(c.areas) ? c : { ...c, areas: [areas[0].id] }));
      }
      // Modelo de e-mail antigo (um só para tudo) passa para a área a que ele mais se parece.
      if (s.emailTemplate && !areas.some((a) => a.emailTemplate)) {
        const text = vpNorm(s.emailTemplate.subject + " " + s.emailTemplate.body);
        let best = areas.find((a) => a.id === s.activeArea) || areas[0], bestScore = 0;
        for (const a of areas) {
          const sc = [...vpTokens(a.name)].filter((w) => vpHasPhrase(text, w)).length;
          if (sc > bestScore) { bestScore = sc; best = a; }
        }
        best.emailTemplate = s.emailTemplate;
        extra.emailTemplate = null;
        fixed = true;
      }
      if (Object.keys(extra).length) fixed = true;
      const activeArea = areas.some((a) => a.id === s.activeArea) ? s.activeArea : areas[0].id;
      if (fixed || activeArea !== s.activeArea) { await vpSet({ areas, activeArea, ...extra }); return { ...s, areas, activeArea, ...extra }; }
      return s;
    }
  }
  const area = vpNewArea("Minha área");
  const personal = {};
  for (const f of PROFILE_FIELDS) {
    const v = s.profile && s.profile[f.key];
    if (!v) continue;
    if (f.scope === "area") area.fields[f.key] = v; else personal[f.key] = v;
  }
  area.resume = s.resume || null;
  area.answers = s.answers || [];
  const hadData = Object.keys(s.profile || {}).length || s.resume || (s.answers || []).length;
  const patch = { areas: [area], activeArea: area.id, profile: personal, onboarded: s.onboarded || !!hadData };
  await vpSet(patch);
  return { ...s, ...patch };
}

// Lista de "habilidade: anos" digitada pela pessoa (ex.: "Python: 1; SQL: 2").
function vpParseSkills(text) {
  return (text || "").split(/[;\n,]+/).map((x) => x.split(":")).filter((p) => p.length === 2 && p[0].trim())
    .map(([k, v]) => ({ name: vpNorm(k), years: parseFloat(String(v).replace(",", ".")) })).filter((s) => !isNaN(s.years));
}

// Responde "quantos anos de experiência…": habilidade citada ou experiência geral na área.
function vpYearsAnswer(label, area) {
  const n = vpNorm(label);
  if (!area || !VP_YEARS_RE.test(n)) return null;
  const skill = vpParseSkills(area.skills).find((s) => s.name && vpHasPhrase(n, s.name));
  if (skill) return String(skill.years);
  if (area.anosExp === "" || area.anosExp == null) return null;
  const generic = /(na funcao|na area|no cargo|nesta funcao|nesta area|profissional|total|na profissao|similar)/.test(n);
  const areaWords = vpNorm(area.name).split(" ").filter((w) => w.length > 3);
  const mentionsArea = areaWords.some((w) => n.includes(w));
  const bare = /^(quantos anos de experiencia( voce tem| possui)?|anos de experiencia|tempo de experiencia|years of experience)$/.test(n);
  return generic || mentionsArea || bare ? String(area.anosExp) : null;
}

// Sim/Não também em inglês, para formulários gringos.
function vpAnswerVariants(a) {
  const n = vpNorm(a);
  if (n === "sim") return ["sim", "yes"];
  if (n === "nao") return ["nao", "no"];
  if (n === "prefiro nao informar") return ["prefiro nao informar", "prefiro nao responder", "prefer not to say", "i don t wish to answer", "decline"];
  if (n === "nenhum") return ["nenhum", "none", "nao possuo", "nao tenho"];
  if (n === "basico") return ["basico", "basic", "beginner", "iniciante"];
  if (n === "intermediario") return ["intermediario", "intermediate"];
  if (n === "avancado") return ["avancado", "advanced"];
  if (n === "fluente") return ["fluente", "fluent", "nativo", "native"];
  if (n === "feminino") return ["feminino", "female", "mulher", "f"];
  if (n === "masculino") return ["masculino", "male", "homem", "m"];
  // Escolaridade: cada site chama de um jeito.
  if (n === "ensino medio completo") return ["ensino medio completo", "medio completo", "ensino medio", "2o grau completo", "segundo grau completo", "high school"];
  if (n === "tecnico completo") return ["tecnico completo", "ensino tecnico", "ensino tecnico completo", "curso tecnico", "tecnico", "nivel tecnico", "medio tecnico", "ensino medio tecnico"];
  if (n === "superior cursando") return ["superior cursando", "superior incompleto", "ensino superior incompleto", "superior em andamento", "graduacao em andamento", "graduacao cursando", "cursando superior", "ensino superior cursando"];
  if (n === "superior completo") return ["superior completo", "ensino superior completo", "graduacao completa", "graduado", "bacharelado", "bachelor s degree"];
  if (n === "pos graduacao") return ["pos graduacao", "pos graduacao completa", "especializacao", "mba", "pos graduado"];
  // "Solteiro(a)" combina com "Solteiro", "Solteira" e "Solteiro(a)"; "Brasileira" com "Brasileiro(a)".
  const base = n.replace(/ a$/, "");
  const out = [n];
  if (base !== n) out.push(base);
  if (/^[a-z]+[oa]$/.test(base) && base.length > 3) out.push(base.slice(0, -1) + (base.endsWith("o") ? "a" : "o"));
  if (n === "uniao estavel") out.push("amasiado", "convivente");
  return [...new Set(out)];
}

// Escolhe, entre opções como "Menos de 1 ano", "1 a 3 anos", "Mais de 5", a que contém o número.
function vpPickRangeOption(texts, years) {
  const y = parseFloat(years);
  if (isNaN(y)) return -1;
  for (let i = 0; i < texts.length; i++) {
    const t = vpNorm(texts[i]);
    const nums = (t.match(/\d+/g) || []).map(Number);
    if (!nums.length) continue;
    if (/(menos de|abaixo de|ate|less than|under)/.test(t) && nums.length === 1) { if (y < nums[0] || (/ate/.test(t) && y <= nums[0])) return i; continue; }
    if (/(mais de|acima de|more than|over|\+)/.test(t) || /\d+\s*\+/.test(texts[i])) { if (y >= nums[0]) return i; continue; }
    if (nums.length >= 2) { if (y >= nums[0] && y <= nums[1]) return i; continue; }
    if (nums.length === 1 && y === nums[0]) return i;
  }
  return -1;
}

// ---------- Certificados ----------
const VP_CERT_RE = /(certificad|diploma|comprovante|declaracao|historico escolar|carteira (do conselho|profissional)|coren|carteirinha)/;

// Certificados de uma área (cada certificado diz em quais áreas pode ser usado).
function vpAreaCerts(state, area) {
  const all = (state && state.certificates) || [];
  if (!area) return all;
  return all.filter((c) => !Array.isArray(c.areas) || c.areas.includes(area.id));
}

function vpPickCertificate(label, certs) {
  if (!certs || !certs.length) return null;
  const n = vpNorm(label);
  let best = null, score = 0;
  for (const c of certs) {
    const words = vpNorm(c.name).split(" ").filter((w) => w.length > 2 && !VP_STOP.has(w));
    const hits = words.filter((w) => n.includes(w)).length;
    if (hits > score) { score = hits; best = c; }
  }
  if (best) return best;
  return certs.length === 1 ? certs[0] : null;
}

// Perguntas mostradas primeiro nas boas-vindas (as mais comuns). O resto fica em "ver mais".
const VP_TOP_QUESTIONS = ["inicioImediato", "expFuncao", "fds", "cnh", "ingles", "registroAtivo"];

// Converte uma resposta digitada num site (ex.: "Yes") para a opção da pergunta frequente ("Sim").
function vpNormalizeCommonAnswer(c, value) {
  if (c.type === "text") return String(value).trim();
  const n = vpNorm(value);
  return c.options.find((o) => vpAnswerVariants(o).includes(n) || vpNorm(o) === n) || null;
}

// Quanto do perfil está preenchido (para o indicador de progresso).
function vpCompleteness(state) {
  const area = vpActiveArea(state) || {};
  const p = state.profile || {};
  const checks = [
    !!p.nomeCompleto, !!p.email, !!p.telefone, !!(p.cidade || p.estado), !!p.dataNascimento,
    !!area.resume, !!(area.name && area.name !== "Minha área"), area.anosExp !== "" && area.anosExp != null,
    !!(area.fields && area.fields.pretensao), !!(area.fields && area.fields.escolaridade)
  ];
  const answered = VP_COMMON.filter((c) => !c.hidden).filter((c) => (c.area ? area.common && area.common[c.id] : state.common && state.common[c.id])).length;
  const qScore = Math.min(answered / 12, 1); // 12 perguntas respondidas já contam como completo
  const score = (checks.filter(Boolean).length + qScore * 4) / (checks.length + 4);
  return Math.round(score * 100);
}

// O que falta no perfil, na ordem de importância, com a aba onde se resolve.
function vpMissingItems(state) {
  const area = vpActiveArea(state) || {};
  const p = state.profile || {};
  const f = area.fields || {};
  const out = [];
  if (!p.nomeCompleto) out.push({ label: "nome completo", tab: "perfil" });
  if (!area.resume) out.push({ label: "currículo", tab: "areas" });
  if (!p.email) out.push({ label: "e-mail", tab: "perfil" });
  if (!p.telefone) out.push({ label: "telefone", tab: "perfil" });
  if (!(p.cidade || p.estado)) out.push({ label: "cidade", tab: "perfil" });
  if (!p.dataNascimento) out.push({ label: "data de nascimento", tab: "perfil" });
  if (!(area.name && area.name !== "Minha área")) out.push({ label: "nome da área (ex.: Enfermagem)", tab: "areas" });
  if (area.anosExp === "" || area.anosExp == null) out.push({ label: "anos de experiência", tab: "areas" });
  if (!f.pretensao) out.push({ label: "pretensão salarial", tab: "areas" });
  if (!f.escolaridade) out.push({ label: "escolaridade", tab: "areas" });
  const answered = VP_COMMON.filter((c) => !c.hidden).filter((c) => (c.area ? area.common && area.common[c.id] : state.common && state.common[c.id])).length;
  if (answered < 12) out.push({ label: `perguntas frequentes (${answered} de 12)`, tab: "perguntas" });
  return out;
}

// ---------- Backup ----------
// O contador de uso e o plano NÃO entram no backup: importar ou apagar não devolve candidaturas.
const VP_BACKUP_KEYS = ["profile", "areas", "activeArea", "certificates", "common", "history", "emailTemplate", "onboarded"];

async function vpExportData() {
  const st = await vpMigrate();
  const data = {};
  for (const k of VP_BACKUP_KEYS) data[k] = st[k];
  await vpSet({ lastBackup: Date.now() });
  return { app: "VagaPronta", format: 1, exportedAt: new Date().toISOString(), data };
}

// Confere o arquivo e devolve um resumo do que tem dentro (para a pessoa confirmar).
function vpReadBackup(json) {
  let obj;
  try { obj = JSON.parse(json); } catch (e) { throw new Error("Este arquivo não é um backup da VagaPronta."); }
  if (!obj || obj.app !== "VagaPronta" || !obj.data || !Array.isArray(obj.data.areas)) throw new Error("Este arquivo não é um backup da VagaPronta.");
  if (obj.format > 1) throw new Error("Este backup é de uma versão mais nova da VagaPronta. Atualize a extensão primeiro.");
  const d = obj.data;
  return {
    obj,
    summary: {
      nome: (d.profile && d.profile.nomeCompleto) || "",
      areas: d.areas.map((a) => a.name),
      curriculos: d.areas.filter((a) => a.resume).length,
      certificados: (d.certificates || []).length,
      respostas: d.areas.reduce((n, a) => n + (a.answers || []).length, 0) + Object.keys(d.common || {}).length,
      candidaturas: (d.history || []).length,
      data: obj.exportedAt
    }
  };
}

async function vpImportData(obj) {
  const patch = {};
  for (const k of VP_BACKUP_KEYS) if (k in obj.data) patch[k] = obj.data[k];
  patch.onboarded = true;
  await chrome.storage.local.remove(["answers", "resume"]); // formato antigo
  await vpSet(patch);
}

// Apaga os dados pessoais (direito de exclusão da LGPD). Mantém só o contador de uso e o plano.
async function vpWipeData() {
  await chrome.storage.local.remove([...VP_BACKUP_KEYS, "answers", "resume", "pendingEmail", "lastBackup"]);
}

function vpDownloadJson(obj, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: "application/json" }));
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function vpBackupFilename() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `vagapronta-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
}
