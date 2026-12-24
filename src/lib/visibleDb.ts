import type { Db } from '../types'

/**
 * Visão do banco que conta só o que ainda vale: contratos ativos (não arquivados
 * nem na lixeira), de clientes também ativos, com as parcelas e recebimentos deles.
 * Usado em painéis e totais; as telas de Clientes e Contratos continuam com o banco completo.
 */
export function visibleDb(db: Db): Db {
  const hiddenClients = new Set(
    db.clients.filter((client) => client.archivedAt || client.deletedAt).map((client) => client.id),
  )
  const contracts = db.contracts.filter(
    (contract) => !contract.archivedAt && !contract.deletedAt && !hiddenClients.has(contract.clientId),
  )
  const contractIds = new Set(contracts.map((contract) => contract.id))
  return {
    ...db,
    contracts,
    installments: db.installments.filter((item) => contractIds.has(item.contractId)),
    payments: db.payments.filter(
      (item) => !hiddenClients.has(item.clientId) && (!item.contractId || contractIds.has(item.contractId)),
    ),
  }
}
