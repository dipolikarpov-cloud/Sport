import Page from '../components/Page'
import EmptyState from '../components/EmptyState'

export default function ProfileScreen() {
  return (
    <Page title="Профиль">
      <EmptyState
        title="Данные о себе"
        description="Здесь появятся имя, вес, рост и настройки синхронизации."
      />
    </Page>
  )
}
