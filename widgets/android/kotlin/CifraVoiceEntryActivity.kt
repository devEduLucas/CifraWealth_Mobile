package __PACKAGE__.widgets

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.view.Gravity
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import __PACKAGE__.R
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors

private data class VoiceDraft(val tipo: String, val valor: Double, val descricao: String, val dataTransacao: String)
private data class VoiceCategory(val id: Int, val nome: String)
private data class VoiceCategorySuggestion(val category: VoiceCategory, val reason: String, val score: Int)

/**
 * Native voice-entry surface opened by the Android widget.
 * It records only after the user taps the widget and never opens MainActivity.
 */
class CifraVoiceEntryActivity : Activity() {
  private val executor = Executors.newSingleThreadExecutor()
  private var speechRecognizer: SpeechRecognizer? = null
  private var textToSpeech: TextToSpeech? = null
  private var draft: VoiceDraft? = null
  private var selectedCategory: VoiceCategory? = null
  private var availableCategories: List<VoiceCategory> = emptyList()
  private var idempotencyKey: String? = null
  private var submitting = false
  private var lastRecognizedTranscript: String? = null

  private lateinit var statusView: TextView
  private lateinit var micIndicatorView: ImageView
  private lateinit var transcriptView: TextView
  private lateinit var actionButton: Button
  private lateinit var secondaryButton: Button

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.statusBarColor = Color.rgb(10, 15, 29)
    window.navigationBarColor = Color.rgb(10, 15, 29)
    window.decorView.systemUiVisibility = 0
    buildInterface()
    textToSpeech = TextToSpeech(this) { result ->
      if (result == TextToSpeech.SUCCESS) textToSpeech?.setLanguage(Locale("pt", "BR"))
    }

