import { useState } from "react";
import { registrarEmprestimo, registrarDevolucao } from "../firebase";

function formatarCpf(valor) {
  const digitos = valor.replace(/\D/g, "").slice(0, 11);
  if (digitos.length <= 3) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
  if (digitos.length <= 9) {
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
  }
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
}

function formatarCep(valor) {
  const digitos = valor.replace(/\D/g, "").slice(0, 8);
  if (digitos.length <= 5) return digitos;
  return `${digitos.slice(0, 5)}-${digitos.slice(5)}`;
}

export default function LoanManager({ secaoAtiva = "todas" } = {}) {
  const [codigoSaida, setCodigoSaida] = useState("");
  const [nomeLeitor, setNomeLeitor] = useState("");
  const [cpfLeitor, setCpfLeitor] = useState("");
  const [telefoneLeitor, setTelefoneLeitor] = useState("");
  const [cep, setCep] = useState("");
  const [logradouro, setLogradouro] = useState("");
  const [numero, setNumero] = useState("");
  const [bairro, setBairro] = useState("");
  const [complemento, setComplemento] = useState("");
  const [pontoReferencia, setPontoReferencia] = useState("");
  const [processandoSaida, setProcessandoSaida] = useState(false);

  const [codigoDevolucao, setCodigoDevolucao] = useState("");
  const [processandoDevolucao, setProcessandoDevolucao] = useState(false);

  const [mensagemFeedback, setMensagemFeedback] = useState("");

  const handleRegistrarSaida = async (e) => {
    e.preventDefault();

    const cpfDigitos = cpfLeitor.replace(/\D/g, "");

    if (
      !codigoSaida.trim() ||
      !nomeLeitor.trim() ||
      !cpfLeitor.trim() ||
      !telefoneLeitor.trim()
    ) {
      setMensagemFeedback(
        "Atenção: Por favor, preencha todos os campos obrigatórios do formulário de saída (Código do Livro, Nome do Leitor, CPF e Telefone)."
      );
      return;
    }

    if (cpfDigitos.length !== 11) {
      setMensagemFeedback(
        "Atenção: Informe um CPF válido com 11 dígitos numéricos."
      );
      return;
    }

    try {
      setProcessandoSaida(true);
      setMensagemFeedback("Processando registro de saída do livro. Aguarde...");

      const resultado = await registrarEmprestimo({
        codigoLivro: codigoSaida,
        nomeLeitor,
        telefoneLeitor,
        cpf: cpfLeitor,
        endereco: {
          cep,
          logradouro,
          numero,
          bairro,
          complemento,
          ponto_referencia: pontoReferencia
        }
      });

      const mensagemSucesso = `Empréstimo registrado com sucesso! O livro "${resultado.titulo}" (código ${resultado.codigo}) foi emprestado para ${resultado.nome}. Status do livro alterado para: Emprestado.`;
      setMensagemFeedback(mensagemSucesso);

      setCodigoSaida("");
      setNomeLeitor("");
      setCpfLeitor("");
      setTelefoneLeitor("");
      setCep("");
      setLogradouro("");
      setNumero("");
      setBairro("");
      setComplemento("");
      setPontoReferencia("");

      const campoCodigo = document.getElementById("saida-codigo-livro");
      if (campoCodigo) campoCodigo.focus();
    } catch (erro) {
      console.error("Erro ao registrar saída:", erro);
      setMensagemFeedback(
        erro.message || "Ocorreu um erro ao registrar a saída. Tente novamente."
      );
    } finally {
      setProcessandoSaida(false);
    }
  };

  const handleRegistrarDevolucao = async (e) => {
    e.preventDefault();

    if (!codigoDevolucao.trim()) {
      setMensagemFeedback(
        "Atenção: Digite o código interno do livro que está sendo devolvido."
      );
      return;
    }

    try {
      setProcessandoDevolucao(true);
      setMensagemFeedback("Processando devolução do livro. Aguarde...");

      const resultado = await registrarDevolucao(codigoDevolucao);

      const mensagemSucesso = `Devolução registrada com sucesso! O livro "${resultado.titulo}" (código ${resultado.codigo}) foi recebido e agora está com Status: Disponível para novo empréstimo.`;
      setMensagemFeedback(mensagemSucesso);

      setCodigoDevolucao("");

      const campoDevolucao = document.getElementById("devolucao-codigo-livro");
      if (campoDevolucao) campoDevolucao.focus();
    } catch (erro) {
      console.error("Erro ao registrar devolução:", erro);
      setMensagemFeedback(
        erro.message || "Ocorreu um erro ao registrar a devolução. Tente novamente."
      );
    } finally {
      setProcessandoDevolucao(false);
    }
  };

  return (
    <div className="loan-manager-container">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {mensagemFeedback}
      </div>

      {mensagemFeedback && (
        <div className="feedback-banner" role="status" aria-live="polite">
          <p>{mensagemFeedback}</p>
        </div>
      )}

      {(secaoAtiva === "todas" || secaoAtiva === "saida") && (
        <section className="form-section" aria-labelledby="titulo-secao-saida">
          <h2 id="titulo-secao-saida" className="section-title">
            1. Registrar Saída de Livro (Novo Empréstimo)
          </h2>
          <p className="section-instruction">
            Informe o código do livro e os dados do leitor. Navegue pelos campos utilizando a tecla Tab.
          </p>

          <form onSubmit={handleRegistrarSaida} noValidate className="accessible-form">
            <div className="form-group">
              <label htmlFor="saida-codigo-livro" className="form-label">
                Código Interno do Livro (Obrigatório):
              </label>
              <span id="dica-saida-codigo" className="form-hint">
                Exemplo: DOMASS (3 primeiras letras do título + 3 do autor).
              </span>
              <input
                type="text"
                id="saida-codigo-livro"
                name="codigo_livro"
                value={codigoSaida}
                onChange={(e) => setCodigoSaida(e.target.value.toUpperCase())}
                required
                aria-required="true"
                aria-describedby="dica-saida-codigo"
                className="form-input"
                autoComplete="off"
                placeholder="Ex: DOMASS"
                maxLength={10}
              />
            </div>

            <div className="form-group">
              <label htmlFor="saida-nome-leitor" className="form-label">
                Nome Completo do Leitor (Obrigatório):
              </label>
              <input
                type="text"
                id="saida-nome-leitor"
                name="nome_leitor"
                value={nomeLeitor}
                onChange={(e) => setNomeLeitor(e.target.value)}
                required
                aria-required="true"
                className="form-input"
                autoComplete="name"
                placeholder="Ex: Maria Aparecida da Silva"
              />
            </div>

            <div className="form-group">
              <label htmlFor="saida-cpf-leitor" className="form-label">
                CPF do Leitor (Obrigatório):
              </label>
              <span id="dica-saida-cpf" className="form-hint">
                Uso exclusivo para segurança e controle do acervo da biblioteca. Digite os 11 números.
              </span>
              <input
                type="text"
                inputMode="numeric"
                id="saida-cpf-leitor"
                name="cpf_leitor"
                value={cpfLeitor}
                onChange={(e) => setCpfLeitor(formatarCpf(e.target.value))}
                required
                aria-required="true"
                aria-describedby="dica-saida-cpf"
                className="form-input"
                autoComplete="off"
                placeholder="Ex: 123.456.789-00"
                maxLength={14}
              />
            </div>

            <div className="form-group">
              <label htmlFor="saida-telefone-leitor" className="form-label">
                Telefone para Contato (Obrigatório):
              </label>
              <span id="dica-saida-telefone" className="form-hint">
                Informe DDD e número com WhatsApp se houver.
              </span>
              <input
                type="tel"
                id="saida-telefone-leitor"
                name="telefone_leitor"
                value={telefoneLeitor}
                onChange={(e) => setTelefoneLeitor(e.target.value)}
                required
                aria-required="true"
                aria-describedby="dica-saida-telefone"
                className="form-input"
                autoComplete="tel"
                placeholder="Ex: (71) 98765-4321"
              />
            </div>

            <fieldset className="form-fieldset">
              <legend className="form-legend">
                Endereço do Leitor (Opcional)
              </legend>

              <div className="address-grid">
                <div className="form-group">
                  <label htmlFor="saida-cep" className="form-label">
                    CEP:
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    id="saida-cep"
                    name="cep"
                    value={cep}
                    onChange={(e) => setCep(formatarCep(e.target.value))}
                    className="form-input"
                    autoComplete="postal-code"
                    placeholder="Ex: 40000-000"
                    maxLength={9}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="saida-logradouro" className="form-label">
                    Logradouro (Rua/Avenida):
                  </label>
                  <input
                    type="text"
                    id="saida-logradouro"
                    name="logradouro"
                    value={logradouro}
                    onChange={(e) => setLogradouro(e.target.value)}
                    className="form-input"
                    autoComplete="street-address"
                    placeholder="Ex: Rua São José de Calasanz"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="saida-numero" className="form-label">
                    Número:
                  </label>
                  <input
                    type="text"
                    id="saida-numero"
                    name="numero"
                    value={numero}
                    onChange={(e) => setNumero(e.target.value)}
                    className="form-input"
                    autoComplete="off"
                    placeholder="Ex: 120 ou S/N"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="saida-bairro" className="form-label">
                    Bairro:
                  </label>
                  <input
                    type="text"
                    id="saida-bairro"
                    name="bairro"
                    value={bairro}
                    onChange={(e) => setBairro(e.target.value)}
                    className="form-input"
                    autoComplete="off"
                    placeholder="Ex: Vale dos Lagos"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="saida-complemento" className="form-label">
                    Complemento:
                  </label>
                  <input
                    type="text"
                    id="saida-complemento"
                    name="complemento"
                    value={complemento}
                    onChange={(e) => setComplemento(e.target.value)}
                    className="form-input"
                    autoComplete="off"
                    placeholder="Ex: Casa B, Apto 102"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="saida-ponto-referencia" className="form-label">
                    Ponto de referência:
                  </label>
                  <input
                    type="text"
                    id="saida-ponto-referencia"
                    name="ponto_referencia"
                    value={pontoReferencia}
                    onChange={(e) => setPontoReferencia(e.target.value)}
                    className="form-input"
                    autoComplete="off"
                    placeholder="Ex: Próximo à praça principal"
                  />
                </div>
              </div>
            </fieldset>

            <div className="form-actions">
              <button
                type="submit"
                disabled={processandoSaida}
                className="btn-action btn-submit"
                aria-label="Confirmar empréstimo e registrar saída do livro"
              >
                {processandoSaida
                  ? "Registrando empréstimo..."
                  : "Confirmar Empréstimo (Registrar Saída)"}
              </button>
            </div>
          </form>
        </section>
      )}

      {(secaoAtiva === "todas" || secaoAtiva === "devolucao") && (
        <section className="form-section" aria-labelledby="titulo-secao-devolucao">
          <h2 id="titulo-secao-devolucao" className="section-title">
            2. Registrar Devolução de Livro
          </h2>
          <p className="section-instruction">
            Digite o código interno do livro que está sendo entregue no balcão para liberá-lo no acervo.
          </p>

          <form onSubmit={handleRegistrarDevolucao} noValidate className="accessible-form">
            <div className="form-group">
              <label htmlFor="devolucao-codigo-livro" className="form-label">
                Código Interno do Livro Devolvido (Obrigatório):
              </label>
              <span id="dica-devolucao-codigo" className="form-hint">
                Exemplo: DOMASS (código da etiqueta física do livro).
              </span>
              <input
                type="text"
                id="devolucao-codigo-livro"
                name="codigo_livro_devolucao"
                value={codigoDevolucao}
                onChange={(e) => setCodigoDevolucao(e.target.value.toUpperCase())}
                required
                aria-required="true"
                aria-describedby="dica-devolucao-codigo"
                className="form-input"
                autoComplete="off"
                placeholder="Ex: DOMASS"
                maxLength={10}
              />
            </div>

            <div className="form-actions">
              <button
                type="submit"
                disabled={processandoDevolucao}
                className="btn-action btn-submit"
                aria-label="Confirmar devolução do livro e retornar ao status disponível"
              >
                {processandoDevolucao
                  ? "Registrando devolução..."
                  : "Confirmar Devolução do Livro"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
