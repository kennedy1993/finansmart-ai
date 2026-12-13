export const LEGAL_VERSIONS = {
  terms: '2026-12-13',
  privacy: '2026-12-13',
} as const;

export interface LegalSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  version: string;
  updatedAt: string;
  sections: LegalSection[];
}

export const legalDraftNotice =
  'Minuta para revisão jurídica. Antes do lançamento público, confirme o controlador, os canais de contato, os prazos de retenção e as condições dos fornecedores.';

export const privacyPolicy: LegalDocument = {
  title: 'Política de Privacidade',
  version: LEGAL_VERSIONS.privacy,
  updatedAt: '13 de dezembro de 2026',
  sections: [
    {
      title: '1. Responsável pelo tratamento',
      paragraphs: [
        'O responsável indicado para o FinanSmart AI é Kennedy Monteiro de Lima. Para solicitações sobre privacidade e dados pessoais, use o canal: [DEFINIR E-MAIL DE PRIVACIDADE]. A identificação e os dados de contato devem ser revisados antes da publicação definitiva.',
      ],
    },
    {
      title: '2. Dados tratados',
      paragraphs: ['O serviço trata os dados necessários para criar a conta, oferecer os recursos financeiros e proteger o acesso:'],
      bullets: [
        'Cadastro e autenticação: nome, e-mail, hash da senha e dados técnicos da sessão. A senha não é armazenada em texto puro.',
        'Dados financeiros que você registra: descrições, valores, categorias, datas, formas de pagamento, metas e informações resumidas de cartões. O app não pede número de cartão, CVV, credenciais bancárias ou acesso à conta bancária.',
        'Mensagens enviadas ao assistente e, no modo conectado, parte recente do histórico da conversa.',
        'Dados técnicos mínimos usados para operar e proteger a API, como endereço de rede processado temporariamente para limites de requisições.',
      ],
    },
    {
      title: '3. Finalidades',
      paragraphs: [
        'Os dados são usados para autenticar sua conta, salvar e apresentar seus registros, calcular relatórios e metas, responder às solicitações do assistente, enviar mensagens de verificação e recuperação de acesso e prevenir abuso. As bases legais aplicáveis a cada finalidade devem ser confirmadas em revisão jurídica.',
      ],
    },
    {
      title: '4. Assistente e compartilhamento com fornecedores',
      paragraphs: [
        'O modo local processa as perguntas no próprio app e não as envia a um provedor externo de IA. Quando a IA conectada está habilitada, a pergunta, até 10 mensagens recentes da conversa e um resumo financeiro são enviados à Groq para gerar a resposta.',
        'Esse resumo pode conter totais do mês, uma série de até seis meses, valores por categoria, nomes e valores de metas e nomes e limites resumidos de cartões. A lista completa de transações não é enviada pelo assistente. Evite incluir informações que não deseja compartilhar na conversa.',
        'A Groq é um fornecedor independente. O tratamento, a retenção, a localização e eventuais transferências internacionais dependem dos termos e configurações vigentes do fornecedor e precisam ser verificados antes do lançamento público. O operador também pode usar a Resend para entregar e-mails de verificação e recuperação; esse fornecedor recebe o endereço de e-mail e metadados de entrega.',
      ],
    },
    {
      title: '5. Armazenamento, segurança e retenção',
      paragraphs: [
        'Os registros da conta são armazenados no banco de dados do serviço. O app usa hash scrypt para senhas, hash dos tokens de sessão e controles de acesso por conta. Nenhum sistema pode garantir segurança absoluta.',
        'Os dados permanecem enquanto a conta estiver ativa ou pelo período necessário para as finalidades informadas. A exclusão da conta remove os dados associados do banco principal; cópias de backup podem permanecer por até [DEFINIR PRAZO DE RETENÇÃO DE BACKUPS] antes de serem substituídas.',
      ],
    },
    {
      title: '6. Seus direitos e exclusão',
      paragraphs: [
        'Você pode acessar e corrigir os registros disponíveis no app, excluir dados ou solicitar a exclusão da conta nas Configurações. Para outros pedidos relacionados aos direitos previstos na LGPD, contate [DEFINIR E-MAIL DE PRIVACIDADE]. Poderemos solicitar informações razoáveis para confirmar a titularidade do pedido.',
      ],
    },
    {
      title: '7. Cookies e armazenamento no dispositivo',
      paragraphs: [
        'O app usa um cookie HttpOnly de sessão para manter o acesso autenticado e armazenamento local do navegador para o histórico do chat. O histórico do chat fica neste navegador e não é sincronizado entre dispositivos.',
      ],
    },
    {
      title: '8. Alterações',
      paragraphs: [
        'Esta minuta pode ser atualizada quando o serviço ou suas práticas mudarem. A versão e a data de atualização serão exibidas nesta página; alterações relevantes devem ser comunicadas de forma adequada aos usuários.',
      ],
    },
  ],
};

