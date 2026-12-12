import Picture from './Picture'
import './Selo.css'

const ALT = { boston: 'Ilustração de Boston', newyork: 'Ilustração de New York' }

/** Ilustração da cidade como um "selo" colado no diário. */
export default function Selo({ city, className = '', sizes = '(max-width: 600px) 84px, 190px' }) {
  if (!ALT[city]) return null
  return <Picture name={`selo-${city}`} alt={ALT[city]} sizes={sizes} className={`selo ${className}`} />
}
