import { useState, useEffect, useMemo } from "react";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";

// Prazo de 15 dias para considerar atraso
const LIMITE_ATRASO_MS = 15 * 24 * 60 * 60 * 1000;

function normalizarTexto(texto = "") {
  return String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function somenteDigitos(valor = "") {
  return String(valor).replace(/\D/g, "");
}

function formatarData(dataFirestore) {
  if (!dataFirestore) return "Data não registrada";
  const dataObj = dataFirestore.toDate
    ? dataFirestore.toDate()
    : new Date(dataFirestore);
  if (Number.isNaN(dataObj.getTime())) return "Data não registrada";
  return dataObj.toLocaleDateString("pt-BR");
}

function obterBairroLeitor(leitor) {
  if (!leitor || typeof leitor !== "object") return "";
  return (
    (typeof leitor.bairro === "string" && leitor.bairro.trim()) ||
    (typeof leitor.endereco?.bairro === "string" && leitor.endereco.bairro.trim()) ||
    ""
  );
}

function formatarEnderecoLeitor(leitor) {
  if (!leitor || typeof leitor !== "object") return "";

  if (typeof leitor.endereco === "string" && leitor.endereco.trim()) {
    return leitor.endereco.trim();
  }

  const end =
    leitor.endereco && typeof leitor.endereco === "object"
      ? leitor.endereco
      : {};

  const logradouro = (leitor.logradouro || end.logradouro || "").trim();
  const numero = (leitor.numero || end.numero || "").trim();
  const complemento = (leitor.complemento || end.complemento || "").trim();
  const bairro = (leitor.bairro || end.bairro || "").trim();
  const cep = (leitor.cep || end.cep || "").trim();
  const pontoReferencia = (
    leitor.ponto_referencia ||
    end.ponto_referencia ||
    ""
  ).trim();

  const partes = [];
  if (logradouro) {
    partes.push(numero ? `${logradouro}, ${numero}` : logradouro);
  } else if (numero) {
    partes.push(`Nº ${numero}`);
  }

  if (complemento) partes.push(complemento);
  if (bairro) partes.push(bairro);
  if (cep) partes.push(`CEP: ${cep}`);
  if (pontoReferencia) partes.push(`Ref.: ${pontoReferencia}`);

  return partes.filter(Boolean).join(" - ");
}

export default function ReaderManager() {
  const [leitores, setLeitores] = useState([]);
  const [emprestimosAtivos, setEmprestimosAtivos] = useState([]);
  const [leitoresCarregados, setLeitoresCarregados] = useState(false);
  const [emprestimosCarregados, setEmprestimosCarregados] = useState(false);
  const [erroCarregamento, setErroCarregamento] = useState("");

  const [termoBusca, setTermoBusca] = useState("");
  const [filtroSituacao, setFiltroSituacao] = useState("todos");

  const carregando = !(leitoresCarregados && emprestimosCarregados);

  useEffect(() => {
    let cancelou = false;

    const unsubLeitores = onSnapshot(
      collection(db, "leitores"),
      (snapshot) => {
        if (cancelou) return;
        const lista = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          ...docItem.data()
        }));
        setLeitores(lista);
        setLeitoresCarregados(true);
      },
      (erro) => {
        console.error("Erro ao carregar leitores:", erro);
        if (!cancelou) {
          setErroCarregamento(
            "Não foi possível carregar os leitores cadastrados em tempo real."
          );
          setLeitoresCarregados(true);
        }
      }
    );

    const qEmprestimosAtivos = query(
      collection(db, "emprestimos"),
      where("status", "==", "ativo")
    );

    const unsubEmprestimos = onSnapshot(
      qEmprestimosAtivos,
      (snapshot) => {
        if (cancelou) return;
        const agora = new Date();
        const lista = snapshot.docs.map((docItem) => {
          const dados = docItem.data();
          const dataSaida = dados.data_saida?.toDate
            ? dados.data_saida.toDate()
            : new Date(dados.data_saida || agora);
          const diferencaMs = Math.max(0, agora - dataSaida);
          const diasEmprestado = Math.floor(
            diferencaMs / (1000 * 60 * 60 * 24)
          );
          const emAtraso = diferencaMs > LIMITE_ATRASO_MS;

          return {
            id: docItem.id,
            ...dados,
            diasEmprestado,
            emAtraso
          };
        });
        setEmprestimosAtivos(lista);
        setEmprestimosCarregados(true);
      },
      (erro) => {
        console.error("Erro ao carregar empréstimos ativos:", erro);
        if (!cancelou) {
          setErroCarregamento(
            "Não foi possível carregar os empréstimos ativos dos leitores."
          );
          setEmprestimosCarregados(true);
        }
      }
    );

    return () => {
      cancelou = true;
      unsubLeitores();
      unsubEmprestimos();
    };
  }, []);

  // Cruza empréstimos ativos por id_leitor com fallback por CPF ou telefone para registros antigos
  const leitoresEnriquecidos = useMemo(() => {
    return leitores
      .map((leitor) => {
        const cpfLeitorDigitos = somenteDigitos(leitor.cpf);
        const telLeitorDigitos = somenteDigitos(leitor.telefone);

        const emprestimosDoLeitor = emprestimosAtivos
          .filter((emp) => {
            if (emp.id_leitor && emp.id_leitor === leitor.id) {
              return true;
            }
            const empCpfDigitos = somenteDigitos(emp.cpf_leitor);
            if (cpfLeitorDigitos && empCpfDigitos && cpfLeitorDigitos === empCpfDigitos) {
              return true;
            }
            const empTelDigitos = somenteDigitos(emp.telefone_leitor);
            if (telLeitorDigitos && empTelDigitos && telLeitorDigitos === empTelDigitos) {
              return true;
            }
            return false;
          })
          .sort((a, b) => b.diasEmprestado - a.diasEmprestado);

        const temEmprestimoAtivo = emprestimosDoLeitor.length > 0;
        const temAtraso = emprestimosDoLeitor.some((emp) => emp.emAtraso);

        let situacaoTexto = "Sem empréstimos ativos";
        if (temAtraso) {
          situacaoTexto = "Em atraso";
        } else if (temEmprestimoAtivo) {
          situacaoTexto = "Empréstimo ativo (dentro do prazo)";
        }

        return {
          ...leitor,
          bairroExtraido: obterBairroLeitor(leitor),
          enderecoFormatado: formatarEnderecoLeitor(leitor),
          emprestimosAtivos: emprestimosDoLeitor,
          temEmprestimoAtivo,
          temAtraso,
          situacaoTexto
        };
      })
      .sort((a, b) =>
        String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR")
      );
  }, [leitores, emprestimosAtivos]);

  const contagens = useMemo(() => {
    const todos = leitoresEnriquecidos.length;
    const comAtivo = leitoresEnriquecidos.filter(
      (l) => l.temEmprestimoAtivo
    ).length;
    const emAtraso = leitoresEnriquecidos.filter((l) => l.temAtraso).length;
    return { todos, comAtivo, emAtraso };
  }, [leitoresEnriquecidos]);

  const leitoresFiltrados = useMemo(() => {
    const buscaNorm = normalizarTexto(termoBusca);
    const buscaDigitos = somenteDigitos(termoBusca);

    return leitoresEnriquecidos.filter((leitor) => {
      if (filtroSituacao === "ativos" && !leitor.temEmprestimoAtivo) {
        return false;
      }
      if (filtroSituacao === "atraso" && !leitor.temAtraso) {
        return false;
      }

      if (!buscaNorm) return true;

      const nomeNorm = normalizarTexto(leitor.nome);
      const bairroNorm = normalizarTexto(leitor.bairroExtraido);
      const cpfNorm = normalizarTexto(leitor.cpf);
      const telNorm = normalizarTexto(leitor.telefone);
      const cpfDigitos = somenteDigitos(leitor.cpf);
      const telDigitos = somenteDigitos(leitor.telefone);

      if (
        nomeNorm.includes(buscaNorm) ||
        bairroNorm.includes(buscaNorm) ||
        cpfNorm.includes(buscaNorm) ||
        telNorm.includes(buscaNorm)
      ) {
        return true;
      }

      if (
        buscaDigitos.length > 0 &&
        (cpfDigitos.includes(buscaDigitos) || telDigitos.includes(buscaDigitos))
      ) {
        return true;
      }

      return false;
    });
  }, [leitoresEnriquecidos, filtroSituacao, termoBusca]);

  const anuncioFiltro = useMemo(() => {
    if (carregando) {
      return "Carregando lista de leitores cadastrados...";
    }
    if (erroCarregamento) {
      return erroCarregamento;
    }
    const total = leitoresFiltrados.length;
    const sufixo =
      total === 1 ? "leitor encontrado" : "leitores encontrados";
    return `${total} ${sufixo}.`;
  }, [carregando, erroCarregamento, leitoresFiltrados.length]);

  return (
    <div className="reader-manager-container">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {anuncioFiltro}
      </div>

      {erroCarregamento && (
        <div className="feedback-banner" role="alert">
          <p>{erroCarregamento}</p>
        </div>
      )}

      <section className="search-section" aria-labelledby="titulo-busca-leitores">
        <h3 id="titulo-busca-leitores" className="section-title">
          Consulta e Filtros de Leitores
        </h3>
        <p className="section-instruction">
          Pesquise instantaneamente por nome, CPF, telefone ou bairro e filtre pela situação dos empréstimos.
        </p>

        <div className="form-group">
          <label htmlFor="busca-leitores-input" className="form-label">
            Buscar Leitor (Nome, CPF, Telefone ou Bairro):
          </label>
          <span id="dica-busca-leitores" className="form-hint">
            A filtragem acontece automaticamente enquanto você digita, ignorando acentos e pontuação.
          </span>
          <input
            type="search"
            id="busca-leitores-input"
            name="busca_leitores"
            value={termoBusca}
            onChange={(e) => setTermoBusca(e.target.value)}
            aria-describedby="dica-busca-leitores"
            className="form-input"
            autoComplete="off"
            placeholder="Ex: Maria, 12345678900, 71987654321 ou Vale dos Lagos"
          />
        </div>

        <div
          className="reader-filters"
          role="group"
          aria-label="Filtrar leitores por situação de empréstimo"
        >
          <button
            type="button"
            className="filter-btn"
            aria-pressed={filtroSituacao === "todos"}
            onClick={() => setFiltroSituacao("todos")}
          >
            Todos ({contagens.todos})
          </button>
          <button
            type="button"
            className="filter-btn"
            aria-pressed={filtroSituacao === "ativos"}
            onClick={() => setFiltroSituacao("ativos")}
          >
            Com empréstimo ativo ({contagens.comAtivo})
          </button>
          <button
            type="button"
            className="filter-btn"
            aria-pressed={filtroSituacao === "atraso"}
            onClick={() => setFiltroSituacao("atraso")}
          >
            Em atraso ({contagens.emAtraso})
          </button>
        </div>

        <p className="reader-results-summary" aria-hidden="true">
          {anuncioFiltro}
        </p>
      </section>

      <section className="overdue-section" aria-labelledby="titulo-lista-leitores">
        <h3 id="titulo-lista-leitores" className="section-title">
          Leitores Cadastrados
        </h3>

        {carregando ? (
          <p className="loading-text">Carregando leitores cadastrados...</p>
        ) : leitoresFiltrados.length === 0 ? (
          <div className="no-overdue-box" tabIndex={0}>
            <p className="no-overdue-text">
              Nenhum leitor encontrado com os critérios de busca e filtro selecionados.
            </p>
          </div>
        ) : (
          <ul
            className="results-list"
            role="list"
            aria-label="Lista de leitores cadastrados"
          >
            {leitoresFiltrados.map((leitor, index) => (
              <li
                key={leitor.id}
                className="reader-card"
                tabIndex={0}
              >
                <h4 className="reader-card-title">
                  {index + 1}. {leitor.nome || "Leitor sem nome"}
                </h4>

                <p className="reader-card-field">
                  <strong>Telefone:</strong>{" "}
                  {leitor.telefone ? leitor.telefone : "Não informado"}
                </p>

                {leitor.cpf && (
                  <p className="reader-card-field">
                    <strong>CPF:</strong> {leitor.cpf}
                  </p>
                )}

                <p className="reader-card-field">
                  <strong>Endereço:</strong>{" "}
                  {leitor.enderecoFormatado || "Endereço não informado"}
                </p>

                <p className="reader-card-field reader-status-line">
                  <strong>Situação Atual:</strong>{" "}
                  <span
                    className={
                      leitor.temAtraso
                        ? "status-text-alert"
                        : leitor.temEmprestimoAtivo
                        ? "status-text"
                        : "status-text-neutral"
                    }
                  >
                    {leitor.situacaoTexto}
                  </span>
                </p>

                {leitor.emprestimosAtivos.length > 0 && (
                  <div className="reader-loans-box">
                    <p className="reader-loans-heading">
                      <strong>
                        Livros atualmente emprestados ({leitor.emprestimosAtivos.length}):
                      </strong>
                    </p>
                    <ul className="reader-loans-list" role="list">
                      {leitor.emprestimosAtivos.map((emp) => (
                        <li key={emp.id} className="reader-loan-item">
                          <span>
                            <strong>{emp.titulo_livro || "Título não informado"}</strong>{" "}
                            (Código: {emp.codigo_interno || "N/A"}) — Saída:{" "}
                            {formatarData(emp.data_saida)} ({emp.diasEmprestado}{" "}
                            {emp.diasEmprestado === 1 ? "dia" : "dias"})
                          </span>
                          {emp.emAtraso && (
                            <span className="status-text-alert"> — EM ATRASO</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
