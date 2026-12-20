import { Children, isValidElement, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { ArrowDownRight, ArrowUpRight, ChevronsUpDown, LoaderCircle, Minus, Search } from 'lucide-react'
import { createPortal } from 'react-dom'
import { classNames, initials } from '../lib/format'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold' | 'soft'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  iconRight?: ReactNode
  block?: boolean
  loading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  block = false,
  loading = false,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps): ReactNode {
  return (
    <button
      type={type}
      className={classNames('btn', `btn--${variant}`, `btn--${size}`, block && 'btn--block', className)}
      {...rest}
      disabled={rest.disabled || loading}
    >
      {loading ? <span className="btn__icon btn__spinner"><LoaderCircle size={15} /></span> : icon ? <span className="btn__icon">{icon}</span> : null}
      {children ? <span className="btn__label">{children}</span> : null}
      {iconRight ? <span className="btn__icon">{iconRight}</span> : null}
    </button>
  )
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }): ReactNode {
  return (
    <button
      type="button"
      className={classNames('icon-btn', className)}
      aria-label={label}
      title={label}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Card({
  children,
  className,
  padded = true,
}: {
  children: ReactNode
  className?: string
  padded?: boolean
}): ReactNode {
  return <div className={classNames('card', padded && 'card--padded', className)}>{children}</div>
}

export type BadgeTone = 'emerald' | 'red' | 'amber' | 'blue' | 'neutral' | 'gold' | 'violet'

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
  className,
}: {
  children: ReactNode
  tone?: BadgeTone
  dot?: boolean
  className?: string
}): ReactNode {
  return (
    <span className={classNames('badge', `badge--${tone}`, className)}>
      {dot ? <span className="badge__dot" /> : null}
      {children}
    </span>
  )
}

const AVATAR_GRADIENTS = 6

export function Avatar({
  name,
  size = 'md',
  className,
  image,
}: {
  name: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  className?: string
  image?: string
}): ReactNode {
  const hash = Array.from(name).reduce((total, char) => total + char.charCodeAt(0), 0)
  const variant = hash % AVATAR_GRADIENTS
  return (
    <span
      className={classNames('avatar', `avatar--${size}`, `avatar--tone-${variant}`, className)}
      aria-hidden="true"
      style={image ? { backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center', color: 'transparent' } : undefined}
    >
      {image ? '' : initials(name)}
    </span>
  )
}

export function Field({
  label,
  hint,
  error,
  required,
  htmlFor,
  children,
  className,
}: {
  label?: string
  hint?: string
  error?: string
  required?: boolean
  htmlFor?: string
  children: ReactNode
  className?: string
}): ReactNode {
  return (
    <div className={classNames('field', error && 'field--error', className)}>
      {label ? (
        <label className="field__label" htmlFor={htmlFor}>
          {label}
          {required ? <span className="field__required">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? <span className="field__error">{error}</span> : null}
      {!error && hint ? <span className="field__hint">{hint}</span> : null}
    </div>
  )
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>): ReactNode {
  return <input className={classNames('input', className)} {...rest} />
}

export function Select({
  className,
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  name,
  required,
  id,
}: SelectHTMLAttributes<HTMLSelectElement>): ReactNode {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const options = Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return []
    if (child.type === 'optgroup') {
      const group = child.props as { label?: string; children?: ReactNode }
      return Children.toArray(group.children).flatMap((nested) => {
        if (!isValidElement(nested) || nested.type !== 'option') return []
        const option = nested.props as { value?: string; label?: string; children?: ReactNode; disabled?: boolean }
        return [{ value: String(option.value ?? option.children ?? ''), label: option.label ?? String(option.children ?? ''), disabled: option.disabled, group: group.label }]
      })
    }
    if (child.type !== 'option') return []
    const option = child.props as { value?: string; label?: string; children?: ReactNode; disabled?: boolean }
    return [{ value: String(option.value ?? option.children ?? ''), label: option.label ?? String(option.children ?? ''), disabled: option.disabled }]
  })
  const [internalValue, setInternalValue] = useState(String(defaultValue ?? options.find((option) => !option.disabled)?.value ?? ''))
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({})
  const selectedValue = String(value ?? internalValue)
  const selected = options.find((option) => option.value === selectedValue)
  useEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const below = window.innerHeight - rect.bottom - 12
      const above = rect.top - 12
      const placeAbove = below < 190 && above > below
      const maxHeight = Math.max(120, Math.min(260, (placeAbove ? above : below) - 8))
      setMenuStyle({
        position: 'fixed',
        left: rect.left,
        width: rect.width,
        maxHeight,
        ...(placeAbove ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
        zIndex: 10000,
      })
    }
    const close = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return
      if ((event.target as Element)?.closest?.('.fay-select__menu')) return
      setOpen(false)
    }
    updatePosition()
    document.addEventListener('mousedown', close)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      document.removeEventListener('mousedown', close)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])
  const choose = (nextValue: string) => {
    if (value === undefined) setInternalValue(nextValue)
    onChange?.({ target: { value: nextValue }, currentTarget: { value: nextValue } } as React.ChangeEvent<HTMLSelectElement>)
    setOpen(false)
  }
  return (
    <div ref={rootRef} className={classNames('fay-select', className)} data-disabled={disabled || undefined}>
      <select
        id={selectId}
        name={name}
        required={required}
        value={selectedValue}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className="fay-select__native"
        onChange={onChange}
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <button
        ref={triggerRef}
        type="button"
        className="fay-select__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={selectId + '-listbox'}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={!selected ? 'fay-select__placeholder' : ''}>{selected?.label ?? 'Selecione...'}</span>
        <ChevronsUpDown className="fay-select__chevron" size={17} strokeWidth={2} aria-hidden="true" />
      </button>
      {open ? createPortal(
        <div id={selectId + '-listbox'} style={menuStyle} className="fay-select__menu" role="listbox">
          {options.map((option) => (
            <button
              type="button"
              key={option.value}
              role="option"
              aria-selected={option.value === selectedValue}
              disabled={option.disabled}
              className={classNames('fay-select__option', option.value === selectedValue && 'is-selected')}
              onClick={() => choose(option.value)}
            >
              {option.label}
              {option.value === selectedValue ? <span className="fay-select__check">✓</span> : null}
            </button>
          ))}
        </div>,
        document.body
      ) : null}
      {required ? <input className="fay-select__required" tabIndex={-1} required value={selectedValue} onChange={() => undefined} aria-hidden="true" /> : null}
    </div>
  )
}

