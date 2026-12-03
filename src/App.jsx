import { useState, useEffect, useCallback, useRef } from "react";
import Dashboard from "./components/Dashboard";
import BookManager from "./components/BookManager";
import LoanManager from "./components/LoanManager";
import ReaderManager from "./components/ReaderManager";
import {
  falarTexto,
  cancelarFala,
  obterElementoFalavel,
  extrairTextoAcessivel,
  listarVozesPtBr,
  onVozesAtualizadas,
  obterVozPreferida,
  definirVozPreferida,
  obterNomeVozSelecionada
} from "./utils/speech";
import "./App.css";

const HIGH_CONTRAST_STORAGE_KEY = "acessabib_high_contrast";
const VOICE_STORAGE_KEY = "acessabib_voice_enabled";

export default function App() {
  const [isHighContrast, setIsHighContrast] = useState(() => {
    try {
      return localStorage.getItem(HIGH_CONTRAST_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [isVoiceEnabled, setIsVoiceEnabled] = useState(() => {
    try {
      return localStorage.getItem(VOICE_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [vozesPtBr, setVozesPtBr] = useState(() => listarVozesPtBr());
  const [vozPreferida, setVozPreferida] = useState(() => obterVozPreferida());

  const [telaAtual, setTelaAtual] = useState("dashboard");

  const [anuncioLeitor, setAnuncioLeitor] = useState(() =>
    isHighContrast
      ? "Sistema AcessaBib carregado no Modo de Alto Contraste."
      : "Sistema AcessaBib carregado no Tema Padrão."
  );

  const navegacaoPorUsuarioRef = useRef(false);
  const montadoRef = useRef(false);
  const ultimoElementoFaladoRef = useRef({ el: null, tempo: 0 });
  const ultimoTextoFaladoRef = useRef({ texto: "", tempo: 0 });
  const ultimoBannerFaladoRef = useRef("");

  const falarComDeduplicacao = useCallback((texto) => {
    const textoLimpo = String(texto || "").replace(/\s+/g, " ").trim();
    if (!textoLimpo) return;

    const agora = Date.now();
    if (
      ultimoTextoFaladoRef.current.texto === textoLimpo &&
      agora - ultimoTextoFaladoRef.current.tempo < 500
    ) {
      return;
    }

    ultimoTextoFaladoRef.current = { texto: textoLimpo, tempo: agora };
    falarTexto(textoLimpo);
  }, []);

  useEffect(() => {
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const tema = isHighContrast ? "high-contrast" : "default";

    if (isHighContrast) {
      htmlEl.classList.add("high-contrast-theme");
      bodyEl.classList.add("high-contrast-theme");
    } else {
      htmlEl.classList.remove("high-contrast-theme");
      bodyEl.classList.remove("high-contrast-theme");
    }

    htmlEl.setAttribute("data-theme", tema);
    bodyEl.setAttribute("data-theme", tema);

    try {
      localStorage.setItem(HIGH_CONTRAST_STORAGE_KEY, String(isHighContrast));
    } catch {
      /* noop */
    }
  }, [isHighContrast]);

  useEffect(() => {
    try {
      localStorage.setItem(VOICE_STORAGE_KEY, String(isVoiceEnabled));
    } catch {
      /* noop */
    }
  }, [isVoiceEnabled]);

  useEffect(() => {
    const cancelarAssinatura = onVozesAtualizadas((listaAtualizada) => {
      setVozesPtBr(listaAtualizada);
    });
    return cancelarAssinatura;
  }, []);

  useEffect(() => {
    if (!isVoiceEnabled || !import.meta.env.DEV) return;
    const nomeVoz = obterNomeVozSelecionada();
    if (nomeVoz) {
      console.info(`[AcessaBib Voz] Voz selecionada: ${nomeVoz}`);
    }
  }, [isVoiceEnabled, vozPreferida, vozesPtBr]);

  // Move o foco para o conteúdo principal ao trocar de tela por ação do usuário
  useEffect(() => {
    if (!navegacaoPorUsuarioRef.current) return;
    navegacaoPorUsuarioRef.current = false;

    const frameId = window.requestAnimationFrame(() => {
      document.getElementById("conteudo-principal")?.focus();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [telaAtual]);

  useEffect(() => {
    if (!montadoRef.current) {
      montadoRef.current = true;
      return;
    }

    if (isVoiceEnabled && anuncioLeitor) {
      falarComDeduplicacao(anuncioLeitor);
    }
  }, [anuncioLeitor, isVoiceEnabled, falarComDeduplicacao]);

  useEffect(() => {
    if (!isVoiceEnabled) {
      ultimoBannerFaladoRef.current = "";
      return;
    }

    const tratarInteracao = (event) => {
      const elemento = obterElementoFalavel(event.target);
      if (!elemento || elemento.id === "conteudo-principal") return;

      const agora = Date.now();
      if (
        ultimoElementoFaladoRef.current.el === elemento &&
        agora - ultimoElementoFaladoRef.current.tempo < 450
      ) {
        return;
      }

      const texto = extrairTextoAcessivel(elemento);
      if (!texto) return;

      ultimoElementoFaladoRef.current = { el: elemento, tempo: agora };
      falarComDeduplicacao(texto);
    };

    const verificarAvisosVisiveis = () => {
      const avisos = document.querySelectorAll(".feedback-banner, [role='alert']");
      if (avisos.length === 0) {
        ultimoBannerFaladoRef.current = "";
        return;
      }

      const ultimoAviso = avisos[avisos.length - 1];
      const textoAviso = (ultimoAviso.textContent || "")
        .replace(/\s+/g, " ")
        .trim();

      if (textoAviso && textoAviso !== ultimoBannerFaladoRef.current) {
        ultimoBannerFaladoRef.current = textoAviso;
        falarComDeduplicacao(textoAviso);
      }
    };

    const observer = new MutationObserver(() => {
      verificarAvisosVisiveis();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    document.addEventListener("focusin", tratarInteracao);
    document.addEventListener("click", tratarInteracao);

    return () => {
      observer.disconnect();
      document.removeEventListener("focusin", tratarInteracao);
      document.removeEventListener("click", tratarInteracao);
    };
  }, [isVoiceEnabled, falarComDeduplicacao]);

  const alternarTema = useCallback(() => {
    setIsHighContrast((prev) => {
      const novoEstado = !prev;
      setAnuncioLeitor(
        novoEstado
          ? "Modo de Alto Contraste ativado. Layout linear superior, fundo preto absoluto e textos em branco puro com fontes ampliadas para baixa visão."
          : "Modo de Alto Contraste desativado. Tema corporativo com barra lateral ativado."
      );
      return novoEstado;
    });
  }, []);

  const alternarVoz = useCallback(() => {
    setIsVoiceEnabled((prev) => {
      const novoEstado = !prev;
      if (novoEstado) {
        const msg =
          "Leitura por voz ativada. Navegue com Tab ou clique nos elementos para ouvir.";
        falarComDeduplicacao(msg);
        setAnuncioLeitor(msg);
      } else {
        cancelarFala();
        setAnuncioLeitor("Leitura por voz desativada.");
      }
      return novoEstado;
    });
  }, [falarComDeduplicacao]);

  const handleAlterarVozPreferida = useCallback(
    (event) => {
      const novaVoz = event.target.value;
      definirVozPreferida(novaVoz);
      setVozPreferida(novaVoz);

      const nomeEfetivo = novaVoz || obterNomeVozSelecionada() || "automática";
      const msg = `Voz alterada para ${nomeEfetivo}.`;
      falarComDeduplicacao(msg);
      setAnuncioLeitor(msg);
    },
    [falarComDeduplicacao]
  );

  const nomeVozAutomatica = vozesPtBr[0]?.name || "";

  const navegarPara = useCallback((tela, nomeTela) => {
    navegacaoPorUsuarioRef.current = true;
    setTelaAtual(tela);
    setAnuncioLeitor(`Você navegou para: ${nomeTela}`);
  }, []);

  // Intercepta atalhos com Alt para evitar conflito com menus nativos do navegador
  useEffect(() => {
    const tratarAtalhosTeclado = (event) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }

      const code = event.code;
      const key = event.key ? event.key.toLowerCase() : "";

      if (code === "KeyK" || key === "k") {
        event.preventDefault();
        event.stopPropagation();
        alternarTema();
      } else if (code === "KeyV" || key === "v") {
        event.preventDefault();
        event.stopPropagation();
        alternarVoz();
      } else if (code === "Digit1" || code === "Numpad1" || key === "1") {
        event.preventDefault();
        event.stopPropagation();
        navegarPara("dashboard", "Início");
      } else if (code === "Digit2" || code === "Numpad2" || key === "2") {
        event.preventDefault();
        event.stopPropagation();
        navegarPara("livros", "Livros");
      } else if (code === "Digit3" || code === "Numpad3" || key === "3") {
        event.preventDefault();
        event.stopPropagation();
        navegarPara("emprestimos", "Empréstimos");
      } else if (code === "Digit4" || code === "Numpad4" || key === "4") {
        event.preventDefault();
        event.stopPropagation();
        navegarPara("devolucoes", "Devoluções");
      } else if (code === "Digit5" || code === "Numpad5" || key === "5") {
        event.preventDefault();
        event.stopPropagation();
        navegarPara("leitores", "Leitores");
      }
    };

    window.addEventListener("keydown", tratarAtalhosTeclado);
    return () => window.removeEventListener("keydown", tratarAtalhosTeclado);
  }, [alternarTema, alternarVoz, navegarPara]);

  return (
    <div
      className={`app-container ${isHighContrast ? "high-contrast-theme" : ""}`}
      data-theme={isHighContrast ? "high-contrast" : "default"}
    >
      <a href="#conteudo-principal" className="skip-link">
        Pular para o conteúdo principal (Pressione Enter)
      </a>

      <div
        role="status"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      >
        {anuncioLeitor}
      </div>

      <header className="app-header" role="banner">
        <div className="header-actions" role="group" aria-label="Controles de acessibilidade">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={alternarTema}
            aria-pressed={isHighContrast}
            aria-label={
              isHighContrast
                ? "Desativar modo de alto contraste e retornar ao tema padrão corporativo. Atalho: Alt mais K"
                : "Ativar modo de alto contraste com fundo preto absoluto e textos em branco puro. Atalho: Alt mais K"
            }
          >
            <span aria-hidden="true">{isHighContrast ? "☀️" : "👁️"}</span>
            <span>
              {isHighContrast
                ? "Desativar Alto Contraste [Alt + K]"
                : "Alto Contraste [Alt + K]"}
            </span>
            {isHighContrast && (
              <span className="theme-toggle-indicator" aria-hidden="true">
                LIGADO
              </span>
            )}
          </button>

          <button
            type="button"
            className="voice-toggle-btn"
            onClick={alternarVoz}
            aria-pressed={isVoiceEnabled}
            aria-label={
              isVoiceEnabled
                ? "Desativar leitura por voz embutida. Atalho: Alt mais V"
                : "Ativar leitura por voz embutida em português. Atalho: Alt mais V"
            }
          >
            <span aria-hidden="true">{isVoiceEnabled ? "🔊" : "🔈"}</span>
            <span>
              {isVoiceEnabled
                ? "Desativar Voz [Alt + V]"
                : "Leitura por Voz [Alt + V]"}
            </span>
            {isVoiceEnabled && (
              <span className="theme-toggle-indicator" aria-hidden="true">
                LIGADO
              </span>
            )}
          </button>

          {isVoiceEnabled && vozesPtBr.length > 0 && (
            <div className="voice-selector-group">
              <label htmlFor="seletor-voz-ptbr" className="voice-selector-label">
                Voz:
              </label>
              <select
                id="seletor-voz-ptbr"
                className="voice-select"
                value={vozPreferida}
                onChange={handleAlterarVozPreferida}
                aria-label="Selecionar voz em português do Brasil"
              >
                <option value="">
                  {nomeVozAutomatica
                    ? `Automática (${nomeVozAutomatica})`
                    : "Automática (melhor disponível)"}
                </option>
                {vozesPtBr.map((voz) => (
                  <option key={`${voz.name}-${voz.lang}`} value={voz.name}>
                    {voz.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="header-brand">
          <h1 className="app-title">AcessaBib</h1>
          <p className="app-subtitle">
            Sistema de Balcão Literário para Bibliotecas
          </p>
        </div>
      </header>

      {isHighContrast && (
        <nav className="main-nav" aria-label="Menu principal de seções do sistema">
          <p className="nav-instructions" id="rotulo-instrucao-nav">
            Selecione a tela desejada usando Tab e pressione Enter (ou use os atalhos Alt + 1, Alt + 2, Alt + 3, Alt + 4 e Alt + 5; Alt + K alterna o Alto Contraste e Alt + V alterna a Leitura por Voz):
          </p>
          <ul className="nav-list" role="list">
            <li className="nav-item">
              <button
                type="button"
                className="nav-button"
                onClick={() => navegarPara("dashboard", "Início")}
                aria-current={telaAtual === "dashboard" ? "page" : undefined}
                aria-label="Ir para Início. Atalho: Alt mais 1"
              >
                1. Início [Alt + 1]
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className="nav-button"
                onClick={() => navegarPara("livros", "Livros")}
                aria-current={telaAtual === "livros" ? "page" : undefined}
                aria-label="Ir para Livros. Atalho: Alt mais 2"
              >
                2. Livros [Alt + 2]
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className="nav-button"
                onClick={() => navegarPara("emprestimos", "Empréstimos")}
                aria-current={telaAtual === "emprestimos" ? "page" : undefined}
                aria-label="Ir para Empréstimos. Atalho: Alt mais 3"
              >
                3. Empréstimos [Alt + 3]
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className="nav-button"
                onClick={() => navegarPara("devolucoes", "Devoluções")}
                aria-current={telaAtual === "devolucoes" ? "page" : undefined}
                aria-label="Ir para Devoluções. Atalho: Alt mais 4"
              >
                4. Devoluções [Alt + 4]
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className="nav-button"
                onClick={() => navegarPara("leitores", "Leitores")}
                aria-current={telaAtual === "leitores" ? "page" : undefined}
                aria-label="Ir para Leitores. Atalho: Alt mais 5"
              >
                5. Leitores [Alt + 5]
              </button>
            </li>
          </ul>
        </nav>
      )}

      <div className="app-main-layout">
        {!isHighContrast && (
          <aside className="sidebar-nav" aria-label="Menu lateral de navegação">
            <nav className="sidebar-menu">
              <ul className="sidebar-list" role="list">
                <li className="sidebar-item">
                  <button
                    type="button"
                    className="sidebar-button"
                    onClick={() => navegarPara("dashboard", "Início")}
                    aria-current={telaAtual === "dashboard" ? "page" : undefined}
                  >
                    <span className="sidebar-icon" aria-hidden="true">📊</span>
                    <span>Início</span>
                  </button>
                </li>
                <li className="sidebar-item">
                  <button
                    type="button"
                    className="sidebar-button"
                    onClick={() => navegarPara("livros", "Livros")}
                    aria-current={telaAtual === "livros" ? "page" : undefined}
                  >
                    <span className="sidebar-icon" aria-hidden="true">📚</span>
                    <span>Livros</span>
                  </button>
                </li>
                <li className="sidebar-item">
                  <button
                    type="button"
                    className="sidebar-button"
                    onClick={() => navegarPara("emprestimos", "Empréstimos")}
                    aria-current={telaAtual === "emprestimos" ? "page" : undefined}
                  >
                    <span className="sidebar-icon" aria-hidden="true">📤</span>
                    <span>Empréstimos</span>
                  </button>
                </li>
                <li className="sidebar-item">
                  <button
                    type="button"
                    className="sidebar-button"
                    onClick={() => navegarPara("devolucoes", "Devoluções")}
                    aria-current={telaAtual === "devolucoes" ? "page" : undefined}
                  >
                    <span className="sidebar-icon" aria-hidden="true">📥</span>
                    <span>Devoluções</span>
                  </button>
                </li>
                <li className="sidebar-item">
                  <button
                    type="button"
                    className="sidebar-button"
                    onClick={() => navegarPara("leitores", "Leitores")}
                    aria-current={telaAtual === "leitores" ? "page" : undefined}
                  >
                    <span className="sidebar-icon" aria-hidden="true">👥</span>
                    <span>Leitores</span>
                  </button>
                </li>
              </ul>
            </nav>
          </aside>
        )}

        <div className="content-area">
          {telaAtual === "dashboard" && <Dashboard />}

          {telaAtual === "livros" && (
            <main
              id="conteudo-principal"
              className="main-content"
              tabIndex="-1"
              role="main"
              aria-label={isHighContrast ? "Catálogo e Cadastro de Livros" : "Livros"}
            >
              <h2 className="dashboard-title">
                {isHighContrast ? "Catálogo e Cadastro de Livros" : "Livros"}
              </h2>
              <BookManager />
            </main>
          )}

          {telaAtual === "emprestimos" && (
            <main
              id="conteudo-principal"
              className="main-content"
              tabIndex="-1"
              role="main"
              aria-label="Registro de Empréstimos"
            >
              <h2 className="dashboard-title">Empréstimos</h2>
              <LoanManager secaoAtiva="saida" />
            </main>
          )}

          {telaAtual === "devolucoes" && (
            <main
              id="conteudo-principal"
              className="main-content"
              tabIndex="-1"
              role="main"
              aria-label="Registro de Devoluções"
            >
              <h2 className="dashboard-title">Devoluções</h2>
              <LoanManager secaoAtiva="devolucao" />
            </main>
          )}

          {telaAtual === "leitores" && (
            <main
              id="conteudo-principal"
              className="main-content"
              tabIndex="-1"
              role="main"
              aria-label="Leitores Cadastrados"
            >
              <h2 className="dashboard-title">Leitores</h2>
              <ReaderManager />
            </main>
          )}
        </div>
      </div>

      {isHighContrast ? (
        <footer className="app-footer" role="contentinfo">
          <section className="keyboard-hints" aria-labelledby="titulo-atalhos">
            <h2 id="titulo-atalhos" className="hints-title">
              Guia de Acessibilidade e Teclas de Navegação:
            </h2>
            <ul className="hints-list">
              <li><strong>Tab:</strong> Avançar para o próximo controle</li>
              <li><strong>Shift + Tab:</strong> Retornar ao item anterior</li>
              <li><strong>Enter:</strong> Acionar botões e confirmar ações</li>
              <li><strong>Alt + K:</strong> Alternar modo de Alto Contraste</li>
              <li><strong>Alt + V:</strong> Alternar Leitura por Voz</li>
              <li><strong>Alt + 1:</strong> Abrir Início</li>
              <li><strong>Alt + 2:</strong> Abrir Livros</li>
              <li><strong>Alt + 3:</strong> Abrir Empréstimos</li>
              <li><strong>Alt + 4:</strong> Abrir Devoluções</li>
              <li><strong>Alt + 5:</strong> Abrir Leitores</li>
            </ul>
          </section>
        </footer>
      ) : (
        <footer className="app-footer-clean">
          <p>AcessaBib • Sistema de Balcão Literário para Bibliotecas</p>
        </footer>
      )}
    </div>
  );
}
