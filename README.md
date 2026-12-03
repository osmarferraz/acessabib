# AcessaBib

Sistema web para controle de acervo, empréstimos, devoluções e cadastro de leitores, desenvolvido para a Biblioteca Comunitária São José de Calasanz (Vale dos Lagos, Salvador/BA). O projeto faz parte da disciplina de Extensão Universitária do curso de Engenharia de Software da UNIFACS.

O foco principal do sistema é facilitar o trabalho diário dos usuários no balcão, com atenção especial à acessibilidade para pessoas com baixa visão (navegação completa por teclado, modo de alto contraste e leitura por voz).

**Link do protótipo:** `https://acessabib.vercel.app`

## O que o sistema faz

- **Início:** mostra em tempo real o total de livros cadastrados, os empréstimos ativos e os empréstimos com mais de 15 dias de atraso, listando o contato do leitor para facilitar a cobrança.
- **Livros:** cadastro de obras e busca rápida por código interno. O código de 6 letras é gerado automaticamente com as 3 primeiras letras do título (ignorando artigos como "o", "a", "um") e as 3 primeiras letras do sobrenome do autor.
- **Empréstimos e Devoluções:** registro de saída vinculando CPF, telefone e endereço opcional (CEP, rua, número, bairro, complemento e referência). Ao registrar a devolução, o exemplar volta a ficar disponível no acervo.
- **Leitores:** consulta em tempo real com busca por nome, CPF, telefone ou bairro, além de filtros por situação (todos, com empréstimo ativo ou em atraso) mostrando quais livros estão com cada pessoa.

## Acessibilidade e atalhos

O sistema pode ser operado inteiramente pelo teclado (`Tab`, `Shift + Tab` e atalhos com `Alt`). A leitura por voz usa a Web Speech API do próprio navegador e começa desligada por padrão para não conflitar com leitores de tela como NVDA, TalkBack ou Dosvox.

| Atalho | Ação |
| :--- | :--- |
| `Alt + 1` | Ir para Início |
| `Alt + 2` | Ir para Livros |
| `Alt + 3` | Ir para Empréstimos |
| `Alt + 4` | Ir para Devoluções |
| `Alt + 5` | Ir para Leitores |
| `Alt + K` | Ativar/desativar Alto Contraste (fundo preto, texto branco e layout linear) |
| `Alt + V` | Ativar/desativar Leitura por Voz |

## Uso no dia a dia (Equipe da biblioteca)

1. Acesse o link do sistema pelo **Microsoft Edge** ou **Google Chrome** (no Edge as vozes em português do Brasil costumam soar mais naturais).
2. Se quiser facilitar a rotina, salve a página nos favoritos ou crie um atalho na Área de Trabalho.
3. Os botões de **Alto Contraste** e **Leitura por Voz** ficam fixos no topo da tela e a preferência de contraste fica salva no navegador.

## Como rodar localmente

### Tecnologias
- React 19 + Vite 8
- Firebase Cloud Firestore (coleções `livros`, `leitores` e `emprestimos`)
- Web Speech API

### Passo a passo

Pré-requisitos: Node.js 18+ e um projeto configurado no [Firebase Console](https://console.firebase.google.com/) com o Cloud Firestore ativado.

```bash
git clone https://github.com/osmarferraz/acessabib.git
cd acessabib
npm install
cp .env.example .env
```

Preencha o `.env` com as chaves do seu app web no Firebase:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Para rodar em desenvolvimento ou gerar o build:

```bash
npm run dev
npm run build
```

### Deploy na Vercel
1. Importe o repositório na [Vercel](https://vercel.com/).
2. Adicione as 6 variáveis `VITE_FIREBASE_*` em **Environment Variables**.
3. Clique em **Deploy**.

## Próximos passos (antes do uso com dados reais)

> **Aviso:** esta versão é um protótipo de validação populado com dados fictícios e sem tela de login para facilitar os testes. Antes de cadastrar dados reais de moradores (CPF e endereço), é obrigatório ativar autenticação e restringir as regras do banco (LGPD).

Melhorias previstas para a próxima fase:
- Tela de login para os usuários com Firebase Authentication e regras do Firestore exigindo `request.auth != null`.
- Suporte offline (cache local do Firestore) e configuração de PWA para instalar como aplicativo.
- Importação inicial do acervo via planilha `.csv`.
- Exportação de backup dos dados em CSV/JSON.

## Autor

Osmar Ferraz de Andrade Bisneto — Engenharia de Software (UNIFACS).
