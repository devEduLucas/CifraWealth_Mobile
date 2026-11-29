import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  List,
  Tag,
  Target,
  Sparkles,
  TrendingUp,
  UserRound,
  Wallet,
  X,
} from 'lucide-react-native';
import { radii, spacing, ThemeColors, useColors } from '../../theme';

type RouteName = 'Dashboard' | 'Transactions' | 'Categories' | 'Goals' | 'Reports' | 'Profile';

const TOPICS = [
  {
    id: 'dashboard',
    title: 'Início',
    route: 'Dashboard' as RouteName,
    Icon: Wallet,
    summary: 'Entenda seu resumo financeiro.',
    steps: [
      'O saldo e os indicadores refletem as receitas e despesas que você registrou no CifraWealth.',
      'Use as ações rápidas para começar um lançamento e acompanhe a evolução dos seus números.',
      'O botão de olho oculta ou revela os valores exibidos na tela.',
    ],
    note: 'O CifraWealth organiza seus registros: ele não consulta o saldo bancário nem movimenta dinheiro.',
  },
  {
    id: 'transactions',
    title: 'Transações',
    route: 'Transactions' as RouteName,
    Icon: List,
    summary: 'Registre, edite e acompanhe entradas e saídas.',
    steps: [
      'Toque em adicionar para registrar uma receita ou despesa. Informe descrição, valor, categoria e data.',
      'Use a busca e os filtros para encontrar lançamentos por período, tipo, categoria ou situação.',
      'Abra um lançamento para conferir os detalhes e acessar as ações disponíveis.',
    ],
    note: 'Somente movimentações confirmadas entram nos totais realizados. Pendências precisam ser revisadas e confirmadas.',
  },
  {
    id: 'categories',
    title: 'Categorias',
    route: 'Categories' as RouteName,
    Icon: Tag,
    summary: 'Organize as transações por tipo e finalidade.',
    steps: [
      'Consulte separadamente categorias de receitas e despesas.',
      'Crie ou edite categorias para manter os lançamentos organizados.',
      'Use a análise para comparar os gastos e receitas agrupados por categoria.',
    ],
    note: 'Categorias vinculadas a lançamentos podem ter regras de proteção para preservar o histórico.',
  },
  {
    id: 'goals',
    title: 'Metas',
    route: 'Goals' as RouteName,
    Icon: Target,
    summary: 'Acompanhe valores reservados para objetivos.',
    steps: [
      'Crie uma meta com título, valor desejado e, quando fizer sentido, um prazo.',
      'Registre aportes quando separar dinheiro para aquele objetivo.',
      'Acompanhe o progresso e revise o valor guardado quando necessário.',
    ],
    note: 'Uma meta é um acompanhamento: registrar um aporte não transfere dinheiro nem cria uma despesa bancária.',
  },
  {
    id: 'reports',
    title: 'Relatórios',
    route: 'Reports' as RouteName,
    Icon: TrendingUp,
    summary: 'Analise seus resultados ao longo do tempo.',
    steps: [
      'Escolha o ano ou período disponível para consultar os resultados.',
      'Compare receitas, despesas e saldo por mês e confira os detalhamentos.',
      'Use as opções de exportação quando precisar guardar uma cópia dos dados.',
    ],
    note: 'Relatórios de valores realizados usam os registros confirmados no período selecionado.',
  },
  {
    id: 'profile',
    title: 'Perfil e conta',
    route: 'Profile' as RouteName,
    Icon: UserRound,
    summary: 'Personalize sua conta e suas preferências.',
    steps: [
      'Toque em Personalizar para escolher uma foto, editar o visual do perfil e salvar as alterações.',
      'Ao entrar com Google, a foto da conta aparece automaticamente quando o provedor a disponibiliza. Você pode substituí-la ou removê-la.',
      'Escolha o tema claro ou escuro, consulte a forma de acesso e gerencie a sessão.',
    ],
    note: 'A foto fica associada à sua conta e é sincronizada com o site. A imagem escolhida é reduzida antes do envio.',
  },
  {
    id: 'gemini',
    title: 'Gemini e apps conectados',
    route: undefined,
    Icon: Sparkles,
    summary: 'Use o CifraWealth com o Gemini, mantendo o controle dos seus dados.',
    steps: [
      'Quando o Connected App MCP do CifraWealth estiver disponível no Gemini e você conectar sua conta, poderá pedir ao assistente para consultar suas categorias, criar categorias, registrar receitas e despesas, consultar transações com filtros e obter um resumo financeiro.',
      'As consultas acontecem quando você solicita. A consulta de transações respeita os filtros escolhidos; o resumo considera somente movimentações confirmadas no período informado.',
      'Antes de criar uma categoria ou movimentação, confira os dados e confirme a ação no Gemini. Conectar sua conta não autoriza lançamentos futuros automaticamente.',
      'A integração não transfere dinheiro, não acessa contas bancárias externas e não permite editar ou excluir seus registros. Você pode revogar o acesso nas configurações de apps conectados do Gemini.',
    ],
    note: 'O Connected App MCP usa o servidor seguro do CifraWealth. Ele é diferente da ação Android que abre o lançamento por voz: nessa ação nativa, o app apenas abre a tela, e você revisa e salva a movimentação dentro do CifraWealth.',
  },
];

