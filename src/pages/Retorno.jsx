import Gallery from '../components/gallery/Gallery'
import { CITIES } from '../data/cities'

const CITY = CITIES.find((city) => city.slug === 'retorno')

export default function Retorno() {
  return <Gallery city={CITY} />
}
