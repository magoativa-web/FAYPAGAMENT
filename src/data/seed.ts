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
      city: '',
      profileImage: '',
      defaultRate: 0,
      defaultFine: 0,
      defaultDailyInterest: 0,
      theme: 'dark',
      remindersEnabled: false,
      reminderDaysBefore: 0,
      overdueEveryDays: 0,
      templates: {
        reminder:
          'Olá, {cliente}!\n\nSua parcela no valor de {valor} vence em {vencimento}, daqui a {dias} dias.\n\nContrato: {contrato}\nParcela: {parcela}\n\nQualquer dúvida, fale com a gente.\n{empresa}',
        dueToday:
          'Olá, {cliente}!\n\nSua parcela no valor de {valor} vence hoje, {vencimento}.\n\nContrato: {contrato}\nParcela: {parcela}\n\nObrigado!\n{empresa}',
        overdue:
          'Olá, {cliente}!\n\nIdentificamos que a parcela no valor de {valor}, com vencimento em {vencimento}, está em aberto.\n\nContrato: {contrato}\nParcela: {parcela}\n\nCaso já tenha pago, desconsidere esta mensagem. Se precisar de ajuda, fale com a gente.\n{empresa}',
        negotiation: '',
        welcome: '',
        receipt: '',
      },
      collectionRules: [],
      customMessages: [
        { id: 'msg-tomorrow', title: 'Pagamento amanhã', text: 'Olá, {cliente}! Passando para lembrar que seu pagamento de {valor} vence amanhã ({vencimento}). Qualquer dúvida, estamos à disposição. {empresa}' },
        { id: 'msg-today', title: 'Pagamento é hoje', text: 'Olá, {cliente}! Seu pagamento de {valor} vence hoje ({vencimento}). Conte com a gente! {empresa}' },
        { id: 'msg-paid', title: 'Pagamento confirmado', text: 'Olá, {cliente}! Confirmamos o recebimento do seu pagamento de {valor}. Obrigado! {empresa}' },
      ],
      automations: [],
      lembretes: [
        {
          tipo: 'antecipado',
          ativo: false,
          dias: 3,
          horario: '09:00',
          mensagem: '',
        },
        {
          tipo: 'vencimento',
          ativo: false,
          dias: 0,
          horario: '09:00',
          mensagem: '',
        },
        {
          tipo: 'atrasado',
          ativo: false,
          dias: 0,
          horario: '09:00',
          mensagem: '',
        },
      ],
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
