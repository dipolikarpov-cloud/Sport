import Page from '../components/Page'
import EmptyState from '../components/EmptyState'
import programs from '../content/programs.json'

export default function ProgramsScreen() {
  const hasPrograms = programs.programs.length > 0

  return (
    <Page title="Программы">
      {hasPrograms ? (
        <EmptyState title="Программы" description="Список программ появится на следующих этапах." />
      ) : (
        <EmptyState
          title="Готовых программ пока нет"
          description="Каталог пуст — это нормально. Создайте свою программу."
        />
      )}
    </Page>
  )
}
