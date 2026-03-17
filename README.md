# Cronograma Central

App web estatico para ler a aba `planejamento` do Google Sheets e exibir o cronograma por data.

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

## Como conectar

1. Garanta que a planilha possa ser lida pelo navegador.
2. O jeito mais simples e publicar o Google Sheets ou expor uma URL via Apps Script.
3. O app usa:

```text
https://docs.google.com/spreadsheets/d/SEU_SHEET_ID/gviz/tq?sheet=planejamento&tqx=out:json
```

## Como publicar

### GitHub Pages

1. Suba estes arquivos para um repositorio.
2. Deixe o `index.html` na raiz.
3. Ative `Settings > Pages > Deploy from branch`.

### Vercel

1. Crie um projeto apontando para esta pasta.
2. Como e um site estatico, nao precisa build custom.

## Limite atual

Se a planilha nao estiver publica, o browser nao vai conseguir ler direto. Nesse caso, use `Google Apps Script` como camada intermediaria.
