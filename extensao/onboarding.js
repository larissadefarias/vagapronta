// Assistente de boas-vindas: abre sozinho quando a extensão é instalada.
// Nada é obrigatório. "Preencher depois" leva direto ao final, e o resto
// vai sendo guardado enquanto a pessoa se candidata nos sites.
const TOTAL = 6;
const LAST = TOTAL - 1;
let step = 0;
let areaId = null;

const $ = (s) => document.querySelector(s);

function renderSteps() {
  $("#steps").innerHTML = Array.from({ length: TOTAL }, (_, i) => `<span class="${i <= step ? "done" : ""}"></span>`).join("");
}

async function show(n) {
  step = n;
  document.querySelectorAll(".step").forEach((s) => s.classList.toggle("on", +s.dataset.step === n));
  $("#back").style.visibility = n === 0 || n === LAST ? "hidden" : "visible";
  $("#later").style.display = n === 0 || n === LAST ? "none" : "inline-block";
  $("#next").textContent = n === 0 ? "Concordo e quero começar" : n === LAST ? "Concluir" : "Próximo";
  renderSteps();
  window.scrollTo(0, 0);

  const st = await vpMigrate();
  areaId = (vpActiveArea(st) || st.areas[0]).id;
  if (n === 1) await vpEditorArea($("#obArea"), areaId, { light: true, autoApplyResume: true });
  if (n === 2) await vpEditorPersonal($("#obPersonal"), { light: true });
  if (n === 3) await vpEditorQuick($("#obQuick"), areaId);
  if (n === 4) await vpEditorCerts($("#obCerts"));
  if (n === LAST) await renderDone();
}

async function renderDone() {
  await vpSet({ onboarded: true });
  const st = await vpMigrate();
  const pct = vpCompleteness(st);
  const area = vpActiveArea(st);
  $("#obPct").innerHTML = `<b>Seu perfil está ${pct}% completo</b><div class="bar"><i style="width:${pct}%"></i></div>`;
  const missing = [];
  if (!st.profile.nomeCompleto) missing.push("seu nome");
  if (!area || !area.resume) missing.push("o currículo");
  $("#obMissing").textContent = missing.length
    ? `Dica: adicione ${missing.join(" e ")} quando puder (no ícone da VagaPronta). O resto vai se completando sozinho enquanto você se candidata.`
    : "O resto vai se completando sozinho enquanto você se candidata. 🙂";
  const u = await vpUsage();
  $("#ringPrev").innerHTML = vpRingSvg(u.used, u.limit, 30);
}

// Garante que o campo que está sendo digitado foi salvo antes de trocar de passo.
async function flushInput() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  await new Promise((r) => setTimeout(r, 150));
}

$("#next").addEventListener("click", async () => {
  await flushInput();
  if (step === 0) await vpSet({ consent: true, consentAt: Date.now(), autoLearn: true });
  if (step === LAST) { window.close(); return; }
  show(step + 1);
});

$("#later").addEventListener("click", async () => {
  await flushInput();
  show(LAST);
});

$("#back").addEventListener("click", () => show(Math.max(0, step - 1)));

// Restaurar um backup logo na primeira tela (ex.: computador novo).
$("#obImport").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const { obj, summary } = vpReadBackup(await f.text());
    if (!confirm(`Restaurar o backup${summary.nome ? " de " + summary.nome : ""} (${summary.areas.join(", ")})?\n\nAo continuar, você concorda que a VagaPronta guarde no seu navegador seus dados e as respostas dadas nos sites de vagas, como explicado acima.`)) return;
    await vpImportData(obj);
    await vpSet({ consent: true, consentAt: Date.now(), autoLearn: true });
    show(LAST);
  } catch (err) { $("#obImportMsg").textContent = err.message; }
});

show(0);
