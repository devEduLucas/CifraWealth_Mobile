import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ShieldCheck, Scale } from 'lucide-react-native';
import { AuthButton } from '../../components/auth/AuthButton';
import { useAuthTheme } from '../../theme/authTheme';

type LegalDocumentKind = 'terms' | 'privacy';

interface LegalInformationScreenProps {
  navigation: any;
  route: { params?: { kind?: LegalDocumentKind } };
}

const CONTENT: Record<LegalDocumentKind, {
  title: string;
  intro: string;
  sections: Array<[string, string]>;
}> = {
  terms: {
    title: 'Termos de Uso',
    intro: 'Conheça o funcionamento e as condições de uso da CifraWealth.',
    sections: [
      ['Organização financeira', 'A plataforma permite registrar receitas e despesas, organizar categorias, acompanhar metas e consultar relatórios. Os valores e as datas são informados pelo usuário.'],
      ['Metas e valores guardados', 'Registrar um valor guardado acompanha uma reserva que você já fez. Essa ação não realiza transferências bancárias nem movimenta sua conta ou investimentos.'],
      ['Acesso à conta', 'Use um e-mail ao qual você tenha acesso, mantenha sua senha em sigilo e confira os registros feitos em sua conta. A confirmação e a recuperação de acesso dependem de links temporários enviados por e-mail.'],
      ['Demonstração', 'Quando o modo demonstração estiver habilitado, um aviso identifica os dados fictícios. Os registros desse modo ficam no navegador e não são transferidos para uma conta real.'],
      ['Gemini conectado pelo servidor', 'Quando você conecta o CifraWealth ao Gemini pelo recurso de apps conectados, autoriza o assistente a consultar suas categorias, criar categorias mediante sua solicitação e confirmação, registrar receitas e despesas após sua confirmação, consultar transações conforme os filtros e períodos que você solicitar e obter resumos financeiros desses períodos. As consultas de resumo consideram movimentações confirmadas; consultas de transações podem incluir registros pendentes quando solicitados. A integração usa o MCP do servidor CifraWealth. Ela não permite transferir dinheiro, acessar contas bancárias externas, editar ou excluir registros. Desconectar o aplicativo revoga o acesso futuro, mas não apaga movimentações já criadas. Você pode gerenciar a conexão nas configurações de apps conectados do Gemini.'],
      ['Assistente Android por voz', 'No Android compatível, o Android MCP permite que o Gemini abra a tela nativa de lançamento por voz do CifraWealth. Essa ação apenas abre o aplicativo: ela não recebe valores, descrições ou categorias do Gemini e não salva uma transação automaticamente. O reconhecimento prepara um rascunho dentro do app; você confere os dados, escolhe ou revisa a categoria e toca em Salvar movimentação para criar o registro.'],
      ['Widget Android', 'Você pode configurar até quatro favoritos no widget do CifraWealth. Cada favorito guarda uma descrição, um valor, um tipo de movimentação e uma categoria escolhidos por você. Ao tocar em um favorito, o widget solicita o registro dessa movimentação sem abrir a tela principal do app. Confira os dados de cada favorito antes de usá-lo; o toque envia a solicitação de criação com base no favorito salvo na sua conta. O envio pode ser colocado em fila quando o aparelho estiver sem conexão.'],
      ['Dúvidas sobre o serviço', 'Procure a equipe responsável por disponibilizar esta aplicação para esclarecer questões sobre sua conta ou sobre estas informações.'],
    ],
  },
  privacy: {
    title: 'Política de Privacidade',
    intro: 'Estas informações descrevem os dados utilizados pelas funcionalidades atuais da plataforma.',
    sections: [
      ['Dados da conta e registros', 'A aplicação utiliza nome, e-mail e informações de acesso para identificar sua conta. Categorias, transações e metas que você informa são armazenadas no servidor e associadas ao seu usuário. Se você adicionar foto ou capa ao perfil, as imagens ajustadas também serão armazenadas com a conta.'],
      ['Senha e sessões', 'A senha é armazenada como hash. O navegador guarda o token de sessão necessário para acessar a API, além das preferências de aparência e do menu. Ao sair, os dados da sessão são removidos deste navegador.'],
      ['Serviços de autenticação e e-mail', 'Quando habilitado, o login Google utiliza os dados de identificação fornecidos por essa integração. O envio de confirmação e recuperação de senha utiliza a Brevo, que recebe o destinatário e o conteúdo da mensagem.'],
      ['MCP do servidor conectado ao Gemini', 'Ao conectar sua conta ao Gemini pelo recurso de apps conectados, o CifraWealth compartilha com o assistente somente os dados necessários à ferramenta acionada e à consulta solicitada. A consulta de categorias retorna identificadores, nomes e tipos. A criação de categoria recebe o nome e o tipo escolhidos por você. O registro de uma transação recebe tipo, valor, descrição, categoria e data. A consulta de transações retorna somente os registros correspondentes aos filtros informados, com identificador, tipo, valor, descrição, data, situação e categoria. O resumo financeiro retorna o período solicitado, totais de receitas e despesas, saldo e valores agrupados por categoria, calculados somente com movimentações confirmadas até a data atual. O Gemini recebe os parâmetros enviados e os resultados dessas ferramentas; o servidor CifraWealth não recebe a gravação de voz nem a conversa completa por essa integração. O processamento da conversa e dos dados recebidos pelo Gemini segue as configurações e políticas do Google. A conexão usa OAuth; tokens de acesso, atualização e códigos de autorização são armazenados no backend somente como hashes.'],
      ['Reconhecimento de voz no Android', 'Quando você inicia um lançamento por voz, o aplicativo solicita acesso ao microfone e usa o serviço de reconhecimento de fala disponível e configurado no aparelho. O tratamento do áudio por esse serviço depende do fornecedor e das configurações do dispositivo. O CifraWealth não envia a gravação ao seu próprio backend. O texto reconhecido é usado no app para preparar um rascunho; os dados da movimentação só são enviados à API CifraWealth quando você revisa e toca em Salvar movimentação.'],
      ['Android MCP e assistentes do aparelho', 'A AppFunction Android disponibilizada pelo CifraWealth recebe apenas o pedido para abrir a tela nativa de lançamento por voz e retorna uma ação para abrir o aplicativo. Ela não recebe nem retorna valores, descrições, categorias, saldos ou histórico financeiro e não cria transações por conta própria. O uso do Gemini e o processamento da conversa pelo Google seguem as configurações e políticas do Google.'],
      ['Widget Android e lançamentos rápidos', 'O widget pode manter até quatro favoritos configurados na sua conta. No Android, o token próprio do widget e a cópia local dos favoritos são armazenados cifrados no dispositivo com AES-GCM e uma chave protegida pelo Android Keystore. Ao tocar em um favorito, o aplicativo de segundo plano envia à API a credencial do widget, o identificador do favorito, sua impressão digital de validação e a data. O servidor confere o favorito salvo e obtém dele a descrição, o valor, o tipo e a categoria; o pedido não permite enviar livremente outros valores ou categorias. A API registra a movimentação como confirmada. O widget não precisa consultar nem exibir seu saldo ou histórico para executar essa ação. A sessão do widget é específica do dispositivo e pode ser revogada ao sair da conta; se o aparelho estiver sem conexão, o envio pode aguardar a rede.'],
      ['Controle da conexão com o Gemini', 'Você pode desconectar o CifraWealth em Gemini > Configurações e ajuda > Apps conectados. Ao revogar a conexão, o Google notifica o servidor e os tokens associados deixam de autorizar chamadas. Para revisar ou excluir uma movimentação já salva, use Transações no CifraWealth. Para remover todos os registros vinculados à conta, use Excluir minha conta no Perfil. Desconectar o Gemini não apaga movimentações já criadas nem apaga o histórico da conversa mantido pelo Google.'],
      ['Proteção durante o acesso', 'A API verifica a autenticação e restringe os registros à conta correspondente. Em ambientes publicados com HTTPS, os dados também são protegidos durante o transporte. Isso não equivale a criptografia de ponta a ponta dos registros financeiros.'],
      ['Controle do perfil', 'No Perfil, você pode alterar o nome, a foto e a capa. O e-mail de acesso não é alterado por essa tela. A opção Excluir minha conta remove a conta e seus registros financeiros após confirmar sua senha ou, em contas que usam apenas Google, confirmar novamente sua identidade pelo Google.'],
      ['Dúvidas sobre seus dados', 'Para outras solicitações sobre os dados da sua conta, entre em contato com a equipe responsável por disponibilizar esta aplicação.'],
    ],
  },
};

