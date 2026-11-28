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
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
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
  private var idempotencyKey: String? = null
  private var submitting = false

  private lateinit var statusView: TextView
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
      setPadding(dp(24), dp(26), dp(24), dp(24))
      setBackgroundColor(Color.rgb(10, 15, 29))
      gravity = Gravity.CENTER_VERTICAL
    }

    root.addView(TextView(this).apply {
      text = "CifraWealth"
      textSize = 14f
      setTextColor(Color.rgb(16, 185, 129))
      typeface = android.graphics.Typeface.DEFAULT_BOLD
    })

    root.addView(TextView(this).apply {
      text = "Lançamento por voz"
      textSize = 25f
      setTextColor(Color.rgb(249, 250, 251))
      typeface = android.graphics.Typeface.DEFAULT_BOLD
      setPadding(0, dp(12), 0, dp(8))
    })

    statusView = TextView(this).apply {
      text = "Preparando o microfone…"
      textSize = 15f
      setTextColor(Color.rgb(209, 213, 219))
      setPadding(0, 0, 0, dp(12))
    }
    root.addView(statusView)

    root.addView(TextView(this).apply {
      text = "Exemplo: “Gastei 45 reais no supermercado”. Diga uma movimentação por vez."
      textSize = 13f
      setTextColor(Color.rgb(156, 163, 175))
      setPadding(0, 0, 0, dp(20))
    })

    transcriptView = TextView(this).apply {
      text = "Sua frase reconhecida aparecerá aqui."
      textSize = 16f
      setTextColor(Color.rgb(243, 244, 246))
      setPadding(dp(16), dp(16), dp(16), dp(16))
      background = rounded(Color.rgb(31, 41, 55), Color.rgb(55, 65, 81), dp(16))
    }
    root.addView(transcriptView)

    actionButton = makeButton("Começar a falar", Color.rgb(16, 185, 129), Color.rgb(5, 28, 25))
    actionButton.setOnClickListener { startListening() }
    root.addView(actionButton, LinearLayout.LayoutParams(-1, dp(52)).apply { topMargin = dp(20) })

    secondaryButton = makeButton("Cancelar", Color.rgb(31, 41, 55), Color.rgb(229, 231, 235))
    secondaryButton.setOnClickListener { finish() }
    root.addView(secondaryButton, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(10) })

    root.addView(TextView(this).apply {
      text = "O áudio não é enviado ao CifraWealth. A movimentação só é salva depois que você escolhe a categoria e confirma."
      textSize = 11f
      setTextColor(Color.rgb(107, 114, 128))
      gravity = Gravity.CENTER
      setPadding(0, dp(20), 0, 0)
    })

    setContentView(ScrollView(this).apply {
      isFillViewport = true
      addView(root)
    })
  }

  private fun makeButton(label: String, backgroundColor: Int, textColor: Int): Button =
    Button(this).apply {
      text = label
      setAllCaps(false)
      textSize = 15f
      typeface = android.graphics.Typeface.DEFAULT_BOLD
      setTextColor(textColor)
      background = rounded(backgroundColor, backgroundColor, dp(28))
      setPadding(dp(12), 0, dp(12), 0)
    }

  private fun rounded(fill: Int, stroke: Int, radius: Int) = GradientDrawable().apply {
    setColor(fill)
    cornerRadius = radius.toFloat()
    setStroke(dp(1), stroke)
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
      statusView.text = "Estou ouvindo. Diga sua receita ou despesa."
      transcriptView.text = "Pode falar agora…"
      actionButton.text = "Ouvindo…"
      actionButton.isEnabled = false

      val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "pt-BR")
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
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
    override fun onReadyForSpeech(params: Bundle?) { statusView.text = "Pode falar agora." }
    override fun onBeginningOfSpeech() { statusView.text = "Reconhecendo sua movimentação…" }
    override fun onRmsChanged(rmsdB: Float) = Unit
    override fun onBufferReceived(buffer: ByteArray?) = Unit
    override fun onEndOfSpeech() {
      statusView.text = "Interpretando sua frase…"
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
      actionButton.setOnClickListener { startListening() }
      speak(statusView.text.toString())
      return
    }

    draft = parsed.first
    val currentDraft = draft ?: return
    statusView.text = "Buscando as categorias da sua conta…"
    actionButton.isEnabled = false
    actionButton.text = "Carregando…"

    executor.execute {
      try {
        val categories = fetchCategories(currentDraft.tipo)
        runOnUiThread {
          actionButton.isEnabled = true
          actionButton.text = "Tentar novamente"
          if (categories.isEmpty()) {
            statusView.text = "Não há categorias para esse tipo. Abra o CifraWealth para criar uma categoria."
            speak("Não encontrei categorias para essa movimentação.")
          } else {
            showCategoryPicker(categories)
          }
        }
      } catch (error: Exception) {
        val sessionExpired = error is ApiRequestException && (error.status == 401 || error.status == 403)
        runOnUiThread {
          actionButton.isEnabled = true
          actionButton.text = if (sessionExpired) "Reconectar widget" else "Tentar novamente"
          actionButton.setOnClickListener {
            if (sessionExpired) openWidgetSettings() else startListening()
          }
          statusView.text = error.message ?: "Não foi possível carregar suas categorias."
          speak(if (sessionExpired) "Abra o CifraWealth para reconectar o widget." else statusView.text.toString())
        }
      }
    }
  }

  private fun showCategoryPicker(categories: List<VoiceCategory>) {
    val currentDraft = draft ?: return
    statusView.text = "Escolha a categoria para continuar."
    speak("Escolha uma categoria para o lançamento.")
    AlertDialog.Builder(this)
      .setTitle(if (currentDraft.tipo == "despesa") "Categoria da despesa" else "Categoria da receita")
      .setItems(categories.map { it.nome }.toTypedArray()) { _, index ->
        selectedCategory = categories.getOrNull(index)
        confirmDraft()
      }
      .setNegativeButton("Cancelar") { _, _ -> finish() }
      .show()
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
        val sessionExpired = error is ApiRequestException && (error.status == 401 || error.status == 403)
        if (sessionExpired) {
          val token = QuickWidgetSecureStore.readSessionToken(this)
          if (!token.isNullOrBlank()) QuickWidgetSecureStore.clearSessionTokenIfMatches(this, token)
          CifraQuickWidgetProvider.updateAll(this)
        }
        runOnUiThread {
          submitting = false
          statusView.text = error.message ?: "Falha ao salvar. Tente novamente."
          actionButton.text = if (sessionExpired) "Reconectar widget" else "Tentar salvar novamente"
          actionButton.isEnabled = true
          actionButton.setOnClickListener {
            if (sessionExpired) openWidgetSettings() else submitTransaction()
          }
          speak(if (sessionExpired) "Abra o CifraWealth para reconectar o widget." else "Não consegui salvar. Você pode tentar novamente.")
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
      if (result.first == 401 || result.first == 403) {
        QuickWidgetSecureStore.clearSessionTokenIfMatches(this, token)
        CifraQuickWidgetProvider.updateAll(this)
      }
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
    statusView.text = "O widget precisa estar conectado à sua conta."
    transcriptView.text = "Abra o CifraWealth, entre na sua conta e configure os favoritos do widget."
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
      "gastei", "paguei", "comprei", "desembolsei", "saquei", "retirei",
      "enviei", "transferi", "pix enviado", "despesa", "compra"
    )
    val incomeActions = listOf(
      "recebi", "ganhei", "entrou", "depositaram", "pix recebido",
      "transferencia recebida", "receita", "salario", "rendimento", "vendi"
    )
    fun containsAction(actions: List<String>): Boolean =
      actions.any { Regex("\\b" + Regex.escape(it) + "\\b").containsMatchIn(transcript) }

    val expense = containsAction(expenseActions)
    val income = containsAction(incomeActions)
    if (expense && income) return null to "Diga apenas uma movimentação por vez: receita ou despesa."
    if (!expense && !income) return null to "Não identifiquei se é receita ou despesa. Ex.: “Gastei 32 reais no almoço”."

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
    val prefix = Regex("""\br\$\s*($numeric)$scale\b""").find(transcript)
    if (prefix != null) return parseBrazilianNumber(prefix.groupValues[1], prefix.groupValues.getOrNull(2))

    val suffix = Regex("""\b($numeric)$scale\s*(?:real|reais)\b""").find(transcript)
    if (suffix != null) return parseBrazilianNumber(suffix.groupValues[1], suffix.groupValues.getOrNull(2))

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
      if (wordAmount != null) return wordAmount
    }

    val matches = Regex("\\b($numeric)$scale\\b").findAll(transcript).toList()
    if (matches.size != 1) return null
    return parseBrazilianNumber(matches[0].groupValues[1], matches[0].groupValues.getOrNull(2))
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
      "eu", "gastei", "paguei", "comprei", "desembolsei", "saquei", "retirei",
      "enviei", "transferi", "recebi", "ganhei", "entrou", "depositaram",
      "vendi", "fiz", "foi", "lance", "lancar", "registrar", "registra",
      "despesa", "receita", "compra", "pix", "transferencia",
      "real", "reais", "r$", "centavo", "centavos", "de", "do", "da", "dos",
      "das", "no", "na", "nos", "nas", "em", "com", "para", "pra", "por",
      "a", "o", "as", "os", "um", "uma", "uns", "umas", "hoje", "ontem",
      "anteontem", "e"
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