interface HelpCenterModalProps {
  visible: boolean;
  onClose: () => void;
  navigationRef: { navigate: (route: RouteName) => void };
}

export function HelpCenterModal({ visible, onClose, navigationRef }: HelpCenterModalProps) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const topic = TOPICS.find((item) => item.id === topicId) ?? null;
  const tourItem = tourIndex === null ? null : TOPICS[tourIndex];

  function close() {
    setTopicId(null);
    setTourIndex(null);
    onClose();
  }

  function openRoute(route: RouteName) {
    close();
    navigationRef.navigate(route);
  }

  function startTour() {
    setTopicId(null);
    setTourIndex(0);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={close} />
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.eyebrow}>CENTRAL DE AJUDA</Text>
                <Text style={styles.title}>
                  {tourItem ? 'Tour guiado' : topic ? topic.title : 'Como podemos ajudar?'}
                </Text>
                <Text style={styles.subtitle}>
                  {tourItem
                    ? 'Conheça as principais áreas do aplicativo.'
                    : topic
                      ? 'Veja como aproveitar esta parte do aplicativo.'
                      : 'Aprenda a usar os recursos do CifraWealth.'}
                </Text>
              </View>
              <TouchableOpacity onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Fechar ajuda">
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {tourItem ? (
              <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false}>
                <View style={styles.progressMeta}>
                  <Text style={styles.progressText}>Etapa {tourIndex! + 1} de {TOPICS.length}</Text>
                  <Text style={styles.progressText}>{Math.round(((tourIndex! + 1) / TOPICS.length) * 100)}%</Text>
                </View>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${((tourIndex! + 1) / TOPICS.length) * 100}%` }]} />
                </View>
                <View style={styles.topicHero}>
                  <View style={styles.topicIcon}>
                    <tourItem.Icon size={24} color={colors.primary} />
                  </View>
                  <Text style={styles.topicTitle}>{tourItem.title}</Text>
                  <Text style={styles.topicSummary}>{tourItem.summary}</Text>
                </View>
                {tourItem.steps.map((step, index) => (
                  <View key={`${tourItem.id}-${index}`} style={styles.stepRow}>
                    <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))}
                <View style={styles.note}>
                  <Text style={styles.noteTitle}>Importante</Text>
                  <Text style={styles.noteText}>{tourItem.note}</Text>
                </View>
                {tourItem.route ? (
                  <TouchableOpacity style={styles.openRouteButton} onPress={() => openRoute(tourItem.route!)} accessibilityRole="button">
                    <Text style={styles.openRouteText}>Abrir {tourItem.title.toLowerCase()}</Text>
                    <ChevronRight size={18} color={colors.textInverse} />
                  </TouchableOpacity>
                ) : null}
                <View style={styles.footerActions}>
                  <TouchableOpacity
                    style={[styles.secondaryAction, tourIndex === 0 && styles.actionDisabled]}
                    onPress={() => setTourIndex((current) => Math.max(0, (current ?? 0) - 1))}
                    disabled={tourIndex === 0}
                    accessibilityRole="button"
                  >
                    <ChevronLeft size={17} color={tourIndex === 0 ? colors.textSubtle : colors.textSecondary} />
                    <Text style={[styles.secondaryActionText, tourIndex === 0 && styles.textDisabled]}>Anterior</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.primaryAction}
                    onPress={() => {
                      if (tourIndex === TOPICS.length - 1) close();
                      else setTourIndex((current) => Math.min(TOPICS.length - 1, (current ?? 0) + 1));
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.primaryActionText}>{tourIndex === TOPICS.length - 1 ? 'Concluir' : 'Próximo'}</Text>
                    <ChevronRight size={17} color={colors.textInverse} />
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : topic ? (
              <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false}>
                {topic.steps.map((step, index) => (
                  <View key={`${topic.id}-${index}`} style={styles.stepRow}>
                    <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))}
                <View style={styles.note}>
                  <Text style={styles.noteTitle}>Importante</Text>
                  <Text style={styles.noteText}>{topic.note}</Text>
                </View>
                {topic.route ? (
                  <TouchableOpacity style={styles.openRouteButton} onPress={() => openRoute(topic.route!)} accessibilityRole="button">
                    <Text style={styles.openRouteText}>Abrir {topic.title.toLowerCase()}</Text>
                    <ChevronRight size={18} color={colors.textInverse} />
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={styles.backToTopics} onPress={() => setTopicId(null)} accessibilityRole="button">
                  <ChevronLeft size={16} color={colors.primary} />
                  <Text style={styles.backToTopicsText}>Voltar aos assuntos</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false}>
                <View style={styles.introCard}>
                  <BookOpen size={22} color={colors.primary} />
                  <View style={styles.introCopy}>
                    <Text style={styles.introTitle}>Primeira vez por aqui?</Text>
                    <Text style={styles.introText}>Faça um tour pelas principais funções. Você pode avançar, voltar ou abrir a tela explicada.</Text>
                  </View>
                </View>
                <TouchableOpacity style={styles.startTourButton} onPress={startTour} accessibilityRole="button">
                  <Compass size={18} color={colors.textInverse} />
                  <Text style={styles.startTourText}>Iniciar tour guiado</Text>
                  <ChevronRight size={18} color={colors.textInverse} />
                </TouchableOpacity>
                <Text style={styles.sectionLabel}>GUIAS POR ASSUNTO</Text>
                {TOPICS.map((item) => (
                  <TouchableOpacity key={item.id} style={styles.topicRow} onPress={() => setTopicId(item.id)} accessibilityRole="button">
                    <View style={styles.topicIconSmall}>
                      <item.Icon size={19} color={colors.primary} />
                    </View>
                    <View style={styles.topicCopy}>
                      <Text style={styles.topicRowTitle}>{item.title}</Text>
                      <Text style={styles.topicRowSummary}>{item.summary}</Text>
                    </View>
                    <ChevronRight size={18} color={colors.textSubtle} />
                  </TouchableOpacity>
                ))}
                <View style={styles.note}>
                  <Text style={styles.noteTitle}>Uma dica importante</Text>
                  <Text style={styles.noteText}>Mantenha seus lançamentos atualizados. Os indicadores e relatórios refletem as informações registradas por você.</Text>
                </View>
              </ScrollView>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.48)' },
  safeArea: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '91%',
    minHeight: '55%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    overflow: 'hidden',
  },
  sheetHandle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md, marginBottom: spacing.md },
  headerCopy: { flex: 1 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: colors.primary },
  title: { fontSize: 21, lineHeight: 27, fontWeight: '800', color: colors.text, marginTop: 3 },
  subtitle: { fontSize: 13, lineHeight: 19, color: colors.textMuted, marginTop: 3 },
  closeButton: { width: 38, height: 38, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceElevated },
  content: { flexGrow: 1, flexShrink: 1 },
  contentInner: { paddingBottom: spacing.lg, gap: spacing.md },
  introCard: { flexDirection: 'row', gap: spacing.md, borderRadius: radii.lg, backgroundColor: colors.surfaceElevated, padding: spacing.md },
  introCopy: { flex: 1 },
  introTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  introText: { fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 3 },
  startTourButton: { minHeight: 48, borderRadius: radii.md, backgroundColor: colors.primary, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  startTourText: { color: colors.textInverse, fontSize: 14, fontWeight: '800', flex: 1 },
  sectionLabel: { fontSize: 10, letterSpacing: 1, fontWeight: '800', color: colors.textSubtle, marginTop: spacing.sm },
  topicRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, paddingVertical: spacing.sm },
  topicIconSmall: { width: 38, height: 38, borderRadius: radii.md, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' },
  topicCopy: { flex: 1 },
  topicRowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  topicRowSummary: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  progressText: { fontSize: 12, color: colors.textMuted, fontWeight: '700' },
  progressTrack: { height: 6, borderRadius: radii.full, backgroundColor: colors.surfaceElevated, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radii.full, backgroundColor: colors.primary },
  topicHero: { alignItems: 'center', paddingVertical: spacing.md },
  topicIcon: { width: 54, height: 54, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceElevated },
  topicTitle: { fontSize: 19, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  topicSummary: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 3 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  stepNumber: { width: 25, height: 25, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary + '20' },
  stepNumberText: { fontSize: 12, color: colors.primary, fontWeight: '800' },
  stepText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.text },
  note: { padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.warningBg },
  noteTitle: { fontSize: 12, fontWeight: '800', color: colors.warning },
  noteText: { fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginTop: 3 },
  openRouteButton: { minHeight: 46, borderRadius: radii.md, backgroundColor: colors.primary, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  openRouteText: { fontSize: 13, fontWeight: '800', color: colors.textInverse },
  footerActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  secondaryAction: { minHeight: 44, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: 4 },
  secondaryActionText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  actionDisabled: { opacity: 0.5 },
  textDisabled: { color: colors.textSubtle },
  primaryAction: { minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radii.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.primary },
  primaryActionText: { color: colors.textInverse, fontSize: 13, fontWeight: '800' },
  backToTopics: { alignSelf: 'center', minHeight: 42, flexDirection: 'row', alignItems: 'center' },
  backToTopicsText: { fontSize: 13, fontWeight: '700', color: colors.primary },
});
