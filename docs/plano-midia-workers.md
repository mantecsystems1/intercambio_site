# Plano de mídia — Intercâmbio

## Fase 1 — Inventário e compatibilidade (implementada)

- Catálogos paginados: 5.649 registros, incluindo vídeos.
- Inventário real encontrou 4.072 fotos JPG/PNG/WebP no volume do servidor.
- O worker antigo não corrigia EXIF nem limitava memória ao decodificar.
- Nova capacidade `image.optimize.v1` separa aparelhos compatíveis dos antigos.

## Fase 2 — Otimização Android (implementada e validada no Mi A3)

- Worker 1.0.27 / código 28.
- Leitura de dimensões antes de decodificar e redução por amostragem.
- Orientações EXIF 1–8, incluindo espelhamento.
- Proporções preservadas; largura até 1.920 px; altura até 4.096 px; sem ampliação.
- JPG e WebP; remoção de metadados da imagem derivada pela recodificação.
- Limites: 64 MB por download e 150 MP por imagem.
- Falhas informadas ao Control Plane; SHA-256 no resultado.
- 14 testes de geometria; compilação Release ARM/ARM64 e assinatura verificadas.
- Atualização instalada no Mi A3 por USB, preservando o registro. Duas fotos reais
  com EXIF 6 passaram: JPG de 4.032 × 3.024 para 600 × 800 (42.478 bytes), e
  WebP de 5.712 × 4.284 para 1.920 × 2.560 (1.248.860 bytes). Saídas conferidas
  visualmente. As demais orientações têm testes de geometria, sem validação visual física individual.

## Fase 3 — Orquestração (implementada)

- Serviço único no Swarm, sem portas públicas; chave via Docker secret.
- Inspeciona novos arquivos e alterações a cada cinco minutos.
- Quatro jobs simultâneos no máximo, prioridade 4.
- Espera worker Android 1.0.27+ online antes de criar jobs.
- Estado persistente, retomada após reinício e conciliação de POST sem resposta.
- Cancelamento confirmado de jobs presos e URL nova em cada tentativa.
- Três tentativas; erros permanentes permanecem registrados para inspeção.
- Download limitado, validação de formato/dimensões/checksum, gravação atômica.
- O servidor lê cabeçalhos JPEG sem decodificar pixels e publica os arquivos;
  a transformação dos pixels é Android. Inventário completo validado com limite de 256 MB.
- Os scripts manuais antigos permanecem apenas para diagnóstico de jobs antigos.

## Fase 4 — Entrega da galeria (implementada)

- Manifesto público contém somente URLs de derivados concluídos.
- Versões com nome baseado na origem/tamanho/data/receita não sobrescrevem originais.
- O navegador adota novos derivados sem reconstruir o frontend.
- WebP → JPG otimizado → original, com falha final controlada.
- Imagem média no lightbox, opção para abrir original e estado reiniciado ao navegar.
- Timeout/cancelamento dos catálogos; prefetch desativado em economia de dados/2G.
- Configuração e manifesto revalidam; arquivos versionados usam cache longo.
- Nginx sem listagem de diretórios, com nosniff e suporte nativo a Range para vídeos.

## Fase 5 — Operação e validação

- Testes automatizados do pipeline e frontend, build local e Docker.
- Publicar frontend, configuração de mídia, serviço de orquestração e APK.
- Mi A3 atualizado e validado com foto de alta resolução e EXIF. O acervo será
  processado gradualmente: 4.072 fontes e 16.288 derivados previstos.
- Não confundir serviço instalado com acervo inteiro já otimizado.

## Fora do escopo desta entrega

- Transcodificação de vídeos: originais e prévias existentes continuam funcionando.
- HEIC/AVIF: exigem detecção de codec por aparelho; não são enviados a workers
  sem capacidade específica. Fotos JPG provenientes do iPhone são suportadas.
- Instalação silenciosa de APK: depende de MDM/device owner; Android comum pede confirmação.
- Compatibilidade TLS de navegadores Android antigos é separada do site e não foi
  alterada na Cloudflare.
- Novas fotos no volume ganham derivados automaticamente; adicionar novos registros
  ao catálogo da galeria ainda usa o processo existente de catalogação e build.
- Derivados antigos não são apagados automaticamente, evitando remover arquivos
  ainda referenciados em páginas com cache. Limpeza deve ser uma operação separada.
