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
        { id: 'msg-daily-balance', title: 'Cobrança diária com parcelas acumuladas', text: 'Olá, {cliente}, {saudacao}!\n\nAté hoje você tem {parcelasPendentes} parcela(s) pendente(s), no total de {valorPendente}.\n{detalheParcelas}\n\nVocê já pagou {parcelasPagas} de {totalParcelas} parcelas deste contrato. Se já realizou o pagamento, por favor desconsidere esta mensagem.\n{empresa}' },
        { id: 'msg-before-3', title: 'Aviso 3 dias antes do vencimento', text: 'Olá, {cliente}, {saudacao}! Passando para lembrar que sua parcela de {valorParcela} vence em 3 dias, no dia {vencimento}. {empresa}' },
        { id: 'msg-before-2', title: 'Aviso 2 dias antes do vencimento', text: 'Olá, {cliente}, {saudacao}! Seu vencimento está chegando: a parcela de {valorParcela} vence em 2 dias, no dia {vencimento}. {empresa}' },
        { id: 'msg-due-today', title: 'Parcela vence hoje', text: 'Olá, {cliente}, {saudacao}! Hoje vence sua parcela de {valorParcela}, referente ao contrato {contrato}. Se já pagou, agradecemos e pode desconsiderar este aviso. {empresa}' },
        { id: 'msg-overdue-balance', title: 'Parcelas em atraso', text: 'Olá, {cliente}, {saudacao}! Identificamos {parcelasPendentes} parcela(s) pendente(s), somando {valorPendente}.\n{detalheParcelas}\nVocê já pagou {parcelasPagas} de {totalParcelas} parcelas. Se precisar conversar, estamos à disposição. {empresa}' },
        { id: 'msg-payment-received', title: 'Confirmação de recebimento', text: 'Olá, {cliente}, {saudacao}! Recebemos {valorRecebido}. Obrigado pelo pagamento! Agora constam {parcelasPagas} parcelas pagas e {parcelasPendentes} pendentes. {empresa}' },
        { id: 'msg-tomorrow', title: 'Pagamento amanhã', text: 'Olá, {cliente}, {saudacao}! Passando para lembrar que sua parcela de {valorParcela} vence amanhã ({vencimento}). {empresa}' },
      ],
      automations: [
        { id: 'auto-daily-balance', name: 'Cobrança diária com saldo acumulado', enabled: false, paymentFrequency: 'diaria', intervalDays: 1, trigger: 'due', daysOffset: 0, time: '09:00', messageId: 'msg-daily-balance' },
        { id: 'auto-15-before-3', name: 'Quinzenal — aviso 3 dias antes', enabled: false, paymentFrequency: 'quinzenal', intervalDays: 15, trigger: 'before', daysOffset: 3, time: '09:00', messageId: 'msg-before-3' },
        { id: 'auto-15-before-2', name: 'Quinzenal — aviso 2 dias antes', enabled: false, paymentFrequency: 'quinzenal', intervalDays: 15, trigger: 'before', daysOffset: 2, time: '09:00', messageId: 'msg-before-2' },
        { id: 'auto-15-due', name: 'Quinzenal — no vencimento', enabled: false, paymentFrequency: 'quinzenal', intervalDays: 15, trigger: 'due', daysOffset: 0, time: '09:00', messageId: 'msg-due-today' },
        { id: 'auto-monthly-before-3', name: 'Mensal — aviso 3 dias antes', enabled: false, paymentFrequency: 'mensal', intervalDays: 30, trigger: 'before', daysOffset: 3, time: '09:00', messageId: 'msg-before-3' },
        { id: 'auto-monthly-before-2', name: 'Mensal — aviso 2 dias antes', enabled: false, paymentFrequency: 'mensal', intervalDays: 30, trigger: 'before', daysOffset: 2, time: '09:00', messageId: 'msg-before-2' },
        { id: 'auto-monthly-due', name: 'Mensal — no vencimento', enabled: false, paymentFrequency: 'mensal', intervalDays: 30, trigger: 'due', daysOffset: 0, time: '09:00', messageId: 'msg-due-today' },
        { id: 'auto-overdue', name: 'Atrasos — acompanhamento diário', enabled: false, paymentFrequency: 'all', intervalDays: 1, trigger: 'after', daysOffset: 1, time: '09:00', messageId: 'msg-overdue-balance' },
      ],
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
