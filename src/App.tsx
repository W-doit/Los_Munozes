import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { FamilyProvider } from './context/FamilyContext'
import { SessionProvider } from './context/SessionContext'
import { AdminPage } from './pages/AdminPage'
import { PersonPage } from './pages/PersonPage'
import { TreePage } from './pages/TreePage'

export default function App() {
  return (
    <SessionProvider>
      <FamilyProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<TreePage />} />
            <Route path="/persona/:id" element={<PersonPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </FamilyProvider>
    </SessionProvider>
  )
}
