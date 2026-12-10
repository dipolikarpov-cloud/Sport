import Page from '../components/Page'
import EmptyState from '../components/EmptyState'
import muscleGroups from '../content/muscle-groups.json'

export default function BodyScreen() {
  const groupCount = muscleGroups.muscleGroups.length

  return (
    <Page title="Тело">
      <EmptyState
        title="Интерактивная анатомия"
        description={`Здесь появится интерактивная схема тела: тап по мышце — список упражнений. Справочник уже содержит ${groupCount} групп мышц.`}
      />
    </Page>
  )
}
