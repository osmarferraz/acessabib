import { useState, useEffect } from "react";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";

function formatarEnderecoLeitor(endereco) {
  if (!endereco) return "";
  if (typeof endereco === "string") return endereco.trim();
  if (typeof endereco !== "object") return "";

  const partes = [];
  if (endereco.logradouro) {
    partes.push(
      endereco.numero
        ? `${endereco.logradouro}, ${endereco.numero}`
        : endereco.logradouro
    );
  } else if (endereco.numero) {
    partes.push(`Nº ${endereco.numero}`);
  }

  if (endereco.complemento) partes.push(endereco.complemento);
  if (endereco.bairro) partes.push(endereco.bairro);
  if (endereco.cep) partes.push(`CEP: ${endereco.cep}`);
  if (endereco.ponto_referencia) {
    partes.push(`Ref.: ${endereco.ponto_referencia}`);
  }

  return partes.filter(Boolean).join(" - ");
}

export default function Dashboard() {
  const [totalLivros, setTotalLivros] = useState(0);
  const [emprestimosAtivos, setEmprestimosAtivos] = useState(0);
  const [emprestimosAtrasados, setEmprestimosAtrasados] = useState([]);
  const [livrosCarregados, setLivrosCarregados] = useState(false);
  const [emprestimosCarregados, setEmprestimosCarregados] = useState(false);
  const [erroCarregamento, setErroCarregamento] = useState(false);

  const [anuncioLeitor, setAnuncioLeitor] = useState(
    "Consultando dados da biblioteca no Firebase..."
  );

  const carregando = !(livrosCarregados && emprestimosCarregados);

  const formatarData = (dataFirestore) => {
    if (!dataFirestore) return "Data não registrada";
    const dataObj = dataFirestore.toDate
      ? dataFirestore.toDate()
      : new Date(dataFirestore);
    return dataObj.toLocaleDateString("pt-BR");
  };

  useEffect(() => {
    let cancelou = false;

    const unsubLivros = onSnapshot(
      collection(db, "livros"),
      (snapshot) => {
        if (!cancelou) {
          setTotalLivros(snapshot.size);
          setLivrosCarregados(true);
        }
      },
      (erro) => {
        console.error("Erro ao carregar livros:", erro);
        if (!cancelou) {
          setLivrosCarregados(true);
          setErroCarregamento(true);
          setAnuncioLeitor("Não foi possível carregar o total de livros em tempo real.");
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

        const totalAtivos = snapshot.size;
        setEmprestimosAtivos(totalAtivos);

        const agora = new Date();
        // Prazo de 15 dias para considerar atraso
        const limiteAtrasoMs = 15 * 24 * 60 * 60 * 1000;
        const listaAtrasados = [];

        snapshot.forEach((doc) => {
          const dados = doc.data();
          const dataSaida = dados.data_saida?.toDate
            ? dados.data_saida.toDate()
            : new Date(dados.data_saida || agora);

          const diferencaMs = agora - dataSaida;

          if (diferencaMs > limiteAtrasoMs) {
            const diasEmprestado = Math.floor(
              diferencaMs / (1000 * 60 * 60 * 24)
            );
            listaAtrasados.push({
              id: doc.id,
              ...dados,
              diasEmprestado
            });
          }
        });

        listaAtrasados.sort((a, b) => b.diasEmprestado - a.diasEmprestado);

        setEmprestimosAtrasados(listaAtrasados);
        setEmprestimosCarregados(true);
      },
      (erro) => {
        console.error("Erro ao carregar empréstimos:", erro);
        if (!cancelou) {
          setEmprestimosCarregados(true);
          setErroCarregamento(true);
          setAnuncioLeitor(
            "Não foi possível carregar os empréstimos em tempo real."
          );
        }
      }
    );

    return () => {
      cancelou = true;
      unsubLivros();
      unsubEmprestimos();
    };
  }, []);

  useEffect(() => {
    if (!livrosCarregados || !emprestimosCarregados || erroCarregamento) {
      return;
    }

    const timer = setTimeout(() => {
      setAnuncioLeitor(
        `Painel carregado com sucesso. Total de livros no acervo: ${totalLivros} livros. Empréstimos ativos: ${emprestimosAtivos}. Empréstimos em atraso com mais de 15 dias: ${emprestimosAtrasados.length}.`
      );
    }, 0);

    return () => clearTimeout(timer);
  }, [
    livrosCarregados,
    emprestimosCarregados,
    erroCarregamento,
    totalLivros,
    emprestimosAtivos,
    emprestimosAtrasados.length
  ]);

  return (
    <main
      id="conteudo-principal"
      className="main-content dashboard-container"
      tabIndex="-1"
      role="main"
      aria-label="Painel Principal e Indicadores da Biblioteca"
    >
      <h2 className="dashboard-title">Painel Inicial da Biblioteca</h2>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {anuncioLeitor}
      </div>

      <section
        className="counters-section"
        aria-labelledby="titulo-indicadores"
        aria-live="polite"
      >
        <h2 id="titulo-indicadores" className="section-title">
          Indicadores do Acervo e Circulação
        </h2>

        <div className="counters-grid">
          <article
            className="counter-card"
            tabIndex={0}
            aria-label={`Total de livros no acervo: ${carregando ? "Carregando" : totalLivros}`}
          >
            <h3 className="counter-card-title">1. Total de Livros</h3>
            <p className="counter-card-value">
              {carregando ? "..." : totalLivros}
            </p>
            <p className="counter-card-desc">Livros cadastrados no sistema</p>
          </article>

          <article
            className="counter-card"
            tabIndex={0}
            aria-label={`Empréstimos ativos no momento: ${carregando ? "Carregando" : emprestimosAtivos}`}
          >
            <h3 className="counter-card-title">2. Empréstimos Ativos</h3>
            <p className="counter-card-value">
              {carregando ? "..." : emprestimosAtivos}
            </p>
            <p className="counter-card-desc">Livros em posse dos leitores</p>
          </article>

          <article
            className="counter-card counter-card-alert"
            tabIndex={0}
            aria-label={`Empréstimos com mais de 15 dias de atraso: ${carregando ? "Carregando" : emprestimosAtrasados.length}`}
          >
            <h3 className="counter-card-title">3. Empréstimos em Atraso</h3>
            <p className="counter-card-value counter-value-alert">
              {carregando ? "..." : emprestimosAtrasados.length}
            </p>
            <p className="counter-card-desc">Mais de 15 dias sem devolução</p>
          </article>
        </div>
      </section>

      <section className="overdue-section" aria-labelledby="titulo-lista-atrasados">
        <h2 id="titulo-lista-atrasados" className="section-title">
          Lista de Empréstimos em Atraso para Cobrança
        </h2>
        <p className="section-instruction">
          Utilize as informações abaixo para entrar em contato com os leitores cujos prazos já expiraram.
        </p>

        {carregando ? (
          <p className="loading-text">Carregando lista de pendências...</p>
        ) : emprestimosAtrasados.length === 0 ? (
          <div className="no-overdue-box" tabIndex={0}>
            <p className="no-overdue-text">
              Nenhum empréstimo em atraso no momento. Todos os livros em circulação estão dentro do prazo de 15 dias.
            </p>
          </div>
        ) : (
          <ul
            className="overdue-list"
            role="list"
            aria-label="Empréstimos que ultrapassaram 15 dias"
          >
            {emprestimosAtrasados.map((item, index) => {
              const cpfExibicao = item?.cpf_leitor ? String(item.cpf_leitor).trim() : "";
              const enderecoExibicao = formatarEnderecoLeitor(item?.endereco_leitor);

              return (
                <li key={item.id} className="overdue-item-card" tabIndex={0}>
                  <h3 className="overdue-item-title">
                    {index + 1}. Leitor: {item.nome_leitor}
                  </h3>
                  <p className="overdue-item-field">
                    <strong>Telefone para Contato:</strong> {item.telefone_leitor}
                  </p>
                  {cpfExibicao && (
                    <p className="overdue-item-field">
                      <strong>CPF do Leitor:</strong> {cpfExibicao}
                    </p>
                  )}
                  {enderecoExibicao && (
                    <p className="overdue-item-field">
                      <strong>Endereço:</strong> {enderecoExibicao}
                    </p>
                  )}
                  <p className="overdue-item-field">
                    <strong>Código do Livro:</strong> {item.codigo_interno}
                  </p>
                  {item.titulo_livro && (
                    <p className="overdue-item-field">
                      <strong>Título da Obra:</strong> {item.titulo_livro}
                    </p>
                  )}
                  <p className="overdue-item-field">
                    <strong>Data de Saída:</strong> {formatarData(item.data_saida)} ({item.diasEmprestado} dias de empréstimo)
                  </p>
                  <p className="overdue-status-line">
                    <strong>Status Textual:</strong>{" "}
                    <span className="status-text-alert">
                      Atrasado (Prazo de 15 dias ultrapassado)
                    </span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