    if (!hasWidgetSession()) {
      showReconnectState()
    } else {
      ensureMicrophonePermissionAndListen()
    }
  }

  private fun buildInterface() {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(22), dp(28), dp(22), dp(24))
      setBackgroundColor(Color.rgb(10, 15, 29))
      gravity = Gravity.TOP
    }

    val topBar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    val logoFrame = FrameLayout(this).apply {
      background = rounded(Color.rgb(14, 26, 47), Color.rgb(48, 91, 143), dp(15))
      setPadding(dp(8), dp(8), dp(8), dp(8))
    }
    logoFrame.addView(ImageView(this).apply {
      setImageResource(R.drawable.cifra_brand_mark_frontend)
      scaleType = ImageView.ScaleType.FIT_CENTER
      contentDescription = "Símbolo CifraWealth"
    }, FrameLayout.LayoutParams(-1, -1, Gravity.CENTER))
    topBar.addView(logoFrame, LinearLayout.LayoutParams(dp(46), dp(46)))

    val brandStack = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(12), 0, dp(8), 0)
    }
    val wordmark = SpannableStringBuilder("CIFRA ").append("Wealth")
    wordmark.setSpan(
      ForegroundColorSpan(Color.rgb(248, 250, 252)),
      0,
      6,
      Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
    )
    wordmark.setSpan(
      ForegroundColorSpan(Color.rgb(20, 184, 166)),
      6,
      wordmark.length,
      Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
    )
    brandStack.addView(TextView(this).apply {
      text = wordmark
      textSize = 21f
      letterSpacing = -0.02f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(248, 250, 252))
      includeFontPadding = false
    })
    brandStack.addView(TextView(this).apply {
      text = "ASSISTENTE FINANCEIRO"
      textSize = 10.5f
      letterSpacing = 0.16f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(64, 226, 206))
      setPadding(0, dp(5), 0, 0)
      includeFontPadding = false
    })
    topBar.addView(brandStack, LinearLayout.LayoutParams(0, -2, 1f))

    val privateBadge = TextView(this).apply {
      text = "PRIVADO"
      textSize = 11f
      letterSpacing = 0.12f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      gravity = Gravity.CENTER
      setTextColor(Color.rgb(79, 232, 214))
      setPadding(dp(13), dp(8), dp(13), dp(8))
      background = rounded(Color.rgb(13, 28, 44), Color.rgb(37, 132, 132), dp(24))
      includeFontPadding = false
    }
    topBar.addView(privateBadge)
    root.addView(topBar)

    root.addView(TextView(this).apply {
      text = "Vamos registrar uma\nmovimentação?"
      textSize = 33f
      letterSpacing = -0.035f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(241, 245, 249))
      setLineSpacing(dp(1).toFloat(), 1f)
      setPadding(0, dp(34), 0, dp(8))
      includeFontPadding = false
    })

    root.addView(TextView(this).apply {
      text = "Fale naturalmente. Eu identifico o valor e sugiro a categoria para você."
      textSize = 16f
      setTextColor(Color.rgb(164, 177, 198))
      setLineSpacing(dp(5).toFloat(), 1f)
      setPadding(0, 0, 0, dp(22))
    })

    val captureCard = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(20), dp(20), dp(20), dp(20))
      background = rounded(Color.rgb(20, 32, 54), Color.rgb(48, 64, 89), dp(24))
    }

    val captureHeader = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    val listeningPill = TextView(this).apply {
      text = "CAPTURA DE VOZ"
      textSize = 12f
      letterSpacing = 0.14f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(66, 229, 207))
      includeFontPadding = false
    }
    captureHeader.addView(listeningPill, LinearLayout.LayoutParams(0, -2, 1f))
    captureHeader.addView(TextView(this).apply {
      text = "pt-BR"
      textSize = 12f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(171, 185, 207))
      background = rounded(Color.rgb(21, 34, 55), Color.rgb(61, 78, 104), dp(18))
      setPadding(dp(11), dp(7), dp(11), dp(7))
      includeFontPadding = false
    })
    captureCard.addView(captureHeader)

    val micRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(0, dp(17), 0, dp(16))
    }
    val micHalo = FrameLayout(this).apply {
      background = oval(Color.rgb(24, 49, 68))
    }
    val micCore = FrameLayout(this).apply {
      background = oval(Color.rgb(26, 42, 64), Color.rgb(35, 211, 193), dp(2))
    }
    micIndicatorView = ImageView(this).apply {
      setImageResource(R.drawable.cifra_brand_mic)
      scaleType = ImageView.ScaleType.FIT_CENTER
      setColorFilter(Color.rgb(36, 218, 199))
      contentDescription = "Microfone"
    }
    micCore.addView(micIndicatorView, FrameLayout.LayoutParams(dp(35), dp(35), Gravity.CENTER))
    micHalo.addView(micCore, FrameLayout.LayoutParams(dp(76), dp(76), Gravity.CENTER))
    micRow.addView(micHalo, LinearLayout.LayoutParams(dp(112), dp(112)))

    val micCopy = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(16), 0, 0, 0)
    }
    statusView = TextView(this).apply {
      text = "Ouvindo..."
      textSize = 19f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(248, 250, 252))
      includeFontPadding = false
    }
    micCopy.addView(statusView)
    micCopy.addView(TextView(this).apply {
      text = "Uma frase por vez, sem complicação."
      textSize = 14f
      setTextColor(Color.rgb(166, 180, 201))
      setLineSpacing(dp(3).toFloat(), 1f)
      setPadding(0, dp(7), 0, 0)
    })
    micRow.addView(micCopy, LinearLayout.LayoutParams(0, -2, 1f))
    captureCard.addView(micRow)

    transcriptView = TextView(this).apply {
      text = "Sua frase reconhecida aparecerá aqui."
      textSize = 16f
      setTextColor(Color.rgb(233, 239, 248))
      setLineSpacing(dp(3).toFloat(), 1f)
      setPadding(dp(17), dp(17), dp(17), dp(17))
      background = rounded(Color.rgb(10, 19, 36), Color.rgb(45, 61, 84), dp(17))
      minHeight = dp(58)
      gravity = Gravity.CENTER_VERTICAL
    }
    captureCard.addView(transcriptView)
    root.addView(captureCard)

    val exampleCard = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(17), dp(17), dp(17), dp(17))
      background = rounded(Color.rgb(12, 29, 40), Color.rgb(20, 101, 95), dp(21))
    }
    exampleCard.addView(TextView(this).apply {
      text = "EXPERIMENTE"
      textSize = 12f
      letterSpacing = 0.15f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(67, 225, 207))
      includeFontPadding = false
    })
    exampleCard.addView(TextView(this).apply {
      text = "“Gastei 45 reais no supermercado ontem.”"
      textSize = 16f
      setTextColor(Color.rgb(224, 232, 242))
      setPadding(0, dp(9), 0, 0)
    })
    root.addView(exampleCard, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(20) })

    actionButton = makeGradientButton("Concluir")
    actionButton.setOnClickListener {
      val recognized = lastRecognizedTranscript
      if (recognized.isNullOrBlank()) startListening() else interpretTranscript(recognized)
    }
    root.addView(actionButton, LinearLayout.LayoutParams(-1, dp(56)).apply { topMargin = dp(20) })

    secondaryButton = makeOutlinedButton("Cancelar")
    secondaryButton.setOnClickListener { finish() }
    root.addView(secondaryButton, LinearLayout.LayoutParams(-1, dp(52)).apply { topMargin = dp(12) })

    root.addView(TextView(this).apply {
      text = "O CifraWealth não recebe nem armazena o áudio. O serviço de voz do Android pode usar rede se o modo offline não estiver disponível."
      textSize = 12f
      setTextColor(Color.rgb(158, 174, 197))
      gravity = Gravity.CENTER
      setLineSpacing(dp(3).toFloat(), 1f)
      setPadding(dp(5), dp(21), dp(5), 0)
    })

    setContentView(ScrollView(this).apply {
      isFillViewport = true
      clipToPadding = false
      addView(root)
    })
  }

  private fun makeGradientButton(label: String): Button =
    Button(this).apply {
      text = label
      setAllCaps(false)
      textSize = 17f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(5, 23, 42))
      background = GradientDrawable(
        GradientDrawable.Orientation.LEFT_RIGHT,
        intArrayOf(Color.rgb(96, 165, 250), Color.rgb(45, 212, 191))
      ).apply { cornerRadius = dp(28).toFloat() }
      setPadding(dp(12), 0, dp(12), 0)
      stateListAnimator = null
      elevation = 0f
    }

  private fun makeOutlinedButton(label: String): Button =
    Button(this).apply {
      text = label
      setAllCaps(false)
      textSize = 16f
      typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
      setTextColor(Color.rgb(226, 232, 242))
      background = rounded(Color.TRANSPARENT, Color.rgb(52, 65, 85), dp(28))
      setPadding(dp(12), 0, dp(12), 0)
      stateListAnimator = null
      elevation = 0f
    }

  private fun rounded(fill: Int, stroke: Int, radius: Int) = GradientDrawable().apply {
    setColor(fill)
    cornerRadius = radius.toFloat()
    setStroke(dp(1), stroke)
  }

  private fun oval(fill: Int, stroke: Int = fill, strokeWidth: Int = 0) = GradientDrawable().apply {
    shape = GradientDrawable.OVAL
    setColor(fill)
    if (strokeWidth > 0) setStroke(strokeWidth, stroke)
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

  private fun hasWidgetSession(): Boolean =
    !QuickWidgetSecureStore.readSessionToken(this).isNullOrBlank() &&
      !QuickWidgetSecureStore.readApiBaseUrl(this).isNullOrBlank()

  private fun ensureMicrophonePermissionAndListen() {
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
      startListening()
    } else {
      requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQUEST_MICROPHONE)
    }
  }

  override fun onRequestPermissionsResult(
    requestCode: Int,
    permissions: Array<out String>,
    grantResults: IntArray
  ) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    if (requestCode != REQUEST_MICROPHONE) return
    if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
      startListening()
    } else {
      statusView.text = "A permissão do microfone é necessária para registrar por voz."
      actionButton.text = "Tentar novamente"
      actionButton.setOnClickListener { ensureMicrophonePermissionAndListen() }
      speak("Para usar o lançamento por voz, permita o acesso ao microfone.")
    }
  }

  private fun startListening() {
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      ensureMicrophonePermissionAndListen()
      return
    }
    if (!SpeechRecognizer.isRecognitionAvailable(this)) {
      statusView.text = "Este aparelho não disponibiliza um serviço de reconhecimento de voz."
      actionButton.text = "Tentar novamente"
      actionButton.isEnabled = true
      return
    }

    try {
      speechRecognizer?.destroy()
      speechRecognizer = if (
        android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S &&
        SpeechRecognizer.isOnDeviceRecognitionAvailable(this)
      ) {
        SpeechRecognizer.createOnDeviceSpeechRecognizer(this)
      } else {
        SpeechRecognizer.createSpeechRecognizer(this)
      }
      speechRecognizer?.setRecognitionListener(recognitionListener)
      statusView.text = "Estou ouvindo…"
      transcriptView.text = "Pode falar agora. Ex.: “Recebi 120 reais de salário”."
      micIndicatorView.setColorFilter(Color.rgb(35, 211, 193))
      actionButton.text = "Ouvindo…"
      actionButton.isEnabled = false

      val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "pt-BR")
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        if (android.os.Build.VERSION.SDK_INT >= 33) {
          putStringArrayListExtra(
            RecognizerIntent.EXTRA_BIASING_STRINGS,
            arrayListOf(
              "receita", "despesa", "gastei", "paguei", "comprei", "assinei", "abasteci",
              "recebi", "ganhei", "caiu na conta", "pix recebido", "pix enviado",
              "salário", "décimo terceiro", "adiantamento", "bônus", "comissão",
              "rendimento", "dividendos", "reembolso", "estorno", "cashback",
              "supermercado", "mercado", "feira", "hortifruti", "açougue", "padaria",
              "restaurante", "lanchonete", "almoço", "jantar", "café", "marmita",
              "iFood", "delivery", "Uber", "99", "táxi", "ônibus", "metrô",
              "gasolina", "combustível", "estacionamento", "pedágio",
              "aluguel", "condomínio", "conta de luz", "conta de água", "energia",
              "farmácia", "remédio", "consulta médica", "dentista", "exame",
              "escola", "faculdade", "SENAI", "curso", "mensalidade", "livro",
              "cinema", "Netflix", "Spotify", "streaming", "show", "ingresso",
              "viagem", "hotel", "passagem aérea", "roupa", "calçado", "tênis",
              "notebook", "celular", "presente", "pet shop", "ração", "veterinário",
              "diarista", "faxina", "manutenção", "conserto", "assinatura",
              "imposto", "taxa bancária", "investimento", "CDB", "Tesouro Direto",
              "poupança", "freelance", "renda extra", "venda", "doação"
            )
          )
        }
      }
      speechRecognizer?.startListening(intent)
    } catch (_: SecurityException) {
      statusView.text = "O Android bloqueou o acesso ao microfone. Verifique a permissão nas configurações."
      actionButton.isEnabled = true
      actionButton.text = "Tentar novamente"
    } catch (_: Exception) {
      statusView.text = "Não foi possível iniciar o reconhecimento de voz."
      actionButton.isEnabled = true
      actionButton.text = "Tentar novamente"
    }
  }

  private val recognitionListener = object : RecognitionListener {
    override fun onReadyForSpeech(params: Bundle?) {
      statusView.text = "Pode falar agora."
      micIndicatorView.setColorFilter(Color.rgb(35, 211, 193))
    }
    override fun onBeginningOfSpeech() {
      statusView.text = "Reconhecendo sua voz…"
      micIndicatorView.setColorFilter(Color.rgb(45, 212, 191))
    }
    override fun onRmsChanged(rmsdB: Float) = Unit
    override fun onBufferReceived(buffer: ByteArray?) = Unit
    override fun onEndOfSpeech() {
      statusView.text = "Entendi. Organizando os detalhes…"
      actionButton.isEnabled = true
    }
    override fun onError(error: Int) {
      actionButton.isEnabled = true
      actionButton.text = "Tentar novamente"
      statusView.text = when (error) {
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Permissão de microfone negada."
        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "Não consegui entender. Tente falar novamente."
        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "O serviço de voz não conseguiu se conectar. Tente novamente."
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "O reconhecimento está ocupado. Aguarde e tente novamente."
        else -> "Não foi possível reconhecer sua fala. Tente novamente."
      }
    }
    override fun onResults(results: Bundle?) {
      actionButton.isEnabled = true
      val transcript = results
        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
        ?.firstOrNull()
        ?.trim()
        .orEmpty()
      if (transcript.isBlank()) {
        statusView.text = "Não recebemos uma frase. Tente novamente."
        actionButton.text = "Tentar novamente"
        return
      }
      transcriptView.text = "“$transcript”"
      interpretTranscript(transcript)
    }
    override fun onPartialResults(partialResults: Bundle?) = Unit
    override fun onEvent(eventType: Int, params: Bundle?) = Unit
  }

  private fun interpretTranscript(transcript: String) {
    val parsed = parseVoiceCommand(transcript)
    if (parsed.first == null) {
      statusView.text = parsed.second ?: "Não consegui interpretar a movimentação."
      actionButton.text = "Tentar novamente"
      actionButton.isEnabled = true
      actionButton.setOnClickListener { startListening() }
      speak(statusView.text.toString())
      return
    }

    draft = parsed.first
    lastRecognizedTranscript = transcript
    val currentDraft = draft ?: return
    loadCategoriesForDraft(currentDraft, transcript)
  }

  /**
   * Keeps the interpreted draft and transcript available when the server is
   * temporarily behind the client. Retrying categories must not force a new
   * recording or discard the user's already understood request.
   */
  private fun loadCategoriesForDraft(currentDraft: VoiceDraft, transcript: String) {
    statusView.text = "Buscando as categorias da sua conta…"
    actionButton.isEnabled = false
    actionButton.text = "Carregando…"

    executor.execute {
      try {
        val categories = fetchCategories(currentDraft.tipo)
        runOnUiThread {
          if (isFinishing || isDestroyed) return@runOnUiThread
          availableCategories = categories
          actionButton.isEnabled = true
          actionButton.text = "Concluir"
          showCategoryExperience(categories, currentDraft, transcript)
        }
      } catch (error: Exception) {
        val sessionExpired = isWidgetSessionRejected(error)
        if (sessionExpired) invalidateWidgetSession()

        runOnUiThread {
          if (isFinishing || isDestroyed) return@runOnUiThread
          actionButton.isEnabled = true
          if (sessionExpired) {
            statusView.text = "A conexão segura do widget expirou. Reconecte para continuar."
            actionButton.text = "Reconectar widget"
            actionButton.setOnClickListener { openWidgetSettings() }
            speak("A sessão do widget expirou. Reconecte para continuar.")
          } else if (isLegacyAuthenticationResponse(error)) {
            statusView.text = "Sua fala foi entendida, mas o servidor ainda não reconhece o lançamento por voz. Tente novamente após a atualização da API."
            actionButton.text = "Tentar novamente"
            actionButton.setOnClickListener { loadCategoriesForDraft(currentDraft, transcript) }
            speak("Entendi sua movimentação. O servidor precisa ser atualizado para concluir o lançamento.")
          } else {
            statusView.text = error.message ?: "Não foi possível carregar suas categorias."
            actionButton.text = "Tentar novamente"
            actionButton.setOnClickListener { loadCategoriesForDraft(currentDraft, transcript) }
            speak(statusView.text.toString())
          }
        }
      }
    }
  }

  private fun showCategoryExperience(
    categories: List<VoiceCategory>,
    currentDraft: VoiceDraft,
    transcript: String
  ) {
    val suggestion = suggestCategory(currentDraft, transcript, categories)
    if (suggestion != null) {
      statusView.text = "Encontrei uma categoria que combina com sua fala."
      speak("A categoria sugerida é " + suggestion.category.nome + ".")
      AlertDialog.Builder(this)
        .setTitle("Categoria sugerida")
        .setMessage(
          "Pelas palavras da sua frase, esta movimentação parece ser de " +
            suggestion.category.nome + ".\n\n" + suggestion.reason +
            "\n\nVocê pode usar essa sugestão, escolher outra ou criar uma categoria."
        )
        .setPositiveButton("Usar " + suggestion.category.nome) { _, _ ->
          selectedCategory = suggestion.category
          confirmDraft()
        }
        .setNeutralButton("Ver categorias") { _, _ -> showCategoryPicker(categories) }
        .setNegativeButton("Criar nova") { _, _ -> openCreateCategoryDialog() }
        .show()
      return
    }

    val explicitCategoryName = extractExplicitCategoryName(transcript)
    if (explicitCategoryName != null && categories.none { normalize(it.nome) == normalize(explicitCategoryName) }) {
      statusView.text = "Você mencionou uma categoria que ainda não existe."
      speak("Não encontrei a categoria " + explicitCategoryName + ". Posso criá-la agora.")
      AlertDialog.Builder(this)
        .setTitle("Criar essa categoria?")
        .setMessage(
          "Você mencionou “" + explicitCategoryName + "”, mas ela ainda não existe na sua lista. " +
            "Quer criá-la como " + (if (currentDraft.tipo == "despesa") "despesa" else "receita") + "?"
        )
        .setPositiveButton("Criar e usar") { _, _ -> openCreateCategoryDialog(explicitCategoryName) }
        .setNegativeButton("Escolher existente") { _, _ -> showCategoryPicker(categories) }
        .setNeutralButton("Cancelar") { _, _ -> finish() }
        .show()
      return
    }

    showCategoryPicker(categories)
  }

  private fun extractExplicitCategoryName(transcript: String): String? {
    val match = Regex("""(?i)\bcategoria\s+([\p{L}][\p{L}\s-]{0,48})""").find(transcript)
      ?: return null
    val candidate = match.groupValues[1]
      .replace(Regex("""(?i)\s+(hoje|ontem|anteontem)\b.*$"""), "")
      .trim()
      .trimEnd('.', ',', ';', ':')
    return candidate.takeIf { it.isNotBlank() && it.length <= 50 }
  }

  private fun suggestCategory(
    currentDraft: VoiceDraft,
    transcript: String,
    categories: List<VoiceCategory>
  ): VoiceCategorySuggestion? {
    if (categories.isEmpty()) return null
    val signal = normalize(transcript + " " + currentDraft.descricao)
    val signalTokens = signal.split(Regex("\\s+")).filter { it.length > 2 }.toSet()

    val scores = categories.map { category ->
      val categoryName = normalize(category.nome)
      val categoryTokens = categoryName.split(Regex("\\s+")).filter { it.length > 2 }.toSet()
      var score = 0
      var reason = "O nome da categoria combina com a descrição."

      if (categoryName.isNotBlank() && Regex("\\b" + Regex.escape(categoryName) + "\\b").containsMatchIn(signal)) {
        score += 20
        reason = "Você mencionou o nome da categoria na frase."
      }

      val commonTokens = categoryTokens.intersect(signalTokens)
      if (commonTokens.isNotEmpty()) {
        score += commonTokens.size * 6
        reason = "As palavras da descrição combinam com o nome da categoria."
      }

      val families = CATEGORY_KEYWORDS.filter { entry ->
        categoryTokens.any { token ->
          token == entry.key ||
            entry.value.any { keyword -> keyword == token || keyword.startsWith("$token ") || token.startsWith("$keyword ") }
        }
      }
      for (family in families) {
        val matchedKeywords = family.value.filter { keyword ->
          Regex("\\b" + Regex.escape(keyword) + "\\b").containsMatchIn(signal)
        }
        if (matchedKeywords.isNotEmpty()) {
          val familyScore = 16 + (matchedKeywords.size - 1).coerceAtMost(5) * 3
          if (familyScore > score) {
            score = familyScore
            reason = "Identifiquei palavras-chave relacionadas a " + category.nome + "."
          }
        }
      }

      VoiceCategorySuggestion(category, reason, score)
    }.sortedByDescending { it.score }

    val best = scores.firstOrNull() ?: return null
    val runnerUp = scores.getOrNull(1)
    if (best.score < 16) return null
    if (runnerUp != null && best.score - runnerUp.score < 6) return null
    return best
  }

  private fun showCategoryPicker(categories: List<VoiceCategory>) {
    availableCategories = categories
    statusView.text = if (categories.isEmpty()) {
      "Ainda não há categorias desse tipo. Crie uma para continuar."
    } else {
      "Escolha a categoria que melhor representa essa movimentação."
    }

    val builder = AlertDialog.Builder(this)
      .setTitle(if (draft?.tipo == "despesa") "Categoria da despesa" else "Categoria da receita")
      .setPositiveButton("Criar categoria") { _, _ -> openCreateCategoryDialog() }
      .setNegativeButton("Cancelar") { _, _ -> finish() }

    if (categories.isNotEmpty()) {
      builder.setItems(categories.map { it.nome }.toTypedArray()) { _, index ->
        selectedCategory = categories.getOrNull(index)
        confirmDraft()
      }
    } else {
      builder.setMessage("Você pode criar uma categoria agora, sem sair do lançamento.")
    }
    builder.show()
  }

  private fun openCreateCategoryDialog(initialName: String? = null) {
    val currentDraft = draft ?: return
    val input = android.widget.EditText(this).apply {
      hint = "Ex.: Alimentação, Pets, Transporte"
      setSingleLine(true)
      inputType = android.text.InputType.TYPE_CLASS_TEXT or
        android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      textSize = 16f
      setTextColor(Color.rgb(248, 250, 252))
      setHintTextColor(Color.rgb(107, 125, 145))
      setPadding(dp(14), dp(12), dp(14), dp(12))
      background = rounded(Color.rgb(13, 25, 41), Color.rgb(54, 75, 98), dp(13))
      setText(initialName.orEmpty())
      setSelection(text.length)
    }
    val form = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(22), dp(8), dp(22), dp(4))
      addView(TextView(this@CifraVoiceEntryActivity).apply {
        text = "A nova categoria será criada para " +
          (if (currentDraft.tipo == "despesa") "despesas." else "receitas.")
        textSize = 13f
        setTextColor(Color.rgb(148, 163, 184))
        setPadding(0, 0, 0, dp(12))
      })
      addView(input, LinearLayout.LayoutParams(-1, dp(52)))
    }

    val dialog = AlertDialog.Builder(this)
      .setTitle("Criar categoria")
      .setView(form)
      .setPositiveButton("Criar e usar", null)
      .setNegativeButton("Voltar", null)
      .create()
    dialog.setOnShowListener {
      dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
        val name = input.text?.toString()?.trim().orEmpty()
        if (name.isBlank()) {
          input.error = "Digite um nome para a categoria."
          return@setOnClickListener
        }
        if (name.length > 50) {
          input.error = "Use até 50 caracteres."
          return@setOnClickListener
        }
        dialog.dismiss()
        createVoiceCategory(name, currentDraft.tipo)
      }
    }
    dialog.show()
  }

  private fun createVoiceCategory(name: String, type: String) {
    statusView.text = "Criando a categoria…"
    actionButton.isEnabled = false
    executor.execute {
      try {
        val token = QuickWidgetSecureStore.readSessionToken(this)
          ?: throw IllegalStateException("A sessão do widget expirou. Abra o CifraWealth para reconectar.")
        val body = JSONObject().apply {
          put("nome", name)
          put("tipo", type)
        }.toString()
        val result = requestJson(
          normalizedApiBase() + "/widgets/voice-categories",
          "POST",
          token,
          body,
          null
        )
        if (result.first !in 200..299) {
          val message = try { JSONObject(result.second).optString("message") } catch (_: Exception) { "" }
          if (result.first == 409) {
            val existing = fetchCategories(type).firstOrNull { normalize(it.nome) == normalize(name) }
            if (existing != null) {
              runOnUiThread {
                actionButton.isEnabled = true
                selectedCategory = existing
                statusView.text = "Essa categoria já existe. Vamos usá-la."
                speak("Essa categoria já existe. Vou usar a categoria existente.")
                confirmDraft()
              }
              return@execute
            }
          }
          throw ApiRequestException(result.first, message.ifBlank { "Não foi possível criar a categoria." })
        }

        val json = JSONObject(result.second)
        val created = VoiceCategory(json.getInt("id_categoria"), json.getString("nome"))
        runOnUiThread {
          actionButton.isEnabled = true
          selectedCategory = created
          availableCategories = (availableCategories + created).distinctBy { it.id }
          QuickWidgetSecureStore.setLastStatus(this, "Categoria " + created.nome + " criada.")
          CifraQuickWidgetProvider.updateAll(this)
          statusView.text = "Categoria criada. Confira o lançamento."
          speak("Categoria " + created.nome + " criada. Confira os dados.")
          confirmDraft()
        }
      } catch (error: Exception) {
        val sessionExpired = isWidgetSessionRejected(error)
        if (sessionExpired) invalidateWidgetSession()
        runOnUiThread {
          actionButton.isEnabled = true
          statusView.text = when {
            sessionExpired -> "A conexão segura do widget expirou. Reconecte para criar a categoria."
            isLegacyAuthenticationResponse(error) -> "O servidor ainda não reconhece as rotas de voz. Sua categoria não foi criada; tente novamente após a atualização da API."
            else -> error.message ?: "Não foi possível criar a categoria."
          }
          actionButton.text = if (sessionExpired) "Reconectar widget" else "Tentar novamente"
          actionButton.setOnClickListener {
            if (sessionExpired) openWidgetSettings() else openCreateCategoryDialog(name)
          }
          speak(statusView.text.toString())
        }
      }
    }
  }

  private fun confirmDraft() {
    val currentDraft = draft ?: return
    val category = selectedCategory ?: return
    val message = (if (currentDraft.tipo == "despesa") "Despesa" else "Receita") +
      "\nValor: " + formatCurrency(currentDraft.valor) +
      "\nDescrição: " + currentDraft.descricao +
      "\nCategoria: " + category.nome +
      "\nData: " + formatDisplayDate(currentDraft.dataTransacao)

    statusView.text = "Confira os dados antes de salvar."
    speak(
      "Confira o lançamento. " +
        (if (currentDraft.tipo == "despesa") "Despesa" else "Receita") +
        " de " + formatCurrency(currentDraft.valor) +
        " em " + currentDraft.descricao +
        ". Categoria " + category.nome + "."
    )
    AlertDialog.Builder(this)
      .setTitle("Confirmar movimentação?")
      .setMessage(message)
      .setPositiveButton("Confirmar e salvar") { _, _ -> submitTransaction() }
      .setNeutralButton("Alterar categoria") { _, _ -> showCategoryPicker(availableCategories) }
      .setNegativeButton("Cancelar") { _, _ -> finish() }
      .show()
  }

  private fun submitTransaction() {
    if (submitting) return
    val currentDraft = draft ?: return
    val category = selectedCategory ?: return
    submitting = true
    val requestKey = idempotencyKey ?: UUID.randomUUID().toString().also { idempotencyKey = it }
    statusView.text = "Salvando sua movimentação…"
    actionButton.text = "Salvando…"
    actionButton.isEnabled = false

    executor.execute {
      try {
        val token = QuickWidgetSecureStore.readSessionToken(this)
          ?: throw IllegalStateException("A sessão do widget expirou. Abra o CifraWealth para reconectar.")
        val body = JSONObject().apply {
          put("id_categoria", category.id)
          put("valor", currentDraft.valor)
          put("tipo", currentDraft.tipo)
          put("descricao", currentDraft.descricao)
          put("data_transacao", currentDraft.dataTransacao)
        }.toString()

        val result = requestJson(
          normalizedApiBase() + "/widgets/voice-transactions",
          "POST",
          token,
          body,
          requestKey
        )
        if (result.first !in 200..299) {
          val message = try { JSONObject(result.second).optString("message") } catch (_: Exception) { "" }
          throw ApiRequestException(result.first, message.ifBlank { "Não foi possível salvar a movimentação." })
        }

        QuickWidgetSecureStore.setLastStatus(this, "✓ " + currentDraft.descricao + " salvo por voz.")
        CifraQuickWidgetProvider.updateAll(this)
        runOnUiThread {
          submitting = false
          statusView.text = "Movimentação registrada com sucesso."
          transcriptView.text = (if (currentDraft.tipo == "despesa") "Despesa" else "Receita") +
            " de " + formatCurrency(currentDraft.valor) + " · " + currentDraft.descricao
          actionButton.text = "Concluído"
          actionButton.isEnabled = true
          actionButton.setOnClickListener { finish() }
          secondaryButton.text = "Fechar"
          speak("Movimentação registrada com sucesso.")
          Toast.makeText(this, "Transação registrada no CifraWealth.", Toast.LENGTH_SHORT).show()
        }
      } catch (error: Exception) {
        val sessionExpired = isWidgetSessionRejected(error)
        if (sessionExpired) invalidateWidgetSession()
        runOnUiThread {
          submitting = false
          statusView.text = when {
            sessionExpired -> "A conexão segura do widget expirou. Reconecte para salvar."
            isLegacyAuthenticationResponse(error) -> "O servidor ainda não reconhece as rotas de voz. Seu rascunho foi preservado; tente novamente após a atualização da API."
            else -> error.message ?: "Falha ao salvar. Tente novamente."
          }
          actionButton.text = if (sessionExpired) "Reconectar widget" else "Tentar salvar novamente"
          actionButton.isEnabled = true
          actionButton.setOnClickListener {
            if (sessionExpired) openWidgetSettings() else submitTransaction()
          }
          speak(statusView.text.toString())
        }
      }
    }
  }

  private fun fetchCategories(type: String): List<VoiceCategory> {
    val token = QuickWidgetSecureStore.readSessionToken(this)
      ?: throw IllegalStateException("A sessão do widget expirou. Abra o CifraWealth para reconectar.")
    val result = requestJson(
      normalizedApiBase() + "/widgets/voice-categories?tipo=" + type,
      "GET",
      token,
      null,
      null
    )
    if (result.first !in 200..299) {
      val message = try { JSONObject(result.second).optString("message") } catch (_: Exception) { "" }
      // An old backend may send this request through the normal JWT middleware.
      // Preserve the widget credential unless widgetAuth explicitly rejects it.
      throw ApiRequestException(result.first, message.ifBlank { "Não foi possível consultar as categorias." })
    }
    val json = JSONArray(result.second)
    return (0 until json.length()).mapNotNull { index ->
      val item = json.optJSONObject(index) ?: return@mapNotNull null
      val id = item.optInt("id_categoria", -1)
      val name = item.optString("nome").trim()
      if (id <= 0 || name.isBlank()) null else VoiceCategory(id, name)
    }
  }

  private fun isWidgetSessionRejected(error: Exception): Boolean {
    if (error !is ApiRequestException || error.status != 401) return false
    val message = error.message.orEmpty()
    return message.contains("Acesso do widget expirado", ignoreCase = true) ||
      message.contains("Credencial do widget inválida ou expirada", ignoreCase = true)
  }

  private fun isLegacyAuthenticationResponse(error: Exception): Boolean {
    return error is ApiRequestException &&
      error.status == 401 &&
      error.message.orEmpty().contains("Token de acesso inválido ou expirado", ignoreCase = true)
  }

  private fun invalidateWidgetSession() {
    val token = QuickWidgetSecureStore.readSessionToken(this)
    if (!token.isNullOrBlank()) QuickWidgetSecureStore.clearSessionTokenIfMatches(this, token)
    CifraQuickWidgetProvider.updateAll(this)
  }

  private fun normalizedApiBase(): String {
    val base = QuickWidgetSecureStore.readApiBaseUrl(this).orEmpty().trim().trimEnd('/')
    if (!base.startsWith("https://")) {
      throw IllegalStateException("A URL HTTPS da API não está configurada. Abra o CifraWealth.")
    }
    return if (base.endsWith("/api")) base else "$base/api"
  }

  private fun requestJson(
    url: String,
    method: String,
    token: String,
    body: String?,
    idempotency: String?
  ): Pair<Int, String> {
    var connection: HttpURLConnection? = null
    try {
      connection = URL(url).openConnection() as HttpURLConnection
      connection.requestMethod = method
      connection.connectTimeout = 10_000
      connection.readTimeout = 12_000
      connection.setRequestProperty("Authorization", "Bearer $token")
      connection.setRequestProperty("Accept", "application/json")
      if (body != null) {
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
      }
      if (idempotency != null) connection.setRequestProperty("Idempotency-Key", idempotency)
      if (body != null) connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
      val code = connection.responseCode
      val stream = if (code in 200..299) connection.inputStream else connection.errorStream
      val response = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
      return code to response
    } catch (_: IOException) {
      throw IllegalStateException("Sem conexão com o CifraWealth. Verifique a internet e tente novamente.")
    } finally {
      connection?.disconnect()
    }
  }

  private fun showReconnectState() {
    statusView.text = "Widget desconectado"
    transcriptView.text = "Abra o CifraWealth e entre na sua conta para conectar o widget."
    actionButton.text = "Abrir CifraWealth"
    actionButton.setOnClickListener { openWidgetSettings() }
    secondaryButton.text = "Fechar"
  }

  private fun openWidgetSettings() {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return
    launch.action = Intent.ACTION_VIEW
    launch.data = android.net.Uri.parse("cifrawealth://favoritos-widget")
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    startActivity(launch)
    finish()
  }

  private fun speak(message: String) {
    textToSpeech?.speak(message, TextToSpeech.QUEUE_FLUSH, null, "cifra-voice-entry")
  }

  private fun formatCurrency(value: Double): String =
    NumberFormat.getCurrencyInstance(Locale("pt", "BR")).format(value)

  private fun normalize(value: String): String =
    Normalizer.normalize(value, Normalizer.Form.NFD)
      .replace("\\p{Mn}+".toRegex(), "")
      .lowercase(Locale.ROOT)

  private fun dateForTranscript(transcript: String): String {
    val offset = when {
      Regex("\\banteontem\\b").containsMatchIn(transcript) -> -2
      Regex("\\bontem\\b").containsMatchIn(transcript) -> -1
      else -> 0
    }
    val calendar = java.util.Calendar.getInstance()
    if (offset != 0) calendar.add(java.util.Calendar.DAY_OF_YEAR, offset)
    return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(calendar.time)
  }

  private fun formatDisplayDate(isoDate: String): String {
    val parts = isoDate.split("-")
    return if (parts.size == 3) parts[2] + "/" + parts[1] + "/" + parts[0] else isoDate
  }

  private fun parseVoiceCommand(raw: String): Pair<VoiceDraft?, String?> {
    val transcript = normalize(raw)
      .replace(Regex("[!?;:]"), " ")
      .replace(Regex("\\s+"), " ")
      .trim()
    val expenseActions = listOf(
      "transferencia enviada", "pix enviado", "fiz um pix", "fiz pix",
      "passei no cartao", "passei no debito", "passei", "foi debitado", "foi descontado",
      "paguei", "pagar", "pago", "pagando", "gastei", "gastar", "gasto",
      "comprei", "comprar", "compra", "adquiri", "adquirir", "pedi", "pedido",
      "desembolsei", "saquei", "retirei", "retirar", "enviei", "mandei", "transferi",
      "debitaram", "debitado", "descontaram", "descontado", "cobraram", "cobrado",
      "cobrou", "me cobraram", "assinei", "assinar", "contratei", "contratar",
      "renovei", "abasteci", "abastecer", "despesa", "despesas", "saida", "compras"
    )
    val incomeActions = listOf(
      "transferencia recebida", "pix recebido", "caiu na conta", "depositaram para mim",
      "deposito recebido", "me pagaram", "pagaram para mim", "fui pago", "recebi",
      "receber", "recebimento", "ganhei", "ganhar", "entrou", "depositaram",
      "depositado", "vendi", "vender", "venda recebida", "receita", "receitas",
      "entrada", "entradas"
    )
    val incomeContextWords = listOf(
      "salario", "salarios", "remuneracao", "ordenado", "holerite", "contracheque",
      "decimo terceiro", "adiantamento", "bonus", "comissao", "rendimento", "rendimentos",
      "juros recebidos", "dividendo", "dividendos", "proventos", "reembolso", "estorno",
      "cashback", "restituicao", "aposentadoria", "pensao", "beneficio", "renda extra",
      "freelance", "aluguel recebido", "venda recebida"
    )
    fun containsAction(actions: List<String>): Boolean =
      actions.any { action ->
        val actionPattern = action.split(" ").joinToString("\\s+") { Regex.escape(it) }
        Regex("\\b" + actionPattern + "\\b").findAll(transcript).any { match ->
          val before = transcript.substring(0, match.range.first).takeLast(64)
          val currentClause = before
            .split(Regex("\\b(?:mas|porem|contudo|entretanto|e)\\b"))
            .lastOrNull()
            .orEmpty()
          !Regex("\\b(?:nao|nunca|jamais|sem)\\b").containsMatchIn(currentClause)
        }
      }

    val expense = containsAction(expenseActions)
    val income = containsAction(incomeActions)
    val incomeContext = containsAction(incomeContextWords)
    if (expense && income) return null to "Diga apenas uma movimentação por vez: receita ou despesa."
    if (!expense && !income && !incomeContext) {
      return null to "Não identifiquei se é receita ou despesa. Ex.: “Gastei 32 reais no almoço”."
    }

    val amount = findAmount(transcript)
      ?: return null to "Não consegui identificar o valor. Diga números ou valores por extenso, seguidos de reais."
    val description = extractDescription(raw)
    if (description.isBlank()) {
      return null to "Não consegui identificar a descrição. Diga onde ou com o que foi a movimentação."
    }
    if (amount > 99_999_999.99) return null to "O valor informado ultrapassa o limite aceito."

    return VoiceDraft(if (expense) "despesa" else "receita", amount, description, dateForTranscript(transcript)) to null
  }

  private fun findAmount(transcript: String): Double? {
    val numeric = """(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[,.]\d{1,2})?)"""
    val scale = """(?:\s*(mil|milhao|milhoes))?"""
    val spokenCents = parseCentavosAfterCurrency(transcript)
    val prefix = Regex("""\br\$\s*($numeric)$scale\b""").find(transcript)
    if (prefix != null) {
      val amount = parseBrazilianNumber(prefix.groupValues[1], prefix.groupValues.getOrNull(2)) ?: return null
      return amount + spokenCents
    }

    val suffix = Regex("""\b($numeric)$scale\s*(?:real|reais)\b""").find(transcript)
    if (suffix != null) {
      val amount = parseBrazilianNumber(suffix.groupValues[1], suffix.groupValues.getOrNull(2)) ?: return null
      return amount + spokenCents
    }

    val tokens = transcript.split(Regex("\\s+")).map { it.trimEnd('.', ',', '!', '?', ';', ':') }
    val currencyIndex = tokens.indexOfFirst { it == "real" || it == "reais" }
    if (currencyIndex >= 0) {
      var start = currencyIndex
      while (start > 0 && (
          NUMBER_WORDS.contains(tokens[start - 1]) ||
            tokens[start - 1] in SCALE_WORDS ||
            tokens[start - 1] == "e"
        )) {
        start--
      }
      val wordAmount = parsePortugueseNumberWords(tokens.subList(start, currencyIndex))
      if (wordAmount != null) return wordAmount + spokenCents
    }

    val matches = Regex("\\b($numeric)$scale\\b").findAll(transcript).toList()
    if (matches.size != 1) return null
    val amount = parseBrazilianNumber(matches[0].groupValues[1], matches[0].groupValues.getOrNull(2)) ?: return null
    return amount + spokenCents
  }

  private fun parseCentavosAfterCurrency(transcript: String): Double {
    val tokens = transcript.split(Regex("\\s+")).map { it.trimEnd('.', ',', '!', '?', ';', ':') }
    val centsIndex = tokens.indexOfFirst { it == "centavo" || it == "centavos" }
    if (centsIndex <= 0) return 0.0

    var start = centsIndex - 1
    while (start > 0 && (
      NUMBER_WORDS.contains(tokens[start - 1]) || tokens[start - 1] == "e"
    )) {
      start--
    }

    val amountTokens = tokens.subList(start, centsIndex).filter { it != "e" }
    val numeric = if (amountTokens.size == 1) amountTokens.first().toDoubleOrNull() else null
    val cents = numeric ?: parsePortugueseNumberWords(amountTokens) ?: return 0.0
    return if (cents > 0.0 && cents < 100.0) cents / 100.0 else 0.0
  }

  private fun parseBrazilianNumber(raw: String, scaleWord: String?): Double? {
    var normalized = raw.trim().replace(Regex("[R$\\s]"), "")
    if (normalized.isBlank()) return null
    normalized = if (normalized.contains(",")) {
      normalized.replace(".", "").replace(",", ".")
    } else if (Regex("^\\d{1,3}(?:\\.\\d{3})+$").matches(normalized)) {
      normalized.replace(".", "")
    } else normalized
    val parsed = normalized.toDoubleOrNull() ?: return null
    val multiplier = when (scaleWord) {
      "mil" -> 1_000.0
      "milhao", "milhoes" -> 1_000_000.0
      else -> 1.0
    }
    val rounded = kotlin.math.round(parsed * multiplier * 100.0) / 100.0
    return rounded.takeIf { it > 0.0 && it.isFinite() }
  }

  private fun parsePortugueseNumberWords(tokens: List<String>): Double? {
    if (tokens.isEmpty()) return null
    var total = 0.0
    var current = 0.0
    for (token in tokens) {
      when {
        token == "e" -> Unit
        token == "mil" -> {
          total += (if (current > 0.0) current else 1.0) * 1_000.0
          current = 0.0
        }
        token == "milhao" || token == "milhoes" -> {
          total += (if (current > 0.0) current else 1.0) * 1_000_000.0
          current = 0.0
        }
        NUMBER_VALUES.containsKey(token) -> current += NUMBER_VALUES.getValue(token)
        else -> return null
      }
    }
    val amount = kotlin.math.round((total + current) * 100.0) / 100.0
    return amount.takeIf { it > 0.0 && it.isFinite() }
  }

  private fun extractDescription(raw: String): String {
    val commandWords = setOf(
      "eu", "meu", "minha", "me", "gastei", "gastar", "gasto", "paguei", "pagar",
      "pago", "pagando", "comprei", "comprar", "compra", "adquiri", "adquirir",
      "pedi", "pedido", "desembolsei", "saquei", "retirei", "retirar", "enviei",
      "mandei", "transferi", "recebi", "receber", "recebimento", "ganhei", "ganhar",
      "entrou", "depositaram", "depositado", "vendi", "vender", "venda", "fiz", "foi", "passei",
      "lance", "lancar", "lancamento", "registrar", "registra", "registre", "caiu", "conta", "contas",
      "despesa", "despesas", "receita", "receitas", "saida", "entrada", "entradas",
      "pix", "transferencia", "categoria", "categorias", "tipo", "debito", "credito",
      "assinei", "assinar", "contratei", "contratar", "renovei", "abasteci", "abastecer",
      "debitaram", "debitado", "descontaram", "descontado", "cobraram", "cobrado",
      "cobrou", "me cobraram", "real", "reais", "r$", "centavo", "centavos", "de", "do", "da",
      "dos", "das", "no", "na", "nos", "nas", "em", "com", "para", "pra", "por",
      "a", "o", "as", "os", "um", "uma", "uns", "umas", "hoje", "ontem", "anteontem",
      "amanha", "e", "cartao", "valor", "quantia", "total"
    )
    val words = raw.replace(Regex("[.,!?;:]"), " ").trim().split(Regex("\\s+")).filter { it.isNotBlank() }
    val kept = words.filter { original ->
      val token = normalize(original)
      if (token.isBlank() || commandWords.contains(token) || NUMBER_WORDS.contains(token) || token in SCALE_WORDS) return@filter false
      if (
        Regex("^\\d+(?:[.,]\\d+)?$").matches(token) ||
        Regex("^\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?$").matches(token) ||
        token == "r$"
      ) return@filter false
      true
    }
    val description = kept.joinToString(" ").replace(Regex("\\s+"), " ").trim().take(190)
    return if (description.isBlank()) "" else description.replaceFirstChar { it.titlecase(Locale("pt", "BR")) }
  }

  override fun onDestroy() {
    try {
      speechRecognizer?.cancel()
      speechRecognizer?.destroy()
    } catch (_: Exception) {
      // The activity is already shutting down.
    }
    speechRecognizer = null
    textToSpeech?.stop()
    textToSpeech?.shutdown()
    textToSpeech = null
    executor.shutdownNow()
    super.onDestroy()
  }

  private class ApiRequestException(val status: Int, message: String) : Exception(message)

  companion object {
    private const val REQUEST_MICROPHONE = 7312
    private val CATEGORY_KEYWORDS = mapOf(
      "alimentacao" to setOf(
        "alimentacao", "alimentar", "comida", "mercado", "supermercado", "feira",
        "hortifruti", "sacolao", "acougue", "padaria", "pao", "restaurante",
        "lanchonete", "lanche", "almoco", "jantar", "cafe", "marmita", "ifood",
        "delivery", "rappi", "pizzaria", "pizza", "hamburguer", "sushi", "pastel",
        "doces", "bebida", "agua", "sorvete", "acai", "refeicao", "quitanda",
        "mercearia", "confeitaria", "bolo", "self service"
      ),
      "transporte" to setOf(
        "transporte", "mobilidade", "uber", "99", "taxi", "onibus", "metro", "trem",
        "passagem", "combustivel", "gasolina", "etanol", "diesel", "posto",
        "abastecimento", "estacionamento", "pedagio", "oficina", "mecanico",
        "lavagem", "corrida", "bilhete unico", "moto", "carro", "pneu",
        "oleo do carro", "manutencao veicular"
      ),
      "moradia" to setOf(
        "moradia", "casa", "habitacao", "residencia", "aluguel", "locacao",
        "condominio", "iptu", "energia", "conta de luz", "luz", "eletricidade",
        "agua", "conta de agua", "gas", "gas de cozinha", "internet", "moveis",
        "reforma", "encanador", "eletricista", "material de construcao", "imovel",
        "manutencao da casa", "faxina", "diarista"
      ),
      "saude" to setOf(
        "saude", "medicina", "farmacia", "remedio", "remedios", "medicamento",
        "medicamentos", "medico", "consulta", "exame", "dentista", "hospital",
        "terapia", "psicologo", "psicologa", "clinica", "plano de saude",
        "convenio", "fisioterapia", "cirurgia", "vacina", "laboratorio", "oculos",
        "lente de contato"
      ),
      "educacao" to setOf(
        "educacao", "estudos", "escola", "faculdade", "universidade", "senai",
        "sesi", "curso", "cursos", "mensalidade", "matricula", "livro", "livros",
        "material escolar", "apostila", "idioma", "ingles", "wizard", "aula",
        "aulas", "certificado", "treinamento"
      ),
      "lazer" to setOf(
        "lazer", "entretenimento", "diversao", "cinema", "filme", "streaming",
        "netflix", "spotify", "youtube premium", "show", "ingresso", "parque",
        "festa", "teatro", "game", "jogo", "videogame", "bar", "balada",
        "passeio", "evento", "assinatura de streaming"
      ),
      "compras" to setOf(
        "compras", "vestuario", "roupas", "roupa", "camiseta", "calca", "vestido",
        "calcado", "tenis", "sapato", "eletronico", "eletronicos", "notebook",
        "computador", "celular", "telefone", "loja", "shopping", "acessorio",
        "acessorios", "presente", "perfume", "maquiagem", "mochila", "relogio",
        "eletrodomestico"
      ),
      "salario" to setOf(
        "salario", "salarios", "remuneracao", "ordenado", "holerite", "contracheque",
        "pagamento mensal", "folha de pagamento", "pro labore", "decimo terceiro",
        "plr", "adiantamento salarial"
      ),
      "investimentos" to setOf(
        "investimentos", "investimento", "aplicacao", "aplicacoes", "cdb", "cdi",
        "tesouro", "tesouro direto", "acao", "acoes", "fundos", "fundo imobiliario",
        "fiis", "dividendo", "dividendos", "juros", "rendimento", "rendimentos",
        "poupanca", "renda fixa", "renda variavel", "cripto", "criptomoeda",
        "bitcoin", "resgate"
      ),
      "pets" to setOf(
        "pets", "pet", "petshop", "pet shop", "animais", "cachorro", "cachorros",
        "gato", "gatos", "racao", "veterinario", "veterinaria", "banho e tosa",
        "tosa", "areia de gato", "vacina do pet", "consulta veterinaria"
      ),
      "servicos" to setOf(
        "servicos", "servico", "prestadores", "faxina", "diarista", "conserto",
        "manutencao", "chaveiro", "encanador", "eletricista", "costureira",
        "pintor", "marceneiro", "instalacao", "assistencia tecnica", "mao de obra"
      ),
      "impostos" to setOf(
        "impostos", "tributos", "taxas", "iptu", "ipva", "imposto de renda",
        "irpf", "imposto", "tributo", "das", "mei", "taxa", "licenciamento", "multa"
      ),
      "assinaturas" to setOf(
        "assinaturas", "assinatura", "servicos digitais", "mensalidade de aplicativo",
        "plano anual", "prime video", "amazon prime", "disney plus", "hbo max",
        "globoplay", "icloud", "google one", "microsoft 365", "adobe", "canva pro",
        "mensalidade digital"
      ),
      "beleza" to setOf(
        "beleza", "cuidados pessoais", "estetica", "cabeleireiro", "cabeleireira",
        "salao", "barbearia", "corte de cabelo", "manicure", "pedicure", "unha",
        "cosmetico", "cosmeticos", "skincare", "depilacao"
      ),
      "viagem" to setOf(
        "viagem", "turismo", "hospedagem", "hotel", "pousada", "airbnb",
        "passagem aerea", "voo", "aeroporto", "bagagem", "reserva de hotel",
        "aluguel de carro"
      ),
      "doacoes" to setOf(
        "doacoes", "doacao", "caridade", "contribuicao", "contribuicoes",
        "instituicao", "igreja", "ong", "campanha solidaria"
      ),
      "bancos" to setOf(
        "bancos", "tarifas bancarias", "taxas bancarias", "tarifa bancaria",
        "taxa bancaria", "anuidade", "manutencao de conta", "taxa de cartao",
        "juros do cartao", "multa por atraso", "iof"
      ),
      "renda extra" to setOf(
        "renda extra", "freelance", "freela", "bico", "trabalho extra",
        "servico prestado", "aula particular", "consultoria", "comissao",
        "bonus", "premiacao"
      ),
      "reembolsos" to setOf(
        "reembolsos", "reembolso", "estornos", "estorno", "cashback",
        "restituicao", "devolucao", "dinheiro devolvido"
      )
    )
    private val NUMBER_VALUES = mapOf(
      "zero" to 0.0, "um" to 1.0, "uma" to 1.0, "dois" to 2.0, "duas" to 2.0,
      "tres" to 3.0, "quatro" to 4.0, "cinco" to 5.0, "seis" to 6.0, "sete" to 7.0,
      "oito" to 8.0, "nove" to 9.0, "dez" to 10.0, "onze" to 11.0, "doze" to 12.0,
      "treze" to 13.0, "quatorze" to 14.0, "catorze" to 14.0, "quinze" to 15.0,
      "dezesseis" to 16.0, "dezessete" to 17.0, "dezoito" to 18.0, "dezenove" to 19.0,
      "vinte" to 20.0, "trinta" to 30.0, "quarenta" to 40.0, "cinquenta" to 50.0,
      "sessenta" to 60.0, "setenta" to 70.0, "oitenta" to 80.0, "noventa" to 90.0,
      "cem" to 100.0, "cento" to 100.0, "duzentos" to 200.0, "trezentos" to 300.0,
      "quatrocentos" to 400.0, "quinhentos" to 500.0, "seiscentos" to 600.0,
      "setecentos" to 700.0, "oitocentos" to 800.0, "novecentos" to 900.0
    )
    private val SCALE_WORDS = setOf("mil", "milhao", "milhoes")
    private val NUMBER_WORDS = NUMBER_VALUES.keys + SCALE_WORDS
  }
}
