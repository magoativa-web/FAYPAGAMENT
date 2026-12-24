import {
  LayoutDashboard,
  Users,
  FileText,
  ClipboardList,
  CircleDollarSign,
  Wallet,
  MessageCircle,
  MessagesSquare,
  Workflow,
  Settings,
  CreditCard,
  Crown,
  Gift,
  Download,
  type LucideIcon,
} from 'lucide-react'

export interface NavEntry {
  to: string
  label: string
  icon: LucideIcon
}

export const MAIN_NAV: NavEntry[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/contratos', label: 'Contratos', icon: FileText },
  { to: '/parcelas', label: 'Parcelas', icon: ClipboardList },
  { to: '/recebimentos', label: 'Recebimentos', icon: CircleDollarSign },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet },
]

export const WHATSAPP_NAV: NavEntry = {
  to: '/whatsapp',
  label: 'WhatsApp',
  icon: MessageCircle,
}

export const MESSAGES_NAV: NavEntry = { to: '/mensagens', label: 'Mensagens', icon: MessagesSquare }
export const AUTOMATIONS_NAV: NavEntry = { to: '/automacoes', label: 'Automações', icon: Workflow }

export const PLAN_NAV: NavEntry = {
  to: '/meu-plano',
  label: 'Meu plano',
  icon: CreditCard,
}

export const REFERRAL_NAV: NavEntry = { to: '/indique-e-ganhe', label: 'Indique e ganhe', icon: Gift }

export const BACKUP_NAV: NavEntry = { to: '/backup', label: 'Backup', icon: Download }

export const MASTER_NAV: NavEntry = { to: '/painel-master', label: 'Painel Master', icon: Crown }

export const CONFIG_NAV: NavEntry = {
  to: '/configuracoes',
  label: 'Configurações',
  icon: Settings,
}

export const ALL_NAV: NavEntry[] = [
  ...MAIN_NAV,
  WHATSAPP_NAV,
  MESSAGES_NAV,
  AUTOMATIONS_NAV,
  PLAN_NAV,
  REFERRAL_NAV,
  BACKUP_NAV,
  MASTER_NAV,
  CONFIG_NAV,
]

export const PAGE_TITLES: Record<string, string> = Object.fromEntries(
  ALL_NAV.map((item) => [item.to, item.label]),
)
PAGE_TITLES['/'] = 'Dashboard'
PAGE_TITLES['/notificacoes'] = 'Notificações'
