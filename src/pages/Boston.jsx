import Gallery from '../components/gallery/Gallery'
import { CITIES } from '../data/cities'

const CITY = CITIES.find((city) => city.slug === 'boston')

export default function Boston() {
  return <Gallery city={CITY} />
}
