export type Theme = 'dark' | 'light'
export type ClientStatus = 'ativo' | 'inativo'
export type ContractStatus = 'ativo' | 'cancelado'
export type Frequency = 'mensal' | 'quinzenal' | 'semanal' | 'diaria' | 'personalizado'
export type PaymentMethod = 'PIX' | 'Dinheiro' | 'Cartão' | 'Transferência' | 'Boleto'
export type NotificationType = 'overdue' | 'due' | 'payment' | 'system' | 'whatsapp'
export type FeedbackType = 'Elogio' | 'Sugestão' | 'Problema' | 'Outro'
export type SubClientStatus = 'ativa' | 'suspensa' | 'teste'
export type ReferralStatus = 'ativa' | 'pendente' | 'paga' | 'cancelada'

export interface Client {
  id: string
  user_id?: string
  name: string
  document: string
  phone: string
  email: string
  city: string
  address?: string
  status: ClientStatus
  notes: string
  createdAt: string
  updatedAt?: string
  /** Cliente arquivado: some da lista principal e fica em "Arquivados". */
  archivedAt?: string | null
  /** Cliente na lixeira: some da lista principal e fica em "Lixeira" até ser restaurado ou excluído. */
  deletedAt?: string | null
}

export interface Contract {
  id: string
  clientId: string
  principal: number
  rate: number
  interestMode?: 'total' | 'monthly'
  installmentsCount: number
  frequency: Frequency
  includeSaturday?: boolean
  includeSunday?: boolean
  periodDays?: number
  firstDueDate: string
  finePercent: number
  dailyInterest: number
  notes: string
  status: ContractStatus
  createdAt: string
  parentContractId?: string
  termText?: string
  /** Contrato arquivado: sai da lista principal e fica em "Arquivados". */
  archivedAt?: string | null
  /** Contrato na lixeira: fica em "Lixeira" até ser restaurado ou excluído. */
  deletedAt?: string | null
}

export interface Installment {
  id: string
  contractId: string
  number: number
  dueDate: string
  amount: number
  paidAmount: number
  paidAt?: string
  settledAsInterestOnly?: boolean
}

export type InstallmentStatus = 'paga' | 'atrasada' | 'aberta'

export interface Payment {
  id: string
  installmentId: string
  contractId: string
  clientId: string
  amount: number
  date: string
  method: PaymentMethod
  note: string
  createdAt: string
  interestOnly?: boolean
  previousPaidAmount?: number
}

export interface Expense {
  id: string
  description: string
  category: string
  amount: number
  date: string
  notes: string
  createdAt: string
}

export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  message: string
  date: string
  read: boolean
  href?: string
  eventKey?: string
}

export interface Feedback {
  id: string
  name: string
  type: FeedbackType
  message: string
  rating: number
  date: string
}

export interface MessageTemplates {
  reminder: string
  dueToday: string
  overdue: string
  negotiation: string
  welcome: string
  receipt: string
}

export interface CollectionRule {
  id: string
  label: string
  description: string
  offsetDays: number
  enabled: boolean
  template: keyof MessageTemplates
}

export interface CustomMessage { id: string; title: string; text: string; image?: string; imageName?: string }

export interface CollectionAutomation { id: string; name: string; enabled: boolean; paymentFrequency?: Frequency | 'all'; intervalDays: number; includeSaturday?: boolean; includeSunday?: boolean; trigger: 'before' | 'due' | 'after' | 'paid'; daysOffset: number; time: string; messageId: string }

export interface Settings {
  companyName: string
  pixKey?: string
  ownerName: string
  document: string
  phone: string
  email: string
  address: string
  city?: string
  profileImage?: string
  defaultRate: number
  defaultFine: number
  defaultDailyInterest: number
  theme: Theme
  remindersEnabled: boolean
  reminderDaysBefore: number
  overdueEveryDays: number
  templates: MessageTemplates
  collectionRules: CollectionRule[]
  lembretes: LembreteConfig[]
  customMessages?: CustomMessage[]
  automations?: CollectionAutomation[]
}

export interface LembreteConfig {
  tipo: 'antecipado' | 'vencimento' | 'atrasado'
  ativo: boolean
  dias: number
  horario: string
  mensagem: string
}

export interface WhatsAppState {
  connected: boolean
  number: string
  device: string
  connectedAt: string
}

export interface SubClient {
  id: string
  name: string
  email: string
  plan: string
  status: SubClientStatus
  monthly: number
  since: string
}

export interface Referral {
  id: string
  name: string
  status: ReferralStatus
  planValue: number
  commission: number
  date: string
}

export interface Db {
  version: number
  clients: Client[]
  contracts: Contract[]
  installments: Installment[]
  payments: Payment[]
  expenses: Expense[]
  notifications: AppNotification[]
  feedbacks: Feedback[]
  settings: Settings
  whatsapp: WhatsAppState
  subclients: SubClient[]
  referrals: Referral[]
}

export interface ContractInput {
  clientId: string
  principal: number
  rate: number
  installmentsCount: number
  frequency: Frequency
  includeSaturday?: boolean
  includeSunday?: boolean
  periodDays?: number
  firstDueDate: string
  finePercent: number
  dailyInterest: number
  notes: string
}

export interface PaymentInput {
  installmentId: string
  amount: number
  date: string
  method: PaymentMethod
  note: string
  interestOnly?: boolean
}

export type NewClient = Omit<Client, 'id' | 'createdAt'> & { id?: string }
export type NewExpense = Omit<Expense, 'id' | 'createdAt'> & { id?: string }
export type NewSubClient = Omit<SubClient, 'id' | 'since'> & { id?: string; since?: string }
