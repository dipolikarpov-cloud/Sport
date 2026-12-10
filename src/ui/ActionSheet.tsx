import styles from './ActionSheet.module.css'

export interface SheetAction {
  label: string
  danger?: boolean
  onSelect: () => void
}

// Меню снизу экрана: «Изменить», «Удалить» и т. п. Тап по фону — закрыть.
export default function ActionSheet({
  title,
  actions,
  onClose,
}: {
  title?: string
  actions: SheetAction[]
  onClose: () => void
}) {
  return (
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <div
        className={styles.sheet}
        role="menu"
        aria-label={title ?? 'Действия'}
        onClick={(e) => e.stopPropagation()}
      >
        {title && <div className={styles.title}>{title}</div>}
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            role="menuitem"
            className={a.danger ? `${styles.item} ${styles.danger}` : styles.item}
            onClick={() => {
              onClose()
              a.onSelect()
            }}
          >
            {a.label}
          </button>
        ))}
        <button type="button" className={`${styles.item} ${styles.cancel}`} onClick={onClose}>
          Отмена
        </button>
      </div>
    </div>
  )
}
