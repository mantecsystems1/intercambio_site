import Gallery from '../components/gallery/Gallery'
import { CITIES } from '../data/cities'

const CITY = CITIES.find((city) => city.slug === 'newyork')

export default function NewYork() {
  return <Gallery city={CITY} />
}
