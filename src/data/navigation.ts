import {
  LayoutDashboard,
  Users,
  FileText,
  ClipboardList,
  CircleDollarSign,
  Wallet,
  MessageCircle,
  Settings,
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

export const CONFIG_NAV: NavEntry = {
  to: '/configuracoes',
  label: 'Configurações',
  icon: Settings,
}

export const ALL_NAV: NavEntry[] = [
  ...MAIN_NAV,
  WHATSAPP_NAV,
  CONFIG_NAV,
]

export const PAGE_TITLES: Record<string, string> = Object.fromEntries(
  ALL_NAV.map((item) => [item.to, item.label]),
)
PAGE_TITLES['/'] = 'Dashboard'
PAGE_TITLES['/notificacoes'] = 'Notificações'
