# Mídia rápida e workers Android

## Automação de produção (2026-09-12)

O fluxo recomendado agora é `scripts/media-pipeline.cjs`, executado pelo serviço
`intercambio_media_media-pipeline` no Swarm. Consulte o plano completo e os limites
em [docs/plano-midia-workers.md](docs/plano-midia-workers.md).

- Worker mínimo: **1.0.27**, com capacidade `image.optimize.v1`.
- Descobre fotos novas/alteradas a cada cinco minutos; gera JPG e WebP em dois tamanhos.
- No máximo quatro jobs ativos; espera aparelhos atualizados online.
- Retoma o estado persistido e publica somente arquivos validados, sem substituir originais.
- Manifesto `https://galeria.portalmantec.com.br/derivatives-manifest.json` permite
  ao frontend usar resultados concluídos sem precisar publicar outra versão do site.
- A chave fica no Docker secret; URLs temporárias não são armazenadas no estado público.

Exemplo local (PowerShell, use uma pasta que contenha os originais):

```powershell
$env:MANTEC_COMPUTE_API_KEY_FILE = 'C:\caminho-seguro\compute-key.txt'
npm run compute:media:run -- --media-path 'D:\Fotos' --once
npm run compute:media:status
```

Produção:

```sh
MEDIA_PIPELINE_IMAGE=mantec/intercambio-media-pipeline:20260912.2 \
  docker stack deploy --resolve-image never -c deploy/swarm/media-pipeline.yml intercambio_media
docker service logs --tail 20 intercambio_media_media-pipeline
```

O diretório `/mnt/galeria-docker/pipeline-state` deve existir com acesso restrito,
fora da raiz pública de mídia. O serviço é fixado no nó `mantec`, onde os arquivos
existem, e mantém uma única réplica com atualização `stop-first`. Não execute dois
orquestradores em containers independentes usando o mesmo estado.

Os comandos manuais abaixo são mantidos para compatibilidade e diagnóstico dos
relatórios antigos; não são o fluxo automático de produção.

O site usa três níveis de imagem:

- original: mantém o arquivo completo para download/zoom máximo;
- `medium`: imagem para abrir no lightbox, limitada a 1920 px de largura;
- `thumbnails`: imagem leve para a grade da galeria, 600 x 450.

O carregamento no React usa miniaturas na grade, imagem média no lightbox e WebP confirmado pelo manifesto. Em caso de erro, o componente tenta JPG otimizado antes do original.

## Gerar versões otimizadas no servidor/local

```bash
npm run media:derivatives
npm run build:data
npm run build
```

Por padrão o script gera JPG e WebP. Para também gerar AVIF, use:

```bash
MEDIA_DERIVATIVE_AVIF=1 npm run media:derivatives
```

## Usar os workers Android pelo Mantec Compute

Os workers Android já suportam jobs básicos de imagem:

- `image.thumbnail`;
- `image.resize`;
- `image.convert`.

Este projeto ganhou um script que cria jobs desses tipos no Control Plane. Para cada imagem selecionada, ele cria:

1. um job `image.thumbnail` para gerar a miniatura;
2. um job `image.resize` para gerar a versão média.

As saídas são enviadas para artefatos do Mantec Compute via URL temporária de upload. Isso permite validar o processamento nos celulares sem forçar o servidor principal a fazer o trabalho pesado.

Simulação, sem criar jobs reais:

```bash
npm run compute:media:jobs -- --dry-run --limit 5
```

Criando jobs reais:

```bash
MANTEC_COMPUTE_API_KEY="sua-chave" npm run compute:media:jobs -- --limit 20
```

O script tenta usar a pasta original configurada em `server-config.json`. Se ela não existir nesta máquina, ele usa os catálogos `data-source/*.json` e as URLs públicas já conhecidas.

Exemplo de payload enviado ao worker:

```json
{
  "jobType": "image.resize",
  "payload": {
    "parameters": {
      "inputUrl": "https://galeria.portalmantec.com.br/Boston/Começo/foto.jpg",
      "outputUrl": "https://minio.../upload-temporario",
      "width": 1920,
      "quality": 88,
      "format": "jpeg",
      "sourcePath": "Boston/Começo/foto.jpg",
      "outputArtifactId": "...",
      "project": "intercambio-site"
    }
  }
}
```

## Publicar os resultados processados

Depois que os jobs terminarem no Compute, use o relatório gerado pelo comando anterior para publicar os arquivos nas pastas públicas da galeria:

```bash
MANTEC_COMPUTE_API_KEY="sua-chave" npm run compute:media:promote -- --report tmp/compute-media-jobs-AAAA-MM-DD.json
```

O promotor:

1. lê o relatório de jobs;
2. consulta o status de cada job no Compute;
3. baixa o artefato quando o job estiver `Succeeded`;
4. grava o arquivo no destino correto dentro da pasta de mídia:
   - `thumbnails/...`;
   - `medium/...`.


Para validar apenas os caminhos de destino de um relatório, sem consultar o Compute:

```bash
npm run compute:media:promote -- --offline-plan --report tmp/compute-media-jobs-AAAA-MM-DD.json
```
Para conferir sem gravar arquivos:

```bash
MANTEC_COMPUTE_API_KEY="sua-chave" npm run compute:media:promote -- --dry-run --report tmp/compute-media-jobs-AAAA-MM-DD.json
```

Se algum job ainda estiver em fila ou processando, ele fica marcado como pendente no relatório `.promote.json`. Basta rodar o comando novamente depois.

## Fluxo completo recomendado

```bash
npm run compute:media:jobs -- --limit 20
npm run compute:media:promote -- --report tmp/compute-media-jobs-AAAA-MM-DD.json
npm run build:data
npm run build
```

Esse fluxo permite que os celulares processem imagens pesadas e que o site passe a servir versões menores e mais rápidas.