export function Textarea({
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>): ReactNode {
  return <textarea className={classNames('input', 'textarea', className)} {...rest} />
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Buscar...',
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}): ReactNode {
  const id = useId()
  return (
    <div className={classNames('search-input', className)}>
      <Search size={16} aria-hidden="true" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {value ? (
        <button type="button" className="search-input__clear" onClick={() => onChange('')} aria-label="Limpar busca">
          ×
        </button>
      ) : null}
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
}): ReactNode {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={classNames('toggle', checked && 'toggle--on')}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle__thumb" />
    </button>
  )
}

export function Progress({
  value,
  tone = 'emerald',
}: {
  value: number
  tone?: 'emerald' | 'gold' | 'red' | 'blue'
}): ReactNode {
  const safe = Math.max(0, Math.min(100, value))
  return (
    <div
      className={classNames('progress', `progress--${tone}`)}
      role="progressbar"
      aria-valuenow={Math.round(safe)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span className="progress__bar" style={{ width: `${safe}%` }} />
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}): ReactNode {
  return (
    <div className="empty-state">
      <div className="empty-state__icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action ? <div className="empty-state__action">{action}</div> : null}
    </div>
  )
}

function Sparkline({ values, tone }: { values: number[]; tone: 'emerald' | 'red' | 'gold' | 'blue' | 'violet' }): ReactNode {
  if (!values.length) return null
  const width = 96
  const height = 30
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = max - min || 1
  const points = values
    .map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * width
      const y = height - 3 - ((value - min) / spread) * (height - 6)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <svg className={classNames('sparkline', `sparkline--${tone}`)} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline points={points} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function StatCard({
  label,
  value,
  icon,
  tone = 'emerald',
  hint,
  trend,
  spark,
}: {
  label: string
  value: string
  icon: ReactNode
  tone?: 'emerald' | 'red' | 'gold' | 'blue' | 'violet'
  hint?: string
  trend?: { value: number; label?: string }
  spark?: number[]
}): ReactNode {
  const positive = (trend?.value ?? 0) >= 0
  return (
    <div className={classNames('stat-card', `stat-card--${tone}`)}>
      <div className="stat-card__head">
        <span className="stat-card__label">{label}</span>
        <span className="stat-card__icon">{icon}</span>
      </div>
      <strong className="stat-card__value">{value}</strong>
      <div className="stat-card__foot">
        <div className="stat-card__meta">
          {trend ? (
            <span className={classNames('trend', positive ? 'trend--up' : 'trend--down')}>
              {trend.value === 0 ? <Minus size={12} /> : positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(trend.value).toFixed(1).replace('.', ',')}%
            </span>
          ) : null}
          {hint ? <span className="stat-card__hint">{hint}</span> : null}
        </div>
        {spark ? <Sparkline values={spark} tone={tone} /> : null}
      </div>
    </div>
  )
}

export function PageTitle({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  actions?: ReactNode
}): ReactNode {
  return (
    <header className="page-title">
      <div>
        {eyebrow ? <span className="page-title__eyebrow">{eyebrow}</span> : null}
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-title__actions">{actions}</div> : null}
    </header>
  )
}

export function CardHeading({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}): ReactNode {
  return (
    <div className="card-heading">
      <div>
        <h2>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {action ? <div className="card-heading__action">{action}</div> : null}
    </div>
  )
}

export function InfoBanner({
  icon,
  title,
  children,
  action,
  tone = 'emerald',
}: {
  icon: ReactNode
  title: string
  children: ReactNode
  action?: ReactNode
  tone?: 'emerald' | 'gold' | 'red' | 'blue'
}): ReactNode {
  return (
    <div className={classNames('info-banner', `info-banner--${tone}`)}>
      <span className="info-banner__icon">{icon}</span>
      <div className="info-banner__content">
        <strong>{title}</strong>
        <span>{children}</span>
      </div>
      {action ? <div className="info-banner__action">{action}</div> : null}
    </div>
  )
}
