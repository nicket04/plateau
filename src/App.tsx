import { useState } from 'react'
import { TabBar, type Tab } from './TabBar'
import { MoreScreen, type MoreView } from './screens/more/MoreScreen'
import { ExercisesScreen } from './screens/ExercisesScreen'
import { TrainingScreen } from './screens/training/TrainingScreen'
import { HistoryScreen } from './screens/history/HistoryScreen'

export default function App() {
  const [tab, setTabState] = useState<Tab>('training')
  // Mit welcher Ansicht der Mehr-Tab startet (Backup-Hinweis springt direkt zum Backup).
  const [moreStart, setMoreStart] = useState<MoreView>('menu')

  function setTab(t: Tab) {
    setMoreStart('menu')
    setTabState(t)
    window.scrollTo(0, 0)
  }

  function openBackup() {
    setMoreStart('backup')
    setTabState('more')
    window.scrollTo(0, 0)
  }

  return (
    <div className="app">
      {tab === 'training' && <TrainingScreen onOpenBackup={openBackup} />}
      {tab === 'history' && <HistoryScreen />}
      {tab === 'exercises' && <ExercisesScreen />}
      {tab === 'more' && <MoreScreen initialView={moreStart} />}
      <TabBar active={tab} onChange={setTab} />
    </div>
  )
}
