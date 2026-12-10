import Page from '../components/Page'
import EmptyState from '../components/EmptyState'
import exercises from '../content/exercises.json'

export default function WorkoutScreen() {
  const hasExercises = exercises.exercises.length > 0

  return (
    <Page title="Тренировка">
      {hasExercises ? (
        <EmptyState
          title="Тренировка"
          description="Каталог упражнений загружен. Счётчик тренировки появится на этапе 3."
        />
      ) : (
        <EmptyState
          title="Нет активной тренировки"
          description="Выберите программу или начните свободную тренировку. Каталог упражнений пока пуст — это нормально."
        />
      )}
    </Page>
  )
}
