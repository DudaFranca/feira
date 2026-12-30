# 🛒 Feirou

Lista de compras web, feita para celular (responsiva para qualquer tela e navegador), com banco de dados SQLite e histórico de preços.

## Subir na Vercel pelo GitHub

O projeto já está configurado para deploy direto na **Vercel** (`vercel.json` + Serverless Function em `api/index.js`).

### 1. Deploy imediato (1 clique)
1. Acesse [vercel.com/new](https://vercel.com/new) e conecte sua conta do GitHub.
2. Importe o repositório **`DudaFranca/feira`**.
3. Clique em **Deploy** (não é necessário alterar comandos de build nem diretório de saída).

> Sem configurar variáveis de ambiente, o sistema já funciona imediatamente usando SQLite temporário na Vercel sincronizado com backup automático no navegador do seu aparelho.

### 2. Banco de dados na nuvem (recomendado para sincronizar entre vários aparelhos)
Para salvar suas listas permanentemente na nuvem e acessar do celular e do computador ao mesmo tempo, conecte um banco SQLite gratuito da **Turso**:

1. Na Vercel (aba **Storage** → **Marketplace** → **Turso**) ou direto em [turso.tech](https://turso.tech), crie um banco gratuito.
2. Copie a URL (`libsql://...`) e o token de acesso.
3. No painel do projeto na Vercel, vá em **Settings → Environment Variables** e adicione:
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
4. Clique em **Redeploy** na aba **Deployments**.

## Como rodar localmente

Requisito: **Node.js 22.13 ou superior** (usa o SQLite nativo do Node, sem precisar instalar pacotes).

```bash
npm start
```

O terminal mostra dois endereços:

- `http://localhost:3000` → para abrir no computador
- `http://192.168.x.x:3000` → para abrir **no celular** (conectado na mesma rede Wi-Fi)

No celular, use **"Adicionar à tela inicial"** para abrir como aplicativo.

Variáveis opcionais: `PORT` (padrão `3000`), `DB_PATH` (padrão `data/feirou.db`), `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`.

## Funcionalidades

- Tela de boas-vindas: **"Bem-vindo ao Feirou!"** com o botão **Nova Lista**
- Nova lista com **nome**, **cor** e opção **Lista do mês** (só pode existir uma; o banco também garante isso)
- Itens com nome, preço (opcional), categoria (opcional → "Diversos"), quantidade em **kg** ou **unidades**, detalhes e situação **Comprado / Não tinha / Depois**
- Ao excluir um item, popup temporário com opção **Desfazer**
- Itens agrupados por categoria; marcar o check deixa o item verde e riscado e soma ao **Total** (fixo no canto superior direito)
- Botão **+** fixo no canto inferior direito
- **Virada do mês**: no primeiro acesso de um novo mês, a lista do mês anterior vai para o histórico e uma nova é criada com os mesmos itens, com o lembrete de **atualizar os preços**
- **Histórico** (menu): gráfico do total gasto por mês, compras de cada mês e preços pagos por item, com indicação de **caro / barato / na média**

## Estrutura

```
api/index.js       Serverless Function para a Vercel (/api/*)
lib/backend.js     API REST + drivers SQLite local e Turso HTTP
server.js          Servidor HTTP local (npm start)
vercel.json        Configuração de rotas para a Vercel
public/index.html  Página única (PWA)
public/styles.css  Estilos (mobile-first, modo escuro automático)
public/app.js      Aplicação front-end (JavaScript puro)
```
