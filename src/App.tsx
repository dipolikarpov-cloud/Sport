import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db/db'
import { getActiveWorkout } from './db/repos/workoutsRepo'
import { formatDurationSec, formatRestSec, latestRest, restRemainingSec } from './domain/workouts'
import { useNow } from './hooks/useNow'
import { initSync } from './sync/controller'
import Onboarding from './features/onboarding/Onboarding'
import BodyScreen from './screens/BodyScreen'
import WorkoutScreen from './screens/WorkoutScreen'
import ProgramsScreen from './screens/ProgramsScreen'
import NutritionScreen from './screens/NutritionScreen'
import ProfileScreen from './screens/ProfileScreen'
import StatsWorkoutScreen from './screens/StatsWorkoutScreen'
import StatsNutritionScreen from './screens/StatsNutritionScreen'
import StatsBodyScreen from './screens/StatsBodyScreen'
import styles from './App.module.css'

function BodyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="4.5" r="2.3" />
      <path d="M12 7v6.5" />
      <path d="M12 9.5 8.8 11.2" />
      <path d="M12 9.5l3.2 1.7" />
      <path d="M12 13.5l-2.3 6.3" />
      <path d="M12 13.5l2.3 6.3" />
    </svg>
  )
}

function DumbbellIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 9.5v5" />
      <path d="M6.5 7v10" />
      <path d="M17.5 7v10" />
      <path d="M20.5 9.5v5" />
      <path d="M6.5 12h11" />
    </svg>
  )
}

function ListIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M9 6h11" />
      <path d="M9 12h11" />
      <path d="M9 18h11" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function PlateIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4" />
    </svg>
  )
}

function PersonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 20c.8-3.5 3.2-5.5 6.5-5.5s5.7 2 6.5 5.5" />
    </svg>
  )
}

interface TabItem {
  to: string
  label: string
  icon: ReactNode
}

// Порядок вкладок закреплён: «Тренировка» — вторая.
const TABS: TabItem[] = [
  { to: '/body', label: 'Тело', icon: <BodyIcon /> },
  { to: '/workout', label: 'Тренировка', icon: <DumbbellIcon /> },
  { to: '/programs', label: 'Программы', icon: <ListIcon /> },
  { to: '/nutrition', label: 'Питание', icon: <PlateIcon /> },
  { to: '/profile', label: 'Профиль', icon: <PersonIcon /> },
]

function TabBar() {
  return (
    <nav className={styles.tabbar} aria-label="Основные разделы">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab
          }
        >
          <span className={styles.tabIcon}>{tab.icon}</span>
          <span className={styles.tabLabel}>{tab.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

// Цвет раздела: каждая вкладка и её статистика имеют свой акцент (см. index.css).
function sectionOf(pathname: string): string {
  if (pathname.startsWith('/workout') || pathname.startsWith('/stats/workout')) return 'workout'
  if (pathname.startsWith('/programs')) return 'programs'
  if (pathname.startsWith('/nutrition') || pathname.startsWith('/stats/nutrition')) return 'nutrition'
  if (pathname.startsWith('/profile')) return 'profile'
  return 'body'
}

function ShellFrame() {
  const { pathname } = useLocation()
  return (
    <div className={styles.app} data-section={sectionOf(pathname)}>
      <div className={styles.content}>
        <Routes>
          <Route path="/" element={<Navigate to="/body" replace />} />
          <Route path="/body" element={<BodyScreen />} />
          <Route path="/workout" element={<WorkoutScreen />} />
          <Route path="/programs" element={<ProgramsScreen />} />
          <Route path="/nutrition" element={<NutritionScreen />} />
          <Route path="/profile" element={<ProfileScreen />} />
          <Route path="/stats/workout" element={<StatsWorkoutScreen />} />
          <Route path="/stats/nutrition" element={<StatsNutritionScreen />} />
          <Route path="/stats/body" element={<StatsBodyScreen />} />
          <Route path="*" element={<Navigate to="/body" replace />} />
        </Routes>
      </div>
      <WorkoutBanner />
      <TabBar />
    </div>
  )
}

function AppShell() {
  return (
    <HashRouter>
      <ShellFrame />
    </HashRouter>
  )
}

// Плашка «Тренировка идёт» над нижней панелью на всех вкладках.
function WorkoutBanner() {
  const navigate = useNavigate()
  const active = useLiveQuery(() => getActiveWorkout(), [])
  const now = useNow(!!active)

  if (!active) return null

  const total = formatDurationSec((now - Date.parse(active.startedAt)) / 1000)
  const latest = latestRest(active)
  const rest = latest ? restRemainingSec(latest.completedAt, latest.restSec, now) : null
  const restText =
    rest === null
      ? null
      : rest >= 0
        ? `отдых ${formatRestSec(rest)}`
        : `отдых +${formatRestSec(-rest)}`

  return (
    <button type="button" className={styles.banner} onClick={() => navigate('/workout')}>
      Тренировка идёт · {total}
      {restText ? ` · ${restText}` : ''}
    </button>
  )
}

export default function App() {
  // Фоновая синхронизация (debounce, online/visibility).
  useEffect(() => {
    initSync()
  }, [])

  // undefined — ещё читаем; null — нет профиля; объект — профиль есть.
  const profile = useLiveQuery(async () => (await db.profile.toCollection().first()) ?? null, [])

  if (profile === undefined) {
    return <div className={styles.loading}>Загрузка…</div>
  }
  if (profile === null) {
    return <Onboarding />
  }
  return <AppShell />
}
