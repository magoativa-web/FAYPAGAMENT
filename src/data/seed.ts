import type { Db, Settings } from '../types'

const settings: Settings = {
  companyName: 'Fay Pagamentos',
  ownerName: 'Fernanda Fay',
  document: '42.318.907/0001-55',
  phone: '(11) 98765-4321',
  email: 'contato@faypagament.com.br',
  address: 'Av. Paulista, 1842 — Bela Vista, São Paulo/SP',
  defaultRate: 0,
  defaultFine: 0,
  defaultDailyInterest: 0,
  theme: 'dark',
  remindersEnabled: false,
  reminderDaysBefore: 0,
  overdueEveryDays: 0,
  templates: {
    reminder:
      'Olá, {cliente}! 😊 Passando para lembrar que a parcela {parcela} do seu contrato {contrato} vence em {vencimento}, no valor de {valor}. Se já realizou o pagamento, desconsidere esta mensagem. Qualquer dúvida, estou à disposição.\n\n— {empresa}',
    dueToday:
      'Olá, {cliente}! Hoje é o vencimento da sua parcela {parcela} do contrato {contrato}, no valor de {valor}. Para facilitar, posso enviar a chave PIX por aqui. 😉\n\n— {empresa}',
    overdue:
      'Olá, {cliente}. Identificamos que a parcela {parcela} do contrato {contrato}, com vencimento em {vencimento}, está em aberto. O valor atualizado é de {valor}. Podemos combinar a melhor forma de regularizar? Estou aqui para ajudar.\n\n— {empresa}',
    negotiation:
      'Olá, {cliente}. Vamos conversar sobre a parcela {parcela} do contrato {contrato}? O valor atualizado é {valor}. Temos algumas opções para facilitar o acerto. Me chame por aqui que encontramos uma solução juntos.\n\n— {empresa}',
    welcome:
      'Olá, {cliente}! Seja bem-vindo(a) à {empresa}. Seu cadastro foi criado com sucesso. Em breve enviaremos os detalhes do seu contrato e as datas de pagamento. Conte com a gente! 💚',
    receipt:
      'Olá, {cliente}! Pagamento recebido com sucesso: parcela {parcela} do contrato {contrato}, no valor de {valor}. Obrigado pela confiança! 💚\n\n— {empresa}',
  },
  collectionRules: [
    {
      id: 'before',
      label: 'Lembrete antecipado',
      description: 'Antes do vencimento',
      offsetDays: -3,
      enabled: false,
      template: 'reminder',
    },
    {
      id: 'today',
      label: 'Aviso de vencimento',
      description: 'No dia do vencimento',
      offsetDays: 0,
      enabled: false,
      template: 'dueToday',
    },
    {
      id: 'late1',
      label: 'Primeiro aviso de atraso',
      description: 'Após o vencimento',
      offsetDays: 1,
      enabled: false,
      template: 'overdue',
    },
    {
      id: 'late7',
      label: 'Negociação',
      description: 'Após o vencimento',
      offsetDays: 7,
      enabled: false,
      template: 'negotiation',
    },
  ],
}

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
      ...settings,
      templates: { ...settings.templates },
      collectionRules: settings.collectionRules.map((rule) => ({ ...rule })),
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
