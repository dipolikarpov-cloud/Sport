import type { ButtonHTMLAttributes } from 'react'
import styles from './Button.module.css'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger'
  full?: boolean
}

export default function Button({
  variant = 'primary',
  full = false,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const cls = [styles.button, styles[variant], full ? styles.full : '', className ?? '']
    .filter(Boolean)
    .join(' ')
  return <button className={cls} type={type} {...rest} />
}
