import { AmbientBackground } from './components/AmbientBackground'
import { DashboardPage } from './pages/DashboardPage'

function App() {
  return (
    <div className="relative flex h-full min-h-screen flex-col">
      <AmbientBackground />
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <DashboardPage />
      </div>
    </div>
  )
}

export default App
