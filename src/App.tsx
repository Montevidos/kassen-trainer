import { useEffect, useState } from 'react'
import type { ForcedScenario } from './engine/customer'
import { Home } from './screens/Home'
import { ShiftScreen } from './screens/ShiftScreen'
import { ChangeDrill } from './screens/ChangeDrill'
import { NumbersDrill } from './screens/NumbersDrill'
import { PhrasesDrill } from './screens/PhrasesDrill'
import { Situations, SITUATIONS } from './screens/Situations'
import { CheatSheet } from './screens/CheatSheet'
import { Stats } from './screens/Stats'
import { SettingsScreen } from './screens/SettingsScreen'

export type Route =
  | { name: 'home' } | { name: 'shift' } | { name: 'change' } | { name: 'numbers' } | { name: 'phrases' }
  | { name: 'situations' } | { name: 'situation'; id: ForcedScenario } | { name: 'cheat' } | { name: 'stats' } | { name: 'settings' }

function parse(hash: string): Route {
  const [name, id] = hash.replace(/^#\/?/, '').split('/')
  if (name === 'situation' && id) return { name: 'situation', id: id as ForcedScenario }
  if (['shift', 'change', 'numbers', 'phrases', 'situations', 'cheat', 'stats', 'settings'].includes(name)) return { name } as Route
  return { name: 'home' }
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parse(location.hash))
  useEffect(() => {
    const on = () => { setRoute(parse(location.hash)); window.scrollTo({ top: 0 }) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = (r: Route) => { location.hash = r.name === 'situation' ? `/situation/${r.id}` : r.name === 'home' ? '' : `/${r.name}` }
  const back = () => (history.length > 1 ? history.back() : go({ name: 'home' }))

  switch (route.name) {
    case 'shift': return <ShiftScreen onBack={back} />
    case 'change': return <ChangeDrill onBack={back} />
    case 'numbers': return <NumbersDrill onBack={back} />
    case 'phrases': return <PhrasesDrill onBack={back} />
    case 'situations': return <Situations onBack={back} onPick={(id) => go({ name: 'situation', id })} />
    case 'situation': {
      const s = SITUATIONS.find((x) => x.id === route.id)
      return <ShiftScreen key={route.id} onBack={back} forced={route.id} count={1} title={s?.title ?? 'Ситуация'} />
    }
    case 'cheat': return <CheatSheet onBack={back} />
    case 'stats': return <Stats onBack={back} />
    case 'settings': return <SettingsScreen onBack={back} />
    default: return <Home go={go} />
  }
}
