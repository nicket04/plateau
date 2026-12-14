import { useState } from 'react'
import { TabBar, type Tab } from './TabBar'
import { MoreScreen } from './screens/more/MoreScreen'
import { ExercisesScreen } from './screens/ExercisesScreen'
import { TrainingScreen } from './screens/training/TrainingScreen'
import { HistoryScreen } from './screens/history/HistoryScreen'

export default function App() {
  const [tab, setTabState] = useState<Tab>('training')

  function setTab(t: Tab) {
    setTabState(t)
    window.scrollTo(0, 0)
  }

  return (
    <div className="app">
      {tab === 'training' && <TrainingScreen />}
      {tab === 'history' && <HistoryScreen />}
      {tab === 'exercises' && <ExercisesScreen />}
      {tab === 'more' && <MoreScreen />}
      <TabBar active={tab} onChange={setTab} />
    </div>
  )
}
