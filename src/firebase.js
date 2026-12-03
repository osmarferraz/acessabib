import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  Timestamp
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);

function normalizarCpf(cpfBruto = "") {
  const digitos = String(cpfBruto).replace(/\D/g, "");
  if (digitos.length === 11) {
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
  }
  return String(cpfBruto).trim();
}

export async function registrarEmprestimo({
  codigoLivro,
  nomeLeitor,
  telefoneLeitor,
  cpf = "",
  endereco = {}
}) {
  const codigo = codigoLivro.trim().toUpperCase();
  const nome = nomeLeitor.trim();
  const telefone = telefoneLeitor.trim();
  const cpfFormatado = normalizarCpf(cpf);

  const enderecoNormalizado = {
    cep: (endereco?.cep || "").trim(),
    logradouro: (endereco?.logradouro || "").trim(),
    numero: (endereco?.numero || "").trim(),
    bairro: (endereco?.bairro || "").trim(),
    complemento: (endereco?.complemento || "").trim(),
    ponto_referencia: (endereco?.ponto_referencia || "").trim()
  };

  const qLivro = query(collection(db, "livros"), where("codigo_interno", "==", codigo));
  const snapLivro = await getDocs(qLivro);

  if (snapLivro.empty) {
    throw new Error(`Livro com o código "${codigo}" não foi encontrado no acervo.`);
  }

  // Prioriza exemplar disponível quando houver mais de um com o mesmo código
  const livroDoc =
    snapLivro.docs.find((d) => d.data().status === "disponivel") ||
    snapLivro.docs.find((d) => d.data().status !== "emprestado") ||
    snapLivro.docs[0];
  const livroData = livroDoc.data();

  if (livroData.status === "emprestado") {
    throw new Error(
      `Atenção: O livro "${livroData.titulo}" (código ${codigo}) já consta como EMPRESTADO no momento.`
    );
  }

  // Busca leitor por CPF com fallback por telefone para registros antigos
  let snapLeitor = null;

  if (cpfFormatado) {
    const qPorCpf = query(collection(db, "leitores"), where("cpf", "==", cpfFormatado));
    snapLeitor = await getDocs(qPorCpf);
  }

  if (!snapLeitor || snapLeitor.empty) {
    const qPorTelefone = query(collection(db, "leitores"), where("telefone", "==", telefone));
    snapLeitor = await getDocs(qPorTelefone);
  }

  let leitorId;
  let enderecoFinal = { ...enderecoNormalizado };

  if (snapLeitor.empty) {
    const novoLeitorRef = await addDoc(collection(db, "leitores"), {
      nome,
      telefone,
      cpf: cpfFormatado,
      ...enderecoNormalizado,
      endereco: enderecoNormalizado,
      criado_em: Timestamp.now(),
      atualizado_em: Timestamp.now()
    });
    leitorId = novoLeitorRef.id;
  } else {
    const leitorDoc = snapLeitor.docs[0];
    const dadosExistentes = leitorDoc.data();
    leitorId = leitorDoc.id;

    enderecoFinal = {
      cep: enderecoNormalizado.cep || dadosExistentes.cep || dadosExistentes.endereco?.cep || "",
      logradouro:
        enderecoNormalizado.logradouro ||
        dadosExistentes.logradouro ||
        dadosExistentes.endereco?.logradouro ||
        "",
      numero:
        enderecoNormalizado.numero ||
        dadosExistentes.numero ||
        dadosExistentes.endereco?.numero ||
        "",
      bairro:
        enderecoNormalizado.bairro ||
        dadosExistentes.bairro ||
        dadosExistentes.endereco?.bairro ||
        "",
      complemento:
        enderecoNormalizado.complemento ||
        dadosExistentes.complemento ||
        dadosExistentes.endereco?.complemento ||
        "",
      ponto_referencia:
        enderecoNormalizado.ponto_referencia ||
        dadosExistentes.ponto_referencia ||
        dadosExistentes.endereco?.ponto_referencia ||
        ""
    };

    await updateDoc(doc(db, "leitores", leitorId), {
      nome,
      telefone,
      cpf: cpfFormatado || dadosExistentes.cpf || "",
      ...enderecoFinal,
      endereco: enderecoFinal,
      atualizado_em: Timestamp.now()
    });
  }

  const novoEmprestimo = {
    id_livro: livroDoc.id,
    id_leitor: leitorId,
    codigo_interno: codigo,
    titulo_livro: livroData.titulo,
    nome_leitor: nome,
    telefone_leitor: telefone,
    cpf_leitor: cpfFormatado,
    endereco_leitor: enderecoFinal,
    data_saida: Timestamp.now(),
    data_devolucao: null,
    status: "ativo"
  };
  await addDoc(collection(db, "emprestimos"), novoEmprestimo);

  await updateDoc(doc(db, "livros", livroDoc.id), {
    status: "emprestado"
  });

  return {
    titulo: livroData.titulo,
    codigo,
    nome
  };
}

export async function registrarDevolucao(codigoLivro) {
  const codigo = codigoLivro.trim().toUpperCase();

  const qLivro = query(collection(db, "livros"), where("codigo_interno", "==", codigo));
  const snapLivro = await getDocs(qLivro);

  if (snapLivro.empty) {
    throw new Error(`Livro com o código "${codigo}" não foi encontrado no acervo.`);
  }

  // Prioriza exemplar emprestado quando houver múltiplos exemplares
  const livroDoc =
    snapLivro.docs.find((d) => d.data().status === "emprestado") || snapLivro.docs[0];
  const livroData = livroDoc.data();

  const qEmprestimo = query(
    collection(db, "emprestimos"),
    where("id_livro", "==", livroDoc.id),
    where("status", "==", "ativo")
  );
  let snapEmprestimo = await getDocs(qEmprestimo);

  if (snapEmprestimo.empty) {
    const qPorCodigo = query(
      collection(db, "emprestimos"),
      where("codigo_interno", "==", codigo),
      where("status", "==", "ativo")
    );
    snapEmprestimo = await getDocs(qPorCodigo);
  }

  if (snapEmprestimo.empty) {
    throw new Error(
      `Nenhum empréstimo ativo encontrado para o livro "${livroData.titulo}" (código ${codigo}). O livro já consta como DISPONÍVEL.`
    );
  }

  const emprestimoDoc = snapEmprestimo.docs[0];

  await updateDoc(doc(db, "emprestimos", emprestimoDoc.id), {
    status: "concluido",
    data_devolucao: Timestamp.now()
  });

  await updateDoc(doc(db, "livros", livroDoc.id), {
    status: "disponivel"
  });

  return {
    titulo: livroData.titulo,
    codigo
  };
}

export default app;