export function LegalInformationScreen({ navigation, route }: LegalInformationScreenProps) {
  const { palette: p } = useAuthTheme();
  const kind = route.params?.kind === 'privacy' ? 'privacy' : 'terms';
  const content = CONTENT[kind];
  const Icon = kind === 'terms' ? Scale : ShieldCheck;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: p.bgTop }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: p.surfaceBorder }]}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Voltar ao cadastro"
          onPress={() => navigation.goBack()}
          style={[styles.backButton, { backgroundColor: p.surface, borderColor: p.surfaceBorder }]}
        >
          <ArrowLeft size={19} color={p.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle, { color: p.text }]}>{content.title}</Text>
          <Text style={[styles.headerSubtitle, { color: p.textMuted }]}>CifraWealth</Text>
        </View>
        <View style={[styles.headerIcon, { backgroundColor: p.surface, borderColor: p.surfaceBorder }]}>
          <Icon size={20} color={p.accent} />
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator
      >
        <Text style={[styles.intro, { color: p.textMuted }]}>{content.intro}</Text>
        {content.sections.map(([title, body]) => (
          <View
            key={title}
            style={[styles.section, { backgroundColor: p.surface, borderColor: p.surfaceBorder }]}
          >
            <Text style={[styles.sectionTitle, { color: p.text }]}>{title}</Text>
            <Text style={[styles.sectionBody, { color: p.textMuted }]}>{body}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: p.bgTop, borderTopColor: p.surfaceBorder }]}>
        <AuthButton title="Voltar ao cadastro" onPress={() => navigation.goBack()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: { flex: 1, gap: 2 },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerSubtitle: { fontSize: 11, letterSpacing: 1.2 },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24, gap: 12 },
  intro: { fontSize: 14, lineHeight: 21, marginBottom: 4 },
  section: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '800', lineHeight: 21 },
  sectionBody: { fontSize: 13, lineHeight: 21 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
