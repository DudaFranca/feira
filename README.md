# 🛒 O Mercado do Mês

Lista de compras web, feita para celular (responsiva para qualquer tela e navegador), com banco de dados SQLite e histórico de preços.

## Como rodar

Requisito: **Node.js 22.13 ou superior** (usa o SQLite nativo do Node, sem precisar instalar nada).

```bash
cd mercado-do-mes
npm start
```

O terminal mostra dois endereços:

- `http://localhost:3000` → para abrir no computador
- `http://192.168.x.x:3000` → para abrir **no celular** (conectado na mesma rede Wi-Fi)

No celular, use "Adicionar à tela inicial" para abrir como um app.

Variáveis opcionais: `PORT` (padrão 3000) e `DB_PATH` (padrão `data/mercado.db`).

## Funcionalidades

- Tela de boas-vindas: **"Bem-vindo ao O Mercado do Mês!"** com o botão **Nova Lista**
- Nova lista com **nome**, **cor** e opção **Lista do mês** (só pode existir uma; o banco também garante isso)
- Itens com nome, preço (opcional), categoria (opcional → "Diversos"), quantidade em **kg** ou **unidades**, detalhes e situação **Comprado / Não tinha / Depois**
- Itens agrupados por categoria; marcar o check deixa o item verde e riscado e soma ao **Total** (fixo no canto superior direito)
- Botão **+** fixo no canto inferior direito
- **Virada do mês**: no primeiro acesso de um novo mês, a lista do mês anterior vai para o histórico e uma nova é criada com os mesmos itens, com o lembrete de **atualizar os preços**
- **Histórico** (menu): gráfico do total gasto por mês, compras de cada mês e preços pagos por item, com indicação de **caro / barato / na média**
- Ao digitar um item, mostra o último preço pago e se o preço atual está mais caro ou mais barato

## Estrutura

```
server.js          API REST + servidor de arquivos + banco SQLite
public/index.html  página única
public/styles.css  estilos (mobile-first, modo escuro automático)
public/app.js      aplicação (JavaScript puro)
data/mercado.db    banco de dados (criado automaticamente)
```

O preço é por kg/unidade; o subtotal de um item é `preço × quantidade` (sem quantidade, conta como 1).
