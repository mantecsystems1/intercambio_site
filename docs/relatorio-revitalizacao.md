# Relatório da revitalização: antes × depois

Medições feitas em `vite preview` local, com o Lighthouse 12 em modo **mobile** (Moto G Power simulado,
4G lento, CPU 4×). Números do Lighthouse variam de uma execução para outra; os valores abaixo são de execuções
repetidas, e onde houve variação ela está indicada.

## Resumo

| | Antes | Depois |
| --- | --- | --- |
| Home: peso total transferido | 2.064 KB | **507 KB** (−75%) |
| Boston: peso total transferido | 30.252 KB | **1.466 KB** (−95%) |
| `dist/assets` | 4,5 MB | **2,3 MB** |
| JS inicial | 200 KB (68,3 KB gzip) | 209 KB (**69,4 KB gzip**; meta < 120 KB) |
| JS da galeria (carregado sob demanda) | junto do inicial | 5,6 KB gzip |
| CSS | 13,1 KB | 20,1 KB (5,1 KB gzip) |

## Lighthouse mobile

| Página | Métrica | Antes | Depois | Meta |
| --- | --- | --- | --- | --- |
| Home | Performance | 75 | **94** | ≥ 90 |
| | Acessibilidade | 100 | **100** | ≥ 95 |
| | Boas práticas | 100 | **100** | ≥ 95 |
| | SEO | 83 | **100** | ≥ 95 |
| | LCP | 9,0 s | **2,6 a 3,1 s** | < 2,5 s |
| | CLS | 0 | **0** | < 0,05 |
| Boston | Performance | 95 | **96** | ≥ 90 |
| | Acessibilidade | 100 | **100** | ≥ 95 |
| | Boas práticas | 96 | **100** | ≥ 95 |
| | SEO | 83 | **100** | ≥ 95 |
| | LCP | 2,9 s | **2,8 s** | < 2,5 s |
| | CLS | 0,044 | **0** | < 0,05 |
| New York | Performance | — | 90 | ≥ 90 |
| | LCP / CLS | — | 3,4 s / 0,02 | |

### O que explica cada ganho

- **Home**: os fundos PNG de 2 MB e os selos de ~950 KB saíram. As fotos da Home agora são AVIF/WebP em dois
  tamanhos (`scripts/optimize-images.cjs`), as fontes são auto-hospedadas com pré-carga, e a primeira polaroide
  (o LCP) é pedida já no HTML.
- **Galerias**: antes a grade baixava as **fotos originais** (2,4 a 3,9 MB cada), porque o manifesto de derivados
  do servidor de mídia não pode ser lido pelo navegador (falta `Access-Control-Allow-Origin`). Agora os derivados
  WebP de 600 px entram no JSON no build. As dimensões reais evitam saltos de layout.
- **SEO**: meta description, Open Graph/Twitter, `theme-color`, manifest, título por rota e `robots.txt`
  (antes o fallback SPA devolvia HTML para `/robots.txt`).
- **CLS da galeria**: o rodapé subia enquanto a galeria carregava (CLS 0,33 numa medição intermediária); o
  conteúdo principal agora reserva a altura da tela.

### Onde a meta não foi atingida, e por quê

O **LCP de 2,6 a 3,1 s** na Home e de 2,8 a 3,4 s nas galerias fica um pouco acima de 2,5 s na simulação de celular
lento. O motivo é estrutural: o site é renderizado no navegador (SPA), então o maior elemento só aparece depois de
baixar e executar ~69 KB de JS sob CPU 4× mais lenta. Nas galerias, o LCP é a primeira foto, que ainda depende do
JSON da página e do servidor de mídia externo.

Próximo passo, se quiser fechar a meta: **pré-renderizar o HTML** da Home e do topo das galerias no build
(por exemplo com `react-dom/server` num passo depois do `vite build`). Isso não exige servidor Node em produção;
o nginx continua servindo arquivos estáticos.

## Verificações

- `npm test`: 27 testes passando (dados, URL, datas, agrupamento, pipeline de mídia).
- `npm run lint`: sem erros. `npm run build`: ok. `docker build .`: ok.
- Navegação conferida em 1440 px e 360 px, tema claro e escuro: filtrar categoria → rolar → abrir foto →
  recarregar → voltar mantém o estado (`?categoria=`, `?pagina=`, `?foto=`).

## Pendências fora do front

- **CORS no servidor de mídia**: `deploy/swarm/media-nginx.conf` declara `Access-Control-Allow-Origin *`, mas a
  resposta real de `galeria.portalmantec.com.br` não traz o cabeçalho. Enquanto isso, rode `npm run media:manifest`
  e `npm run build` para publicar derivados novos.
- **Miniaturas giradas**: algumas miniaturas geradas no servidor aparecem deitadas (orientação EXIF de fotos
  Android). Isso é da pipeline de mídia, não do site.
- **Vídeos sem capa**: o servidor não tem miniatura para os vídeos; a grade mostra um quadro com ícone de play
  e, no desktop, uma prévia ao passar o mouse.

## Capturas

| Desktop | Celular (360 px) |
| --- | --- |
| ![Home, tema claro](capturas/home-desktop.jpg) | ![Home, tema claro](capturas/home-celular.jpg) |
| ![Home, tema escuro](capturas/home-desktop-escuro.jpg) | ![Home, tema escuro](capturas/home-celular-escuro.jpg) |
| ![Boston](capturas/boston-desktop.jpg) | ![Boston, tema escuro](capturas/boston-celular-escuro.jpg) |
| ![New York, Central Park, tema escuro](capturas/newyork-desktop-escuro.jpg) | ![Visualizador de fotos](capturas/lightbox-celular-escuro.jpg) |
| | ![De volta ao Brasil](capturas/retorno-celular.jpg) |