export const termsOfUse: LegalDocument = {
  title: 'Termos de Uso',
  version: LEGAL_VERSIONS.terms,
  updatedAt: '13 de dezembro de 2026',
  sections: [
    {
      title: '1. Sobre o serviço',
      paragraphs: [
        'O FinanSmart AI é uma ferramenta pessoal de organização financeira que permite registrar receitas, despesas, metas e informações resumidas de cartões, consultar relatórios e usar um assistente educativo.',
        'O serviço não se conecta a bancos, não movimenta dinheiro, não executa pagamentos e não substitui um sistema contábil.',
      ],
    },
    {
      title: '2. Conta e segurança',
      paragraphs: [
        'Você deve fornecer informações corretas, proteger suas credenciais e usar um endereço de e-mail ao qual tenha acesso. A verificação de e-mail é necessária para ativar uma nova conta. Avise o responsável se suspeitar de acesso não autorizado.',
      ],
    },
    {
      title: '3. Uso educativo do assistente',
      paragraphs: [
        'As respostas e projeções são informativas e baseadas nos dados registrados; não constituem aconselhamento financeiro, contábil, jurídico ou de investimento. Confira os cálculos e procure um profissional qualificado para decisões importantes. O assistente pode cometer erros ou ficar indisponível.',
      ],
    },
    {
      title: '4. Dados e responsabilidade do usuário',
      paragraphs: [
        'Você é responsável pelos dados que registra e deve evitar inserir senhas bancárias, números completos de cartão, CVV ou outros dados que o app não solicita. O tratamento de dados pessoais é descrito na Política de Privacidade.',
      ],
    },
    {
      title: '5. Disponibilidade e uso permitido',
      paragraphs: [
        'Não use o serviço para atividades ilegais, tentativas de acesso não autorizado, interferência na disponibilidade ou envio de conteúdo que não tenha direito de compartilhar. O serviço pode receber manutenção, sofrer interrupções ou ter funcionalidades alteradas.',
      ],
    },
    {
      title: '6. Planos e limites atuais',
      paragraphs: [
        'No momento, o app aplica limites técnicos de uso da IA conectada: Free, até 4 chamadas remotas por mês; Pro, até 20. A cobrança recorrente e a contratação de planos pagos ainda não estão disponíveis. O assistente local continua disponível quando a cota remota é atingida.',
      ],
    },
    {
      title: '7. Cancelamento e exclusão de conta',
      paragraphs: [
        'Você pode parar de usar o serviço e excluir sua conta nas Configurações. A exclusão remove os dados vinculados à conta do banco principal, observados os prazos de retenção de cópias de segurança descritos na Política de Privacidade.',
      ],
    },
    {
      title: '8. Responsável, alterações e legislação',
      paragraphs: [
        'O responsável indicado pelo serviço é Kennedy Monteiro de Lima. Contato: [DEFINIR E-MAIL DE CONTATO]. Esta minuta considera a legislação brasileira, inclusive a LGPD, e precisa de revisão jurídica antes de ser usada como documento definitivo. A versão e a data de atualização aparecem nesta página.',
      ],
    },
  ],
};
