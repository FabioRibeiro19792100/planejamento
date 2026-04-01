# Cronograma Central

App web estatico para ler a aba `planejamento` do Google Sheets por meio de `Google Apps Script` e exibir o cronograma por data.

## Estrutura esperada da planilha

Colunas:

- `uid`
- `id`
- `projeto`
- `ciclo`
- `tipo`
- `data`
- `data_fim`
- `nome`
- `gerado`
- `responsavel`
- `status`
- `notas`

## Como conectar com Apps Script

1. Abra a planilha Google.
2. Va em `Extensoes > Apps Script`.
3. Cole o conteudo de [`apps-script.js`](/Users/fabioribeiro/Documents/planejamento/apps-script.js).
4. Publique como `Web App`.
5. Em `Quem tem acesso`, escolha leitura compativel com o time.
6. Copie a URL final `/exec`.
7. Em [`app.js`](/Users/fabioribeiro/Documents/planejamento/app.js), preencha:

```js
const APPS_SCRIPT_URL = "SUA_URL_EXEC_AQUI";
```

## Como publicar

### GitHub Pages

1. Suba estes arquivos para um repositorio.
2. Deixe o `index.html` na raiz.
3. Ative `Settings > Pages > Deploy from branch`.

### Vercel

1. Crie um projeto apontando para esta pasta.
2. Como e um site estatico, nao precisa build custom.

## Observacao

Essa arquitetura evita que filtros visuais da planilha interfiram na leitura do app.
