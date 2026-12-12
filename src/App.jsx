import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import PageLoading from './components/PageLoading'

// A Home é leve e vai no pacote inicial; as galerias e a 404 carregam sob demanda.
const Boston = lazy(() => import('./pages/Boston'))
const NewYork = lazy(() => import('./pages/NewYork'))
const Retorno = lazy(() => import('./pages/Retorno'))
const NotFound = lazy(() => import('./pages/NotFound'))

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="boston" element={<Lazy page={Boston} />} />
        <Route path="newyork" element={<Lazy page={NewYork} />} />
        <Route path="retorno" element={<Lazy page={Retorno} />} />
        <Route path="*" element={<Lazy page={NotFound} />} />
      </Route>
    </Routes>
  )
}

function Lazy({ page: Page }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Page />
    </Suspense>
  )
}
