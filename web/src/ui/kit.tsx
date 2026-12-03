import { type ButtonHTMLAttributes, type ReactNode, useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from './icons.tsx'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'plain' | 'quiet' | 'danger'
  icon?: IconName
  small?: boolean
  busy?: boolean
}

export function Button({ variant = 'plain', icon, small, busy, children, className, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`btn btn-${variant}${small ? ' btn-small' : ''}${children ? '' : ' btn-icon'} ${className ?? ''}`} disabled={disabled || busy} {...rest}>
      {busy ? <span className="spin" /> : icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

interface InputProps {
  value: string
  /** Called when the person has finished: on Enter or on leaving the box. */
  onCommit: (value: string) => void
  placeholder?: string
  type?: 'text' | 'number'
  multiline?: boolean
  autoFocus?: boolean
  className?: string
  inputMode?: 'text' | 'decimal' | 'numeric'
  ariaLabel?: string
}

/** A text box that saves by itself: no Save button anywhere in the app. */
export function Input({ value, onCommit, placeholder, type = 'text', multiline, autoFocus, className, inputMode, ariaLabel }: InputProps) {
  const [draft, setDraft] = useState(value)
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setDraft(value)
  }, [value])
  const commit = () => {
    if (draft !== value) onCommit(draft)
  }
  const shared = {
    value: draft,
    placeholder,
    autoFocus,
    'aria-label': ariaLabel,
    className: `input ${className ?? ''}`,
    onFocus: () => (focused.current = true),
    onBlur: () => {
      focused.current = false
      commit()
    },
  }
  if (multiline) return <textarea {...shared} rows={3} onChange={(e) => setDraft(e.target.value)} />
  return (
    <input
      {...shared}
      type={type}
      inputMode={inputMode}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setDraft(value)
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur())
        }
      }}
    />
  )
}

export function Segmented<T extends string | number>({ options, value, onChange, ariaLabel }: { options: { value: T; label: ReactNode; title?: string }[]; value: T; onChange: (value: T) => void; ariaLabel?: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={ariaLabel}>
      {options.map((o) => (
        <button type="button" key={String(o.value)} role="radio" aria-checked={o.value === value} title={o.title} data-on={o.value === value ? '' : undefined} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: ReactNode }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i />
      <span>{label}</span>
    </label>
  )
}

interface DialogProps {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** wide: a working surface (editor, picker). full: takes the whole window. */
  size?: 'small' | 'wide' | 'full'
}

export function Dialog({ title, onClose, children, footer, size = 'small' }: DialogProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog dialog-${size}`} role="dialog" aria-modal="true">
        <header className="dialog-head">
          <h2>{title}</h2>
          <Button variant="quiet" icon="close" onClick={onClose} aria-label="Close" />
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-foot">{footer}</footer>}
      </div>
    </div>
  )
}

/** A button that opens a short list of actions. */
export function Menu({ icon = 'more', label, items }: { icon?: IconName; label: string; items: ({ label: string; icon?: IconName; danger?: boolean; onSelect: () => void } | null)[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])
  return (
    <div className="menu-pop" ref={ref}>
      <Button variant="quiet" icon={icon} aria-label={label} title={label} onClick={() => setOpen(!open)} />
      {open && (
        <div className="menu-list" role="menu">
          {items.map((item, index) =>
            item ? (
              <button type="button" key={item.label} role="menuitem" data-danger={item.danger ? '' : undefined} onClick={() => { setOpen(false); item.onSelect() }}>
                {item.icon && <Icon name={item.icon} />}
                {item.label}
              </button>
            ) : (
              <hr key={index} />
            ),
          )}
        </div>
      )}
    </div>
  )
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={30} />
      <h3>{title}</h3>
      {children}
    </div>
  )
}

/** Asks before something that cannot be undone. */
export function Confirm({ title, body, action, onConfirm, onClose }: { title: string; body: ReactNode; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={() => { onConfirm(); onClose() }} autoFocus>
            {action}
          </Button>
        </>
      }
    >
      <p className="dialog-text">{body}</p>
    </Dialog>
  )
}
