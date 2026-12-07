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
      pixKey: '',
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
          'Olá, {cliente}!\n\nSua parcela no valor de {valor} vence em {vencimento}, daqui a {dias} dias.\n\nContrato: {contrato}\nParcela: {parcela}\n\nQualquer dúvida, fale com a gente.\n\nChave Pix: {chave_pix}\n{empresa}',
        dueToday:
          'Olá, {cliente}!\n\nSua parcela no valor de {valor} vence hoje, {vencimento}.\n\nContrato: {contrato}\nParcela: {parcela}\n\nObrigado!\n\nChave Pix: {chave_pix}\n{empresa}',
        overdue:
          'Olá, {cliente}!\n\nIdentificamos que a parcela no valor de {valor}, com vencimento em {vencimento}, está em aberto.\n\nContrato: {contrato}\nParcela: {parcela}\n\nCaso já tenha pago, desconsidere esta mensagem. Se precisar de ajuda, fale com a gente.\n\nChave Pix: {chave_pix}\n{empresa}',
        negotiation: '',
        welcome: '',
        receipt: '',
      },
      collectionRules: [],
      customMessages: [
        { id: 'msg-due-tomorrow', title: 'Pagamento vence amanhã', text: 'Olá, {cliente}!\n\nPassando para lembrar do seu pagamento único no valor de {valor}, com vencimento amanhã, {vencimento}.\n\nChave Pix: {chave_pix}\n\n{empresa}' },
        { id: 'msg-due-today', title: 'Pagamento vence hoje', text: 'Olá, {cliente}!\n\nPassando para lembrar do seu compromisso de pagamento de hoje, no valor de {valor}, referente à parcela {parcela}.\n\nChave Pix: {chave_pix}\n\n{empresa}' },
        { id: 'msg-approved', title: 'Empréstimo aprovado', text: 'Olá, {cliente}!\n\nSeu empréstimo foi aprovado e o contrato {contrato} está ativo.\n\nValor contratado: {valor_contratado}\nJuros: {juros}%\nTotal: {valor_total}\nPrazo: {prazo}\n\nChave Pix: {chave_pix}\n\n{empresa}' },
        { id: 'msg-contract-receipt', title: 'Comprovante de novo contrato', text: 'Olá, {cliente}!\n\nSeu novo contrato está ativo. Confira os dados abaixo:\n\nData: {data_contrato} às {hora_contrato}\nValor contratado: {valor_contratado}\nJuros: {juros}%\nValor total: {valor_total}\nModalidade: {modalidade}\nPrazo: {prazo}\nQuantidade de parcelas: {quantidade_parcelas}\nPrimeiro vencimento: {vencimento}\n\nChave Pix: {chave_pix}\n\n{empresa}' },
      ],
      automations: [
        { id: 'auto-daily-due', name: 'Lembrete diário — contratos diários', enabled: false, paymentFrequency: 'diaria', intervalDays: 1, includeSaturday: true, includeSunday: false, trigger: 'due', daysOffset: 0, time: '09:00', messageId: 'msg-due-today' },
        { id: 'auto-single-before', name: 'Pagamento único — aviso na véspera', enabled: false, paymentFrequency: 'mensal', intervalDays: 30, trigger: 'before', daysOffset: 1, time: '09:00', messageId: 'msg-due-tomorrow' },
        { id: 'auto-single-due', name: 'Pagamento único — aviso no vencimento', enabled: false, paymentFrequency: 'mensal', intervalDays: 30, trigger: 'due', daysOffset: 0, time: '09:00', messageId: 'msg-due-today' },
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
