import { Navigate, Route, Routes } from 'react-router-dom'
import InteractionGraphPage from './pages/InteractionGraphPage/InteractionGraphPage.jsx'

// Register new pages here.
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<InteractionGraphPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
