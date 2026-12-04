import type { Db } from '../types'

/** Carteira vazia: todos os indicadores e valores começam em zero. */
export function seedDb(): Db {
  return {
    version: 2,
    clients: [],
    contracts: [],
    installments: [],
    payments: [],
    expenses: [],
    notifications: [],
    feedbacks: [],
    settings: {
      companyName: '',
      ownerName: '',
      document: '',
      phone: '',
      email: '',
      address: '',
      defaultRate: 0,
      defaultFine: 0,
      defaultDailyInterest: 0,
      theme: 'dark',
      remindersEnabled: false,
      reminderDaysBefore: 0,
      overdueEveryDays: 0,
      templates: {
        reminder: '',
        dueToday: '',
        overdue: '',
        negotiation: '',
        welcome: '',
        receipt: '',
      },
      collectionRules: [],
    },
    whatsapp: {
      connected: false,
      number: '',
      device: '',
      connectedAt: '',
    },
    subclients: [],
    referrals: [],
  }
}
