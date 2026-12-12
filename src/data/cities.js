// Metadados fixos de cada galeria. Os números (fotos, vídeos, período) vêm de summary.json,
// gerado pelo build-gallery-data.cjs.
export const CITIES = [
  {
    slug: 'boston',
    path: '/boston',
    name: 'Boston',
    kicker: 'Massachusetts · Estados Unidos',
    subtitle: 'Uma seleção de fotos e vídeos tirados durante meu período na cidade.',
    teaser: 'Galeria de fotos capturando a essência acadêmica e histórica da cidade.',
    description:
      'Fotos e vídeos do intercâmbio em Boston: EC College, Harvard, MIT, Freedom Trail e as ruas de tijolos da cidade.',
    dataUrl: '/data/boston/index.json',
    selo: 'boston',
  },
  {
    slug: 'newyork',
    path: '/newyork',
    name: 'New York',
    kicker: 'Nova York · Estados Unidos',
    subtitle: 'Imagens da cidade que nunca dorme: ritmo, arte e arranha-céus.',
    teaser: 'Imagens da cidade que nunca dorme: ritmo, arte e arranha-céus.',
    description:
      'Fotos e vídeos de New York: Estátua da Liberdade, Times Square, Central Park, Empire State Building e a ponte do Brooklyn.',
    dataUrl: '/data/newyork/index.json',
    selo: 'newyork',
  },
  {
    slug: 'retorno',
    path: '/retorno',
    name: 'De volta ao Brasil',
    kicker: 'O caminho de casa',
    subtitle: 'Uma seleção de fotos e vídeos tirados durante meu retorno ao Brasil.',
    teaser: 'A viagem de volta e o reencontro com quem ficou esperando.',
    description: 'Fotos e vídeos da viagem de volta ao Brasil depois do intercâmbio.',
    dataUrl: '/data/retorno/index.json',
    selo: null,
  },
]

export function cityFromPath(pathname) {
  return CITIES.find((city) => pathname === city.path || pathname.startsWith(`${city.path}/`)) || null
}
