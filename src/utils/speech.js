const VOICE_NAME_STORAGE_KEY = "acessabib_voice_name";

let vozesCache = [];
let ouvinteRegistrado = false;
const assinantesVozes = new Set();

export function isSpeechSupported() {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

function normalizarIdioma(lang = "") {
  return String(lang).toLowerCase().replace("_", "-").trim();
}

function ehVozPtBr(voz) {
  return normalizarIdioma(voz?.lang) === "pt-br";
}

function ehVozPt(voz) {
  return normalizarIdioma(voz?.lang).startsWith("pt");
}

// Prioridade das vozes pt-BR: neurais/online primeiro, Google depois e local como fallback
function calcularPontuacaoVoz(voz) {
  const nome = String(voz?.name || "");
  const nomeLower = nome.toLowerCase();

  const ehNaturalOuOnline =
    nomeLower.includes("natural") || nomeLower.includes("online");

  if (ehNaturalOuOnline) {
    if (nomeLower.includes("francisca")) return 100;
    if (nomeLower.includes("thalita")) return 98;
    if (nomeLower.includes("antonio") || nomeLower.includes("antônio")) return 96;
    return 90;
  }

  if (nomeLower.includes("google")) {
    return 80;
  }

  if (
    nomeLower.includes("neural") ||
    nomeLower.includes("premium") ||
    nomeLower.includes("enhanced") ||
    nomeLower.includes("luciana")
  ) {
    return 70;
  }

  return 10;
}

function atualizarCacheVozes() {
  if (!isSpeechSupported()) return [];

  try {
    const lista = window.speechSynthesis.getVoices();
    if (Array.isArray(lista) && lista.length > 0) {
      vozesCache = lista;
    }
  } catch {
    /* noop */
  }

  return vozesCache;
}

function garantirCarregamentoVozes() {
  if (!isSpeechSupported()) return;

  atualizarCacheVozes();

  if (ouvinteRegistrado) return;
  ouvinteRegistrado = true;

  try {
    const notificar = () => {
      atualizarCacheVozes();
      assinantesVozes.forEach((cb) => {
        try {
          cb(listarVozesPtBr());
        } catch {
          /* noop */
        }
      });
    };

    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", notificar);
    } else {
      window.speechSynthesis.onvoiceschanged = notificar;
    }
  } catch {
    /* noop */
  }
}

garantirCarregamentoVozes();

export function onVozesAtualizadas(callback) {
  garantirCarregamentoVozes();
  assinantesVozes.add(callback);
  return () => {
    assinantesVozes.delete(callback);
  };
}

