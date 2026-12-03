import { useState, useEffect } from "react";
import { collection, addDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";

// Código interno: 3 primeiras letras do título (ignorando artigos) + 3 do sobrenome do autor
export function gerarCodigoInterno(titulo = "", autor = "") {
  const artigos = ["O", "A", "OS", "AS", "UM", "UMA", "UNS", "UMAS"];

  const palavrasTitulo = titulo
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z\s]/g, "")
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);

  let letrasTitulo = "";
  for (const palavra of palavrasTitulo) {
    if (!artigos.includes(palavra)) {
      letrasTitulo = palavra.slice(0, 3);
      break;
    }
  }

  if (!letrasTitulo && palavrasTitulo.length > 0) {
    letrasTitulo = palavrasTitulo[0].slice(0, 3);
  }

  const palavrasAutor = autor
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z\s]/g, "")
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);

  let letrasSobrenome = "";
  if (palavrasAutor.length > 0) {
    const ultimoNome = palavrasAutor[palavrasAutor.length - 1];
    letrasSobrenome = ultimoNome.slice(0, 3);
  }

  return (letrasTitulo + letrasSobrenome).toUpperCase();
}

export default function BookManager() {
  const [titulo, setTitulo] = useState("");
  const [autor, setAutor] = useState("");
  const [categoria, setCategoria] = useState("");
  const [codigoInterno, setCodigoInterno] = useState("");
  const [salvando, setSalvando] = useState(false);

  const [termoBusca, setTermoBusca] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [resultadoBusca, setResultadoBusca] = useState(null);

  const [mensagemAcessivel, setMensagemAcessivel] = useState("");

  useEffect(() => {
    const codigoGerado = gerarCodigoInterno(titulo, autor);
    setCodigoInterno(codigoGerado);
  }, [titulo, autor]);

  const handleCadastrarLivro = async (e) => {
    e.preventDefault();

    if (!titulo.trim() || !autor.trim() || !categoria.trim()) {
      setMensagemAcessivel("Atenção: Por favor, preencha todos os campos obrigatórios antes de salvar.");
      return;
    }

    try {
      setSalvando(true);
      setMensagemAcessivel("Salvando novo livro no banco de dados. Aguarde...");

      const novoLivro = {
        titulo: titulo.trim(),
        autor: autor.trim(),
        categoria: categoria.trim(),
        codigo_interno: codigoInterno,
        status: "disponivel",
        criado_em: new Date()
      };

      await addDoc(collection(db, "livros"), novoLivro);

      const confirmacao = `Sucesso! O livro "${titulo}" foi cadastrado com o código ${codigoInterno} e está com Status: Disponível.`;
      setMensagemAcessivel(confirmacao);

      setTitulo("");
      setAutor("");
      setCategoria("");
      setCodigoInterno("");

      const campoTitulo = document.getElementById("livro-titulo");
      if (campoTitulo) campoTitulo.focus();
    } catch (erro) {
      console.error("Erro ao salvar livro:", erro);
      setMensagemAcessivel("Ocorreu um erro ao tentar salvar o livro. Por favor, tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  const handleBuscarLivro = async (e) => {
    e.preventDefault();

    const codigoLimpo = termoBusca.trim().toUpperCase();
    if (!codigoLimpo) {
      setMensagemAcessivel("Atenção: Digite um código interno para pesquisar.");
      return;
    }

    try {
      setBuscando(true);
      setMensagemAcessivel(`Pesquisando por livros com o código ${codigoLimpo}...`);

      const q = query(
        collection(db, "livros"),
        where("codigo_interno", "==", codigoLimpo)
      );

      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        setResultadoBusca([]);
        setMensagemAcessivel(`Nenhum livro encontrado com o código ${codigoLimpo}.`);
      } else {
        const livrosEncontrados = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data()
        }));
        setResultadoBusca(livrosEncontrados);
        setMensagemAcessivel(`Busca concluída. Foi encontrado ${livrosEncontrados.length} livro com o código ${codigoLimpo}.`);
      }
    } catch (erro) {
      console.error("Erro na busca de livro:", erro);
      setMensagemAcessivel("Erro ao consultar o acervo. Verifique a conexão com a internet.");
    } finally {
      setBuscando(false);
    }
  };

  return (
    <div className="book-manager-container">
      <div
        role="status"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      >
        {mensagemAcessivel}
      </div>

      <section className="form-section" aria-labelledby="titulo-cadastro-livros">
        <h2 id="titulo-cadastro-livros" className="section-title">
          1. Cadastrar Novo Livro no Acervo
        </h2>
        <p className="section-instruction">
          Preencha os campos abaixo com auxílio da tecla Tab. O código interno é gerado automaticamente.
        </p>

        {mensagemAcessivel && (
          <div className="feedback-banner" role="alert">
            <p>{mensagemAcessivel}</p>
          </div>
        )}

        <form onSubmit={handleCadastrarLivro} noValidate className="accessible-form">
          <div className="form-group">
            <label htmlFor="livro-titulo" className="form-label">
              Título da Obra (Obrigatório):
            </label>
            <input
              type="text"
              id="livro-titulo"
              name="titulo"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
              aria-required="true"
              className="form-input"
              autoComplete="off"
              placeholder="Ex: Dom Casmurro"
            />
          </div>

          <div className="form-group">
            <label htmlFor="livro-autor" className="form-label">
              Nome do Autor (Obrigatório):
            </label>
            <span id="dica-autor" className="form-hint">
              Informe nome e sobrenome. O sobrenome será usado no código.
            </span>
            <input
              type="text"
              id="livro-autor"
              name="autor"
              value={autor}
              onChange={(e) => setAutor(e.target.value)}
              required
              aria-required="true"
              aria-describedby="dica-autor"
              className="form-input"
              autoComplete="off"
              placeholder="Ex: Machado de Assis"
            />
          </div>

          <div className="form-group">
            <label htmlFor="livro-categoria" className="form-label">
              Categoria / Gênero (Obrigatório):
            </label>
            <input
              type="text"
              id="livro-categoria"
              name="categoria"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              required
              aria-required="true"
              className="form-input"
              autoComplete="off"
              placeholder="Ex: Literatura Brasileira, Infantil, Teologia"
            />
          </div>

          {/* tabIndex={-1} pula o campo somente leitura para que o Tab siga direto da categoria para o botão salvar */}
          <div className="form-group">
            <label htmlFor="livro-codigo-interno" className="form-label">
              Código Interno Gerado (Somente Leitura):
            </label>
            <span id="dica-codigo" className="form-hint">
              3 primeiras letras do título + 3 primeiras do sobrenome do autor.
            </span>
            <input
              type="text"
              id="livro-codigo-interno"
              name="codigo_interno"
              value={codigoInterno}
              readOnly
              tabIndex={-1}
              aria-readonly="true"
              aria-describedby="dica-codigo"
              className="form-input form-input-readonly"
              placeholder="Aguardando título e autor..."
            />
          </div>

          <div className="form-actions">
            <button
              type="submit"
              disabled={salvando}
              className="btn-action btn-submit"
              aria-label="Salvar novo livro no acervo"
            >
              {salvando ? "Salvando livro..." : "Salvar Livro no Acervo"}
            </button>
          </div>
        </form>
      </section>

      <section className="search-section" aria-labelledby="titulo-busca-livros">
        <h2 id="titulo-busca-livros" className="section-title">
          2. Buscar Livro por Código Interno
        </h2>
        <p className="section-instruction">
          Digite as 6 letras do código físico do livro para verificar o título e a disponibilidade.
        </p>

        <form onSubmit={handleBuscarLivro} role="search" className="accessible-form search-form">
          <div className="form-group">
            <label htmlFor="busca-codigo-interno" className="form-label">
              Código Interno para Pesquisa:
            </label>
            <input
              type="text"
              id="busca-codigo-interno"
              name="busca_codigo"
              value={termoBusca}
              onChange={(e) => setTermoBusca(e.target.value.toUpperCase())}
              required
              aria-required="true"
              className="form-input"
              autoComplete="off"
              placeholder="Ex: DOMASS"
              maxLength={10}
            />
          </div>

          <button
            type="submit"
            disabled={buscando}
            className="btn-action"
            aria-label="Pesquisar livro pelo código digitado"
          >
            {buscando ? "Consultando acervo..." : "Pesquisar Livro"}
          </button>
        </form>

        {resultadoBusca && (
          <div className="search-results-area" aria-label="Resultado da consulta">
            <h3 className="results-heading">Resultado da Pesquisa:</h3>

            {resultadoBusca.length === 0 ? (
              <p className="no-results-text">
                Nenhum livro foi localizado com o código informado. Verifique as letras digitadas.
              </p>
            ) : (
              <ul className="results-list" role="list">
                {resultadoBusca.map((livro) => (
                  <li key={livro.id} className="book-card" tabIndex={0}>
                    <h4 className="book-card-title">{livro.titulo}</h4>
                    <p className="book-card-field">
                      <strong>Autor:</strong> {livro.autor}
                    </p>
                    <p className="book-card-field">
                      <strong>Categoria:</strong> {livro.categoria}
                    </p>
                    <p className="book-card-field">
                      <strong>Código Interno:</strong> {livro.codigo_interno}
                    </p>
                    <p className="book-card-field book-status-line">
                      <strong>Status:</strong>{" "}
                      <span className="status-text">
                        {livro.status === "disponivel"
                          ? "Disponível para Empréstimo"
                          : "Emprestado (Indisponível no momento)"}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

