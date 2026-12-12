# Intercâmbio - CPS · diário de viagem em fotos

Site pessoal com as fotos e os vídeos de um intercâmbio cultural: **Boston**, **New York** e a volta ao Brasil.
São cerca de 4.400 itens organizados como um diário: por dia, por lugar e em ordem cronológica.

- **Home**: hero com polaroides, os três destinos (com contadores, período e principais categorias) e a linha do tempo da viagem.
- **Galerias** (`/boston`, `/newyork`, `/retorno`): grade em linhas justificadas pela proporção real de cada foto, seções por dia e categoria, filtros fixos, rolagem infinita e visualizador acessível.
- Tema claro e escuro, cores de destaque por cidade, página 404.

## Stack

| Parte | Tecnologia |
| --- | --- |
| Interface | React 18, React Router 7, Vite 8, CSS puro com design tokens |
| Fontes | Fraunces e Inter auto-hospedadas (`@fontsource-variable`) |
| Dados | JSON paginado gerado no build (`public/data/<cidade>/`) |
| Mídia | Servidor externo `https://galeria.portalmantec.com.br/` (`public/config.json`) |
| Deploy | Docker (Node 22 → nginx alpine), GitHub Actions, Docker Swarm |
| Qualidade | `node --test`, ESLint (flat config + react-hooks), Prettier |

## Comandos

```powershell
npm install
npm run dev          # desenvolvimento em http://localhost:5173
npm run build        # gera public/data e dist/
npm run preview      # serve o dist/ em http://localhost:4173
npm test             # testes (node --test)
npm run lint         # ESLint
npm run format       # Prettier
```

## Estrutura

```
src/
  main.jsx, App.jsx           rotas (galerias e 404 carregam sob demanda)
  styles/tokens.css           cores, tipografia fluida, espaços, temas e cor por cidade
  styles/base.css             reset, tipografia, utilitários e botões
  components/                 Header, Footer, Layout, ThemeToggle, Picture, Selo
  components/gallery/         Gallery, GalleryFilters, GalleryGrid, GalleryItem,
                              ProgressiveImage, Lightbox (cada um com seu CSS)
  hooks/                      useGalleryData, useScrollMemory, useTheme, useDocumentMeta
  lib/                        api.js (fetch com cache), gallery.js (funções puras)
  data/                       cities.js, summary.json (gerado), optimizedImages.js
  imagens/otimizadas/         AVIF/WebP gerados por scripts/optimize-images.cjs
scripts/
  build-gallery-data.cjs          gera public/data e src/data/summary.json
  sync-derivatives-manifest.cjs   copia o manifesto de derivados do servidor de mídia
  extract-media-dimensions.cjs    lê as dimensões reais das fotos (só cabeçalhos)
  optimize-images.cjs             imagens da Home, ícones e imagem de compartilhamento
  media-pipeline.cjs, ...         pipeline de mídia com workers (ver docs/)
  legado/                         scripts antigos de mídia e Firebase, mantidos por histórico
data-source/                  catálogos de origem + dimensões + cópia do manifesto
docs/                         documentação de mídia, operação e legado
```

## Estado na URL

As galerias guardam o estado na query string, então recarregar, voltar e compartilhar o link funcionam:

| Parâmetro | Exemplo | Significado |
| --- | --- | --- |
| `categoria` | `/boston?categoria=harvard` | categoria filtrada (slug do `index.json`) |
| `pagina` | `?pagina=4` | quantas páginas de 20 itens já foram carregadas |
| `foto` | `?foto=IMG_5419.JPG` | item aberto no visualizador |

## Dados das galerias

O `npm run build` roda `scripts/build-gallery-data.cjs`, que lê `data-source/*.json` e gera:

- `public/data/<cidade>/index.json`: totais, fotos, vídeos, período, páginas e categorias;
- `public/data/<cidade>/pages/page-N.json` e `categories/<slug>/page-N.json`: 20 itens por página;
- `src/data/summary.json`: resumo pequeno usado pela Home.

No caminho, o script:

1. **lê a data real de captura** no nome do arquivo (`20250530_203458.jpg`, `25-06-14 08-01-38 3389.jpg`);
   o campo `date` original era a data da cópia dos arquivos;
2. **ordena como um diário**: por dia e, dentro do dia, por categoria;
3. **junta as Live Photos**: o `.mov` curto do iPhone vira o campo `motion` da foto de mesmo nome;
4. **aplica as dimensões reais** de `data-source/dimensions.json`, para a grade reservar o espaço certo;
5. **preenche os derivados** (`thumb`, `thumbWebp`, `medium`, `mediumWebp`) a partir de
   `data-source/derivatives-manifest.json`.

### Quando publicar fotos ou derivados novos

```powershell
npm run media:manifest     # baixa o derivatives-manifest.json atual
npm run media:dimensions   # só se houver fotos novas em media/ (lê apenas cabeçalhos)
npm run build:data
```

Depois, faça commit de `data-source/` e `public/data/`. Os detalhes da pipeline de mídia estão em
[docs/plano-midia-workers.md](docs/plano-midia-workers.md) e [docs/operacao-midia.md](docs/operacao-midia.md).
O resultado da revitalização (antes × depois, Lighthouse e capturas) está em
[docs/relatorio-revitalizacao.md](docs/relatorio-revitalizacao.md).

> O servidor de mídia hoje não envia `Access-Control-Allow-Origin`, então o navegador não consegue ler o
> manifesto diretamente. Por isso a cópia do manifesto é aplicada no build.

## Deploy

`git push` na `main` dispara `.github/workflows/deploy.yml`, que constrói a imagem com o `Dockerfile`
(build em Node 22 e `dist/` servido pelo nginx) e atualiza a stack no Swarm. O `nginx.conf` faz o fallback
de SPA para `index.html`, usa cache imutável em `/assets/`, cache curto com revalidação em `/data/` e mantém
os cabeçalhos de segurança.

Para URLs absolutas nas tags de compartilhamento (Open Graph), defina `SITE_URL` no build, por exemplo
`SITE_URL=https://intercambio.exemplo.com.br npm run build`.

## Privacidade

Este site apresenta registros pessoais de uma experiência de intercâmbio. Caso alguém deseje a remoção de
alguma imagem em que apareça, entre em contato pelo e-mail informado no rodapé do site.