export function obterVozPreferida() {
  try {
    return localStorage.getItem(VOICE_NAME_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function definirVozPreferida(nomeVoz = "") {
  try {
    if (nomeVoz) {
      localStorage.setItem(VOICE_NAME_STORAGE_KEY, nomeVoz);
    } else {
      localStorage.removeItem(VOICE_NAME_STORAGE_KEY);
    }
  } catch {
    /* noop */
  }
}

export function listarVozesPtBr() {
  garantirCarregamentoVozes();
  const vozes = vozesCache.length > 0 ? vozesCache : atualizarCacheVozes();

  const ptBr = vozes.filter(ehVozPtBr);
  const base = ptBr.length > 0 ? ptBr : vozes.filter(ehVozPt);

  return [...base].sort((a, b) => {
    const diff = calcularPontuacaoVoz(b) - calcularPontuacaoVoz(a);
    if (diff !== 0) return diff;
    return String(a.name || "").localeCompare(String(b.name || ""), "pt-BR");
  });
}

export function selecionarVozPtBr() {
  if (!isSpeechSupported()) return null;

  const vozesPtBr = listarVozesPtBr();
  if (vozesPtBr.length === 0) return null;

  const preferida = obterVozPreferida();
  if (preferida) {
    const encontrada = vozesPtBr.find((v) => v.name === preferida);
    if (encontrada) return encontrada;
  }

  return vozesPtBr[0] || null;
}

export function obterNomeVozSelecionada() {
  const voz = selecionarVozPtBr();
  return voz?.name || "";
}

export function limparTextoParaFala(texto = "") {
  return String(texto || "")
    .replace(/\[\s*Alt\s*\+\s*([A-Za-z0-9]+)\s*\]/gi, " atalho Alt mais $1 ")
    .replace(/\bAlt\s*\+\s*([A-Za-z0-9]+)\b/gi, "Alt mais $1")
    .replace(/\bShift\s*\+\s*Tab\b/gi, "Shift mais Tab")
    .replace(/[•·▪▫●○◆◇★☆►▶▸]/g, ", ")
    .replace(/[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function cancelarFala() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
}

export function falarTexto(texto) {
  if (!isSpeechSupported()) return;

  const textoLimpo = limparTextoParaFala(texto);
  if (!textoLimpo) return;

  try {
    // Cancela falas anteriores para evitar fila atrasada durante navegação rápida
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(textoLimpo);
    utterance.lang = "pt-BR";
    utterance.rate = 1.02;
    utterance.pitch = 1.0;

    const voz = selecionarVozPtBr();
    if (voz) {
      utterance.voice = voz;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    /* noop */
  }
}

export function obterElementoFalavel(target) {
  if (!target || !(target instanceof Element)) return null;

  const seletorAlvo = [
    "button",
    "a[href]",
    "input",
    "textarea",
    "select",
    "[role='button']",
    "[role='alert']",
    ".feedback-banner",
    "[tabindex]"
  ].join(", ");

  const candidato = target.closest(seletorAlvo);
  return candidato || target;
}

export function extrairTextoAcessivel(elemento) {
  if (!elemento || !(elemento instanceof Element)) return "";

  const ariaLabel = elemento.getAttribute("aria-label");
  if (ariaLabel && ariaLabel.trim()) {
    return ariaLabel.replace(/\s+/g, " ").trim();
  }

  const labelledBy = elemento.getAttribute("aria-labelledby");
  if (labelledBy) {
    const textosIds = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim())
      .filter(Boolean);
    if (textosIds.length > 0) {
      return textosIds.join(". ").replace(/\s+/g, " ").trim();
    }
  }

  const tag = elemento.tagName ? elemento.tagName.toUpperCase() : "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    let rotulo = "";
    const id = elemento.getAttribute("id");
    if (id) {
      const labelEl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (labelEl?.textContent) {
        rotulo = labelEl.textContent.replace(/\s+/g, " ").trim();
      }
    }
    if (!rotulo) {
      const labelPai = elemento.closest("label");
      if (labelPai?.textContent) {
        rotulo = labelPai.textContent.replace(/\s+/g, " ").trim();
      }
    }
    if (!rotulo && elemento.getAttribute("placeholder")) {
      rotulo = elemento.getAttribute("placeholder").trim();
    }

    const obrigatorio =
      elemento.hasAttribute("required") ||
      elemento.getAttribute("aria-required") === "true";

    let valorAtual = "";
    if (tag === "SELECT" && elemento.selectedOptions?.length > 0) {
      valorAtual = (elemento.selectedOptions[0].textContent || "").trim();
    } else if ("value" in elemento && typeof elemento.value === "string") {
      valorAtual = elemento.value.trim();
    }

    const partes = [];
    if (rotulo) partes.push(rotulo);
    if (obrigatorio && !rotulo.toLowerCase().includes("obrigatório")) {
      partes.push("campo obrigatório");
    }
    if (valorAtual) {
      partes.push(`valor atual: ${valorAtual}`);
    }

    return partes.join(". ").replace(/\s+/g, " ").trim();
  }

  const textoVisivel =
    "innerText" in elemento && typeof elemento.innerText === "string"
      ? elemento.innerText
      : elemento.textContent || "";

  return textoVisivel.replace(/\s+/g, " ").trim();
}
