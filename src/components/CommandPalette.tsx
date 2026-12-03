import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CornerDownLeft, FileText, Search, Users } from 'lucide-react'
import { Modal } from './Modal'
import { Avatar } from './ui'
import { useData } from '../store/DataContext'
import { ALL_NAV } from '../data/navigation'

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }): ReactNode {
  const { db } = useData()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      window.setTimeout(() => inputRef.current?.focus(), 80)
    }
  }, [open])

  const term = query.trim().toLowerCase()

  const pageResults = useMemo(
    () => ALL_NAV.filter((item) => item.label.toLowerCase().includes(term)).slice(0, term ? 8 : 5),
    [term],
  )

  const clientResults = useMemo(() => {
    if (!term) return []
    return db.clients
      .filter((item) =>
        `${item.name} ${item.document} ${item.phone} ${item.email}`.toLowerCase().includes(term),
      )
      .slice(0, 5)
  }, [db.clients, term])

  const contractResults = useMemo(() => {
    if (!term) return []
    return db.contracts
      .map((contract) => ({
        contract,
        client: db.clients.find((client) => client.id === contract.clientId),
      }))
      .filter(({ contract, client }) => {
        const label = `${contract.id} ${client?.name ?? ''}`.toLowerCase()
        return label.includes(term)
      })
      .slice(0, 4)
  }, [db.clients, db.contracts, term])

  const go = (path: string) => {
    onClose()
    navigate(path)
  }

  const firstResult = clientResults[0]
    ? `/clientes?busca=${encodeURIComponent(clientResults[0].name)}`
    : pageResults[0]
      ? pageResults[0].to
      : null

  return (
    <Modal open={open} onClose={onClose} title="Busca rápida" size="md" className="modal--search">
      <div className="command">
        <div className="command__input-wrap">
          <Search size={18} />
          <input
            ref={inputRef}
            className="command__input"
            placeholder="Busque por clientes, contratos ou páginas..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && firstResult) go(firstResult)
            }}
            aria-label="Busca rápida"
          />
          <kbd className="kbd">ESC</kbd>
        </div>

        <div className="command__results">
          {clientResults.length > 0 ? (
            <div className="command-group">
              <span className="command-group__label">Clientes</span>
              {clientResults.map((client) => (
                <button
                  key={client.id}
                  type="button"
                  className="command-item"
                  onClick={() => go(`/clientes?busca=${encodeURIComponent(client.name)}`)}
                >
                  <Avatar name={client.name} size="sm" />
                  <span className="command-item__text">
                    <strong>{client.name}</strong>
                    <small>{client.phone} · {client.city}</small>
                  </span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          ) : null}

          {contractResults.length > 0 ? (
            <div className="command-group">
              <span className="command-group__label">Contratos</span>
              {contractResults.map(({ contract, client }) => (
                <button
                  key={contract.id}
                  type="button"
                  className="command-item"
                  onClick={() => go(`/contratos?busca=${encodeURIComponent(client?.name ?? contract.id)}`)}
                >
                  <span className="command-item__icon"><FileText size={16} /></span>
                  <span className="command-item__text">
                    <strong>{client?.name ?? 'Cliente'}</strong>
                    <small>{contract.id.replace('ct-', 'CT-').toUpperCase()} · {contract.installmentsCount} parcelas</small>
                  </span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          ) : null}

          {pageResults.length > 0 ? (
            <div className="command-group">
              <span className="command-group__label">Páginas</span>
              {pageResults.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.to}
                    type="button"
                    className="command-item"
                    onClick={() => go(item.to)}
                  >
                    <span className="command-item__icon"><Icon size={16} /></span>
                    <span className="command-item__text">
                      <strong>{item.label}</strong>
                    </span>
                    <ArrowRight size={15} />
                  </button>
                )
              })}
            </div>
          ) : null}

          {term && !clientResults.length && !contractResults.length && !pageResults.length ? (
            <div className="command-empty">
              <Users size={20} />
              <p>Nenhum resultado para “{query}”.</p>
              <span>Tente buscar pelo nome do cliente ou pelo número do contrato.</span>
            </div>
          ) : null}
        </div>

        <div className="command__footer">
          <span><CornerDownLeft size={13} /> Enter para abrir</span>
          <span>Busca em toda a sua operação</span>
        </div>
      </div>
    </Modal>
  )
}
