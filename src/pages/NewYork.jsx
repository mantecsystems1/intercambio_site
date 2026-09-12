import Gallery from '../components/Gallery'

export default function NewYork() {
  return (
    <Gallery
      dataUrl="/data/newyork/index.json"
      title="New York"
      subtitle="Momentos marcantes na cidade que nunca dorme."
      pageTitle="Intercâmbio | New York"
      showCategories
    />
  )
}
