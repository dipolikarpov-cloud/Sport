import Page from '../components/Page'
import EmptyState from '../components/EmptyState'
import nutritionConfig from '../content/nutrition-config.json'

export default function NutritionScreen() {
  const hasConfig = Object.keys(nutritionConfig.activityFactors).length > 0

  return (
    <Page title="Питание">
      {hasConfig ? (
        <EmptyState
          title="Дневник пуст"
          description="Добавьте первый приём пищи — сводка калорий и БЖУ появится здесь."
        />
      ) : (
        <EmptyState title="Питание" description="Настройки расчёта нормы пока недоступны." />
      )}
    </Page>
  )
}
