import {
  BarChart3,
  Bell,
  CircleDollarSign,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Receipt,
  Settings,
  Store,
  UserCog,
  Users,
  Wallet,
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
  { to: '/despesas', label: 'Despesas', icon: Receipt },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet },
]

export const MANAGEMENT_NAV: NavEntry[] = [
  { to: '/notificacoes', label: 'Notificações', icon: Bell },
  { to: '/whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { to: '/feedback', label: 'Feedback / Sugestões', icon: MessageSquare },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]

export const PARTNER_NAV: NavEntry[] = [
  { to: '/revenda', label: 'Minha Revenda', icon: Store },
  { to: '/sub-clientes', label: 'Meus Sub-clientes', icon: UserCog },
]

export const COLLECTIONS_NAV: NavEntry = {
  to: '/cobrancas',
  label: 'Cobranças',
  icon: Megaphone,
}

export const ALL_NAV: NavEntry[] = [
  ...MAIN_NAV,
  ...MANAGEMENT_NAV,
  ...PARTNER_NAV,
  COLLECTIONS_NAV,
]

export const PAGE_TITLES: Record<string, string> = Object.fromEntries(
  ALL_NAV.map((item) => [item.to, item.label]),
)
PAGE_TITLES['/'] = 'Dashboard'
