package com.undakit.mobile.app

import android.app.Application
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import com.undakit.mobile.data.offline.FormPayloadSerializer
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.undakit.mobile.UndakitApplication
import com.undakit.mobile.core.contracts.EngineApplicationCatalog
import com.undakit.mobile.core.contracts.EngineOperationReceipt
import com.undakit.mobile.core.contracts.EnginePublishedOperation
import com.undakit.mobile.core.contracts.EnginePublishedProjection
import com.undakit.mobile.core.contracts.EnginePublishedQuery
import com.undakit.mobile.core.contracts.EngineQueryPage
import com.undakit.mobile.core.contracts.EngineWorkflowInstance
import com.undakit.mobile.core.contracts.EngineWorkflowDefinitionRef
import com.undakit.mobile.core.database.OfflineIntentEntity
import com.undakit.mobile.domain.model.Branding
import com.undakit.mobile.domain.model.CurrentUser
import com.undakit.mobile.domain.model.DocTypeNavItem
import com.undakit.mobile.domain.model.FieldSchema
import com.undakit.mobile.domain.model.FieldConstraint
import com.undakit.mobile.domain.model.ModuleGroup
import com.undakit.mobile.domain.model.NavigationConfig
import com.undakit.mobile.domain.model.Scope
import com.undakit.mobile.domain.model.BusinessScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import androidx.work.workDataOf
import com.undakit.mobile.OutboxSyncWorker
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import android.net.Uri
import com.undakit.mobile.BuildConfig

private fun parseJsonValue(raw: String): Any {
    val parser = org.json.JSONTokener(raw)
    val value = parser.nextValue()
    require(parser.nextClean() == '\u0000') { "Input must contain exactly one JSON value" }
    return value
}

private fun offlineState(value: Boolean): Boolean = BuildConfig.OFFLINE_FEATURE_ENABLED && value

data class AppState(
    val stage: AppStage = AppStage.SERVER,
    val serverUrl: String = "",
    val siteRef: String = "",
    val message: String? = null,
    val busy: Boolean = false,
    val user: CurrentUser? = null,
    val navigation: NavigationConfig? = null,
    val publishedCatalog: EngineApplicationCatalog? = null,
    val availableEntityChoices: List<BusinessScope> = emptyList(),
    val selectedPublishedQuery: EnginePublishedQuery? = null,
    val selectedProjection: EnginePublishedProjection? = null,
    val selectedPublishedOperation: EnginePublishedOperation? = null,
    val publishedPage: EngineQueryPage? = null,
    val selectedPublishedRow: JSONObject? = null,
    val publishedQueryInput: String = "{}",
    val operationInput: String = "{}",
    val operationIdempotencyKey: String = "",
    val operationMayHaveRun: Boolean = false,
    val operationReceipt: EngineOperationReceipt? = null,
    val surfaceLoading: Boolean = false,
    val surfaceError: String? = null,
    val tenantBranding: Branding? = null,
    val themeMode: String = "system",
    val section: String = "Home",
    val selectedDoctype: DocTypeNavItem? = null,
    val selectedRecord: JSONObject? = null,
    val detailLoading: Boolean = false,
    val detailLinkLabels: Map<String, String> = emptyMap(),
    val records: List<JSONObject> = emptyList(),
    val schemaFields: List<FieldSchema> = emptyList(),
    val childSchemas: Map<String, List<FieldSchema>> = emptyMap(),
    val titleField: String = "name",
    val doctypeManifest: JSONObject? = null,
    val listSearch: String = "",
    val linkOptions: Map<String, List<JSONObject>> = emptyMap(),
    val linkTitleFields: Map<String, String> = emptyMap(),
    val linkLoading: Set<String> = emptySet(),
    val linkErrors: Map<String, String> = emptyMap(),
    val userLabels: Map<String, String> = emptyMap(),
    val editingRecord: JSONObject? = null,
    val formValues: Map<String, Any?> = emptyMap(),
    val formOpen: Boolean = false,
    val resolvingMutationId: String? = null,
    val requests: List<JSONObject> = emptyList(),
    val workflowInstances: List<EngineWorkflowInstance> = emptyList(),
    val workflowDefinitions: List<EngineWorkflowDefinitionRef> = emptyList(),
    val workflowHistory: Map<String, List<JSONObject>> = emptyMap(),
    val workflowBusy: Boolean = false,
    val workflowError: String? = null,
    val offline: Boolean = false,
    val offlineIntents: List<OfflineIntentEntity> = emptyList(),
    val posManifest: JSONObject? = null,
    val posLoading: Boolean = false,
    val posProducts: List<JSONObject> = emptyList(),
    val posCategories: Map<String, String> = emptyMap(),
    val posCart: Map<String, PosCartLine> = emptyMap(),
    val posSaving: Boolean = false,
    val posPaymentMethod: String = "cash",
    val analyticsCatalog: JSONObject? = null,
    val savedReports: List<JSONObject> = emptyList(),
    val reportResult: JSONObject? = null,
    val reportLoading: Boolean = false,
    val reportError: String? = null,
    val selectedReportName: String = "",
    val selectedAnalyticsModel: String = "",
    val selectedAnalyticsMeasure: String = "",
    val reportWindowDays: Int = 30,
)
data class PosCartLine(val product: JSONObject, val quantity: Int)
enum class AppStage { SERVER, LOGIN, WORKSPACE }

class AppViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application as UndakitApplication
    private val _state = MutableStateFlow(AppState(serverUrl = app.instanceStore.current().origin, siteRef = app.instanceStore.current().siteRef.orEmpty()))
    val state: StateFlow<AppState> = _state.asStateFlow()
    private var scope: Scope? = null
    private var recordRowsJob: Job? = null
    private var offlineIntentsJob: Job? = null
    private val connectivityManager = app.getSystemService(ConnectivityManager::class.java)
    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            app.workspace.networkAvailable = true
        }
        override fun onLost(network: Network) { if (BuildConfig.OFFLINE_FEATURE_ENABLED) app.workspace.markNetworkUnavailable() }
    }

    init {
        val connected = connectivityManager.activeNetwork?.let { connectivityManager.getNetworkCapabilities(it)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) } == true
        if (!connected && BuildConfig.OFFLINE_FEATURE_ENABLED) app.workspace.markNetworkUnavailable()
        viewModelScope.launch { app.workspace.offline.collect { offline -> _state.update { it.copy(offline = offlineState(offline)) } } }
        restoreCachedSession()
        if (BuildConfig.OFFLINE_FEATURE_ENABLED) runCatching { connectivityManager.registerDefaultNetworkCallback(networkCallback) }
    }

    override fun onCleared() {
        runCatching { connectivityManager.unregisterNetworkCallback(networkCallback) }
        super.onCleared()
    }

    fun connect(url: String, site: String) = viewModelScope.launch {
        _state.update { it.copy(busy = true, message = null) }
        try {
            val instance = app.instanceStore.save(url, site)
            val temporaryScope = Scope(instance.id, instance.origin, instance.siteRef, "")
            app.workspace.probe(temporaryScope)
            _state.update { it.copy(serverUrl = instance.origin, siteRef = instance.siteRef.orEmpty(), stage = AppStage.LOGIN, message = "Server is reachable. Sign in to continue.", busy = false) }
        } catch (error: Exception) {
            if (error is IllegalArgumentException) {
                _state.update { it.copy(stage = AppStage.SERVER, busy = false, message = error.message) }
                return@launch
            }
            val unauthorized = (error as? com.undakit.mobile.domain.model.UndakitError)?.status == 401
            _state.update { it.copy(serverUrl = url, siteRef = site, stage = AppStage.LOGIN, busy = false, message = if (unauthorized) null else error.message ?: "Could not reach this server") }
        }
    }

    fun goToLogin(url: String, site: String) {
        try {
            val instance = app.instanceStore.save(url, site)
            _state.update { it.copy(serverUrl = instance.origin, siteRef = instance.siteRef.orEmpty(), stage = AppStage.LOGIN, message = null) }
        } catch (error: Exception) { _state.update { it.copy(message = error.message) } }
    }

    fun requestMagicLink(email: String) = viewModelScope.launch {
        _state.update { it.copy(busy = true, message = null) }
        try {
            val instance = app.instanceStore.current()
            require(!instance.siteRef.isNullOrBlank()) { "Enter a Site ID before requesting a sign-in link" }
            app.workspace.requestMagicLink(Scope(instance.id, instance.origin, instance.siteRef, ""), email)
            _state.update { it.copy(busy = false, message = "If that account can sign in, a link will arrive by email.") }
        } catch (error: Exception) { _state.update { it.copy(busy = false, message = error.message ?: "Could not request a sign-in link") } }
    }

    fun acceptMagicLink(uri: Uri?) = viewModelScope.launch {
        val token = uri?.getQueryParameter("magic_token")?.takeIf(String::isNotBlank) ?: return@launch
        _state.update { it.copy(busy = true, message = null) }
        try {
            val instance = app.instanceStore.current()
            val incomingOrigin = "${uri.scheme}://${uri.authority}"
            val incomingSite = Regex("^/s/([^/]+)/workspace/auth/login/?$").matchEntire(uri.path.orEmpty())?.groupValues?.get(1)
            require(incomingOrigin.equals(instance.origin.trimEnd('/'), ignoreCase = true) && incomingSite == instance.siteRef) {
                "This sign-in link belongs to a different server or site. Configure its workspace first."
            }
            val loginScope = Scope(instance.id, instance.origin, instance.siteRef, "")
            val user = parseUser(app.workspace.verifyMagicLink(loginScope, token))
            scope = Scope(instance.id, instance.origin, instance.siteRef, user.name)
            val activeScope = scope!!
            observeOfflineIntents(activeScope)
            app.workspace.bindAnonymousSession(loginScope, activeScope)
            app.activateScope(activeScope)
            app.getSharedPreferences("undakit_session", 0).edit().putString("last_user", user.name).putString("last_email", user.email).putString("last_full_name", user.fullName).apply()
            _state.update { it.copy(stage = AppStage.WORKSPACE, user = user, busy = false, message = null, offline = false) }
            loadWorkspace()
        } catch (error: Exception) { _state.update { it.copy(stage = AppStage.LOGIN, busy = false, message = error.message ?: "This sign-in link is invalid or expired") } }
    }

    fun selectSection(section: String) {
        _state.update { it.copy(section = section, selectedDoctype = null, selectedRecord = null, editingRecord = null, formOpen = false, formValues = emptyMap(), selectedPublishedQuery = null, selectedProjection = null, selectedPublishedOperation = null, publishedPage = null, selectedPublishedRow = null, operationReceipt = null, surfaceError = null) }
        when (section) { "Requests" -> { loadRequests(); loadWorkflowInstances() }; "Work" -> loadWorkspace(); "Reports" -> loadAnalytics() }
    }

    fun switchBusinessScope(target: BusinessScope) {
        val current = scope ?: return
        if (current.businessScope == target) return
        val next = current.copy(businessScope = target)
        scope = next
        app.activateScope(next)
        observeOfflineIntents(next)
        _state.update {
            it.copy(
                publishedCatalog = null,
                selectedPublishedQuery = null,
                selectedProjection = null,
                selectedPublishedOperation = null,
                publishedPage = null,
                surfaceError = null,
                message = null,
            )
        }
        loadWorkspace()
    }

    fun openPublishedQuery(query: EnginePublishedQuery) {
        _state.update { it.copy(section = "Work", selectedPublishedQuery = query, selectedProjection = null, publishedPage = null, selectedPublishedRow = null, publishedQueryInput = "{}", surfaceError = null) }
        runPublishedQuery()
    }

    fun setPublishedQueryInput(value: String) = _state.update { it.copy(publishedQueryInput = value, surfaceError = null) }

    fun runPublishedQuery(cursor: String? = null) = viewModelScope.launch {
        val active = scope ?: return@launch
        val current = _state.value
        val catalog = current.publishedCatalog ?: return@launch
        val query = current.selectedPublishedQuery ?: return@launch
        _state.update { it.copy(surfaceLoading = true, surfaceError = null, selectedPublishedRow = null) }
        try {
            val input = parseJsonValue(current.publishedQueryInput)
            val page = app.workspace.publishedQuery(active, catalog, query, input, cursor)
            _state.update { it.copy(publishedPage = page, surfaceLoading = false) }
        } catch (error: Exception) {
            _state.update { it.copy(surfaceLoading = false, surfaceError = error.message ?: "Published query is unavailable") }
        }
    }

    fun openPublishedProjection(projection: EnginePublishedProjection) = viewModelScope.launch {
        val active = scope ?: return@launch
        val catalog = _state.value.publishedCatalog ?: return@launch
        _state.update { it.copy(section = "Work", selectedPublishedQuery = null, selectedProjection = projection, publishedPage = null, selectedPublishedRow = null, surfaceLoading = true, surfaceError = null) }
        try {
            val page = app.workspace.publishedProjection(active, catalog, projection)
            _state.update { it.copy(publishedPage = page, surfaceLoading = false) }
        } catch (error: Exception) {
            _state.update { it.copy(surfaceLoading = false, surfaceError = error.message ?: "Published projection is unavailable") }
        }
    }

    fun openPublishedOperation(operation: EnginePublishedOperation) {
        _state.update { it.copy(section = "Work", selectedPublishedQuery = null, selectedProjection = null, selectedPublishedOperation = operation, operationInput = "{}", operationIdempotencyKey = java.util.UUID.randomUUID().toString(), operationMayHaveRun = false, operationReceipt = null, surfaceError = null) }
    }

    fun startNewPublishedOperation() {
        _state.update { it.copy(operationInput = "{}", operationIdempotencyKey = java.util.UUID.randomUUID().toString(), operationMayHaveRun = false, operationReceipt = null, surfaceError = null) }
    }

    fun closePublishedSurface() = _state.update { it.copy(selectedPublishedQuery = null, selectedProjection = null, selectedPublishedOperation = null, publishedPage = null, selectedPublishedRow = null, operationReceipt = null, surfaceError = null) }

    fun selectPublishedRow(row: JSONObject?) = _state.update { it.copy(selectedPublishedRow = row) }

    fun setOperationInput(value: String) = _state.update { it.copy(operationInput = value, surfaceError = null) }

    fun executePublishedOperation(operation: EnginePublishedOperation) = viewModelScope.launch {
        val active = scope ?: return@launch
        val catalog = _state.value.publishedCatalog ?: return@launch
        _state.update { it.copy(surfaceLoading = true, surfaceError = null, operationReceipt = null) }
        try {
            val input = parseJsonValue(_state.value.operationInput)
            val idempotencyKey = _state.value.operationIdempotencyKey.ifBlank { java.util.UUID.randomUUID().toString() }
            _state.update { it.copy(operationIdempotencyKey = idempotencyKey, operationMayHaveRun = true) }
            if (BuildConfig.OFFLINE_FEATURE_ENABLED && !app.workspace.networkAvailable && operation.offlineEligible && operation.availability == "available") {
                app.workspace.queuePublishedIntent(active, catalog, operation, input, idempotencyKey)
                enqueueIntentSync(active)
                _state.update { it.copy(surfaceLoading = false, operationMayHaveRun = false, surfaceError = null, message = "Action saved on this device. It will sync when connected.") }
                return@launch
            }
            val receipt = app.workspace.submitPublishedOperation(active, catalog, operation, input, idempotencyKey)
            _state.update { it.copy(operationReceipt = receipt, surfaceLoading = false, operationMayHaveRun = receipt.status in setOf("accepted", "running", "outcome_unknown"), surfaceError = if (receipt.status in setOf("rejected", "conflict", "failed", "outcome_unknown")) receipt.errorMessage ?: "Operation status: ${receipt.status}" else null) }
        } catch (error: Exception) {
            val uncertain = (error as? com.undakit.mobile.domain.model.UndakitError)?.retryable == true
            if (BuildConfig.OFFLINE_FEATURE_ENABLED && uncertain && operation.offlineEligible && operation.availability == "available") {
                try {
                    app.workspace.queuePublishedIntent(active, catalog, operation, parseJsonValue(_state.value.operationInput), _state.value.operationIdempotencyKey)
                    enqueueIntentSync(active)
                    _state.update { it.copy(surfaceLoading = false, operationMayHaveRun = true, surfaceError = "The result is uncertain. The saved intent will recover by the same idempotency key.") }
                    return@launch
                } catch (_: Exception) { /* Keep the original uncertainty visible if durable storage failed. */ }
            }
            _state.update { it.copy(surfaceLoading = false, operationMayHaveRun = uncertain, surfaceError = if (uncertain) "The response was not received. The action may have run; check its receipt before retrying." else error.message ?: "The action was not accepted") }
        }
    }

    private fun enqueueIntentSync(active: Scope) {
        val request = OneTimeWorkRequestBuilder<OutboxSyncWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setInputData(workDataOf("scope_key" to active.key)).build()
        WorkManager.getInstance(app).enqueueUniqueWork("offline-intents:${active.key}", ExistingWorkPolicy.APPEND_OR_REPLACE, request)
    }

    private fun observeOfflineIntents(active: Scope) {
        offlineIntentsJob?.cancel()
        offlineIntentsJob = viewModelScope.launch {
            app.workspace.observePublishedIntents(active).collect { rows ->
                if (scope?.key == active.key) _state.update { it.copy(offlineIntents = if (BuildConfig.OFFLINE_FEATURE_ENABLED) rows else emptyList()) }
            }
        }
    }

    fun syncOfflineIntents() {
        val active = scope ?: return
        val catalog = _state.value.publishedCatalog ?: return
        viewModelScope.launch {
            _state.update { it.copy(busy = true, message = null) }
            val result = runCatching { app.workspace.syncPublishedIntents(active, catalog) }.getOrNull()
            _state.update { it.copy(busy = false, message = result?.error?.message ?: if (result == null) "Could not sync saved actions" else "Sync checked ${result.acknowledged} completed action(s)") }
        }
    }

    fun recoverPublishedOperation() = viewModelScope.launch {
        val active = scope ?: return@launch
        val catalog = _state.value.publishedCatalog ?: return@launch
        val operation = _state.value.selectedPublishedOperation ?: return@launch
        _state.update { it.copy(surfaceLoading = true, surfaceError = null) }
        try {
            val receipt = app.workspace.lookupPublishedOperation(active, catalog, operation, _state.value.operationIdempotencyKey)
            _state.update { it.copy(operationReceipt = receipt, surfaceLoading = false, operationMayHaveRun = receipt == null || receipt.status in setOf("accepted", "running", "outcome_unknown"), surfaceError = if (receipt == null) "No receipt is recorded for this intent yet. Retry only with the same input and key." else null) }
        } catch (error: Exception) {
            _state.update { it.copy(surfaceLoading = false, operationMayHaveRun = true, surfaceError = error.message ?: "Could not check the operation receipt") }
        }
    }

    fun selectSavedReport(name: String) {
        _state.update { it.copy(selectedReportName = name, reportError = null) }
        runAnalyticsQuery()
    }

    fun selectAnalyticsMeasure(model: String, measure: String) {
        _state.update { it.copy(selectedReportName = "", selectedAnalyticsModel = model, selectedAnalyticsMeasure = measure, reportError = null) }
        runAnalyticsQuery()
    }

    fun setReportWindow(days: Int) {
        _state.update { it.copy(reportWindowDays = days, reportError = null) }
        runAnalyticsQuery()
    }

    fun refreshAnalytics() = runAnalyticsQuery()

    private fun loadAnalytics() = viewModelScope.launch {
        val active = scope ?: return@launch
        _state.update { it.copy(reportLoading = true, reportError = null) }
        try {
            val catalog = app.workspace.analyticsCatalog(active)
            val catalogCached = app.workspace.lastResponseWasCached
            val saved = app.workspace.analyticsReports(active)
            val reportsCached = app.workspace.lastResponseWasCached
            val models = catalog.optJSONArray("models") ?: JSONArray()
            val firstModel = models.optJSONObject(0) ?: JSONObject()
            val firstMeasure = firstModel.optJSONArray("measures")?.optJSONObject(0) ?: JSONObject()
            val defaultReport = saved.optJSONObject(0)?.optString("name").orEmpty()
            _state.update { it.copy(
                analyticsCatalog = catalog,
                savedReports = (0 until saved.length()).mapNotNull(saved::optJSONObject),
                selectedReportName = it.selectedReportName.ifBlank { defaultReport },
                selectedAnalyticsModel = it.selectedAnalyticsModel.ifBlank { firstModel.optString("name") },
                selectedAnalyticsMeasure = it.selectedAnalyticsMeasure.ifBlank { firstMeasure.optString("name") },
                offline = offlineState(it.offline || catalogCached || reportsCached),
            ) }
            runAnalyticsQuery(active)
        } catch (error: Exception) {
            _state.update { it.copy(reportLoading = false, reportError = error.message ?: "Could not load reporting") }
        }
    }

    private fun runAnalyticsQuery() = viewModelScope.launch { runAnalyticsQuery(scope ?: return@launch) }

    private suspend fun runAnalyticsQuery(active: Scope) {
        val current = _state.value
        _state.update { it.copy(reportLoading = true, reportError = null) }
        try {
            val end = LocalDate.now()
            val start = end.minusDays((current.reportWindowDays - 1).toLong())
            val time = JSONObject().put("from", start.toString()).put("to", end.toString()).put("granularity", "day")
            val saved = current.savedReports.firstOrNull { it.optString("name") == current.selectedReportName }
            val result = if (saved != null) {
                app.workspace.executeReport(active, saved.optString("name"), JSONObject().put("time", time).put("queries", JSONArray()))
                    .optJSONObject("result") ?: JSONObject()
            } else {
                val query = JSONObject()
                    .put("model", current.selectedAnalyticsModel)
                    .put("measures", JSONArray().put(current.selectedAnalyticsMeasure))
                val model = current.analyticsCatalog?.optJSONArray("models")?.let { models -> (0 until models.length()).mapNotNull(models::optJSONObject).firstOrNull { it.optString("name") == current.selectedAnalyticsModel } }
                model?.optString("time_dimension")?.takeIf(String::isNotBlank)?.let { query.put("dimensions", JSONArray().put(it)) }
                app.workspace.queryAnalytics(active, JSONObject().put("queries", JSONArray().put(query)).put("time", time).put("limit", 100))
            }
            val cached = app.workspace.lastResponseWasCached
            _state.update { it.copy(reportResult = result, reportLoading = false, reportError = null, offline = offlineState(it.offline || cached)) }
        } catch (error: Exception) {
            _state.update { it.copy(reportLoading = false, reportError = error.message ?: "Could not run this report") }
        }
    }

    private fun loadPosCatalog() = viewModelScope.launch {
        val active = scope ?: return@launch
        _state.update { it.copy(message = null, posLoading = true) }
        try {
            val manifest = _state.value.posManifest ?: app.workspace.pageManifest(active, "/pos")
            val spec = manifest.optJSONObject("spec") ?: JSONObject()
            val resources = spec.optJSONArray("resources") ?: JSONArray()
            val sourceDoctype = resources.optJSONObject(0)?.optJSONObject("params")?.optString("doctype").orEmpty().ifBlank { "Product" }
            val components = spec.optJSONObject("layout")?.optJSONArray("children") ?: JSONArray()
            val componentRows = (0 until components.length()).mapNotNull { components.optJSONObject(it) }
            val productComponent = componentRows.firstOrNull { it.optString("component") == "product_grid" }
            val categoryComponent = (0 until components.length()).mapNotNull { components.optJSONObject(it) }.firstOrNull { it.optString("component") == "category_tabs" }
            val productRoute = resourceRoute(sourceDoctype)
            val products = app.workspace.records(active, productRoute)
            val productsCached = app.workspace.lastResponseWasCached
            val productSchema = app.workspace.schema(active, productRoute)
            val productSchemaCached = app.workspace.lastResponseWasCached
            val productRows = (0 until products.length()).mapNotNull { products.optJSONObject(it) }
            val productFields = parseFields(productSchema)
            val groupField = categoryComponent?.optJSONObject("props")?.optJSONObject("bindings")?.optString("group_field").orEmpty()
                .ifBlank { productComponent?.optJSONObject("props")?.optJSONObject("bindings")?.optString("subtitle").orEmpty() }
            val groupSchema = productFields.firstOrNull { it.fieldname == groupField }
            val categoryDoctype = groupSchema?.takeIf { it.fieldtype == "Link" }?.options.orEmpty()
            val categoryNames: Map<String, String>
            var categoriesCached = false
            var categorySchemaCached = false
            if (categoryDoctype.isNotBlank()) {
                val categoryRoute = resourceRoute(categoryDoctype)
                val categoryRows = app.workspace.records(active, categoryRoute)
                categoriesCached = app.workspace.lastResponseWasCached
                val categorySchema = app.workspace.schema(active, categoryRoute)
                categorySchemaCached = app.workspace.lastResponseWasCached
                val titleField = categorySchema.optJSONObject("doctype")?.optString("title_field").orEmpty().ifBlank { "name" }
                categoryNames = (0 until categoryRows.length()).mapNotNull { categoryRows.optJSONObject(it) }
                    .filterNot { it.has("is_active") && (it.opt("is_active") == false || it.optString("is_active") == "0" || it.optString("is_active").equals("false", true)) }
                    .associate { category -> category.optString("name") to category.optString(titleField).ifBlank { category.optString("name") } }
            } else {
                categoryNames = productRows.mapNotNull { row -> row.optString(groupField).takeIf(String::isNotBlank) }.distinct().associateWith { it }
            }
            _state.update { it.copy(posManifest = manifest, posProducts = productRows, posCategories = categoryNames, posLoading = false, offline = offlineState(productsCached || productSchemaCached || categoriesCached || categorySchemaCached), message = null) }
        } catch (error: Exception) {
            _state.update { it.copy(posLoading = false, offline = offlineState(true), message = error.message ?: "Could not load the product catalogue") }
        }
    }

    fun refreshPosCatalog() = loadPosCatalog()

    fun addPosProduct(product: JSONObject) {
        val key = product.optString("name")
        val component = posComponent("product_grid")
        val bindings = component?.optJSONObject("props")?.optJSONObject("bindings") ?: JSONObject()
        val stockField = bindings.optString("badge").ifBlank { "stock_qty" }
        if (key.isBlank() || product.optInt(stockField, 1) <= 0) return
        _state.update { current ->
            val old = current.posCart[key]
            val maxStock = product.optInt(stockField, Int.MAX_VALUE).coerceAtLeast(1)
            val quantity = ((old?.quantity ?: 0) + 1).coerceAtMost(maxStock)
            current.copy(posCart = current.posCart + (key to PosCartLine(product, quantity)), message = null)
        }
    }

    fun changePosQuantity(productName: String, delta: Int) {
        _state.update { current ->
            val line = current.posCart[productName] ?: return@update current
            val next = line.quantity + delta
            if (next <= 0) current.copy(posCart = current.posCart - productName)
            else current.copy(posCart = current.posCart + (productName to line.copy(quantity = next)))
        }
    }

    fun clearPosCart() { _state.update { it.copy(posCart = emptyMap(), message = null) } }

    fun setPosPaymentMethod(method: String) { _state.update { it.copy(posPaymentMethod = method) } }

    fun completePosSale() = viewModelScope.launch {
        val active = scope ?: return@launch
        val current = _state.value
        val lines = current.posCart.values.toList()
        if (lines.isEmpty()) return@launch
        val productComponent = posComponent("product_grid")
        val priceField = productComponent?.optJSONObject("props")?.optJSONObject("bindings")?.optString("price").orEmpty().ifBlank { "selling_price" }
        val subtotal = lines.fold(java.math.BigDecimal.ZERO) { total, line ->
            total + line.product.optString(priceField, "0").toBigDecimalOrNull().orZero() * line.quantity.toBigDecimal()
        }
        val manifest = current.posManifest ?: return@launch
        val spec = manifest.optJSONObject("spec") ?: JSONObject()
        val components = spec.optJSONObject("layout")?.optJSONArray("children") ?: JSONArray()
        val paymentComponent = (0 until components.length()).mapNotNull { components.optJSONObject(it) }.firstOrNull { it.optString("component") == "payment_panel" }
            ?: return@launch _state.update { it.copy(message = "This POS view has no payment panel configured") }
        val componentId = paymentComponent.optString("id")
        val actions = paymentComponent.optJSONObject("props")?.optJSONArray("actions") ?: JSONArray()
        val saleAction = (0 until actions.length()).mapNotNull { actions.optJSONObject(it) }.firstOrNull {
            it.optString("type") == "create_transaction" && it.optJSONObject("config")?.optString("requires_operation_status").isNullOrBlank()
        } ?: return@launch _state.update { it.copy(message = "This POS view has no direct sale action configured") }
        val actionConfig = saleAction.optJSONObject("config") ?: JSONObject()
        val bindings = paymentComponent.optJSONObject("props")?.optJSONObject("bindings") ?: JSONObject()
        val methods = bindings.optString("methods").removePrefix("literal:").split(',').map { it.trim().lowercase() }.filter(String::isNotBlank)
        if (current.posPaymentMethod !in methods) return@launch _state.update { it.copy(message = "Choose a payment method configured for this register") }
        val lineFields = actionConfig.optJSONObject("line_fields") ?: JSONObject()
        val lineDefaults = actionConfig.optJSONObject("line_defaults") ?: JSONObject()
        val projectedItems = JSONArray()
        val cartItems = JSONArray().apply {
            lines.forEach { line ->
                val sourceValues = mapOf(
                    "product" to line.product.optString("name"),
                    "rate" to line.product.optString(priceField, "0"),
                    "unit_price" to line.product.optString(priceField, "0"),
                    "quantity" to line.quantity,
                    "discount_amount" to 0,
                    "tax_amount" to 0,
                )
                val projected = JSONObject()
                put(JSONObject().apply {
                    val keys = lineFields.keys()
                    while (keys.hasNext()) {
                        val destination = keys.next()
                        val source = lineFields.optString(destination, destination)
                        sourceValues[source]?.let { value -> put(source, value); projected.put(destination, value) }
                    }
                    val defaults = lineDefaults.keys()
                    while (defaults.hasNext()) {
                        val field = defaults.next()
                        if (!has(field)) put(field, lineDefaults.opt(field))
                        if (!projected.has(field)) projected.put(field, lineDefaults.opt(field))
                    }
                })
                val lineTotal = line.product.optString(priceField, "0").toBigDecimalOrNull().orZero() * line.quantity.toBigDecimal()
                val totalField = actionConfig.optJSONObject("totals")?.optJSONObject("lines")?.optString("line_total_field").orEmpty()
                if (totalField.isNotBlank()) projected.put(totalField, lineTotal.toPlainString())
                projectedItems.put(projected)
            }
        }
        val register = bindings.optString("register").removePrefix("literal:")
        val context = JSONObject()
            .put("cart", cartItems)
            .put("cashier", current.user?.email.orEmpty())
            .put("register", register)
            .put("sale_date", java.time.LocalDate.now().toString())
            .put("entry_source", "POS")
            .put("payment_method", when (current.posPaymentMethod) {
                "cash" -> "Cash"
                "card" -> "Card"
                "mpesa" -> "Mpesa"
                "mobile_money", "mobile" -> "Mobile Money"
                else -> current.posPaymentMethod.replaceFirstChar { it.uppercase() }
            })
            .put("total", subtotal.toPlainString())
            .put("reference", "POS-${java.util.UUID.randomUUID().toString().take(12).uppercase()}")
        actionConfig.optJSONObject("allowed_context_values")?.let { allowed ->
            val fields = allowed.keys()
            while (fields.hasNext()) {
                val field = fields.next()
                val choices = allowed.optJSONArray(field) ?: return@launch _state.update { it.copy(message = "The register rules need to be refreshed") }
                if ((0 until choices.length()).none { choices.optString(it) == context.optString(field) }) {
                    return@launch _state.update { it.copy(message = "This checkout option is not available for this register") }
                }
            }
        }
        val viewName = manifest.optJSONObject("metadata")?.optString("name").orEmpty()
        if (viewName.isBlank() || componentId.isBlank() || saleAction.optString("id").isBlank()) return@launch _state.update { it.copy(message = "The POS view action configuration is incomplete") }
        val actionId = saleAction.optString("id")
        val idempotencyPrefix = actionConfig.optString("idempotency_prefix").ifBlank { "view-action:$actionId" }
        val idempotencyKey = "$idempotencyPrefix:${context.optString("reference")}"
        val actionRequest = JSONObject().put("view", viewName).put("component", componentId).put("context", context)
        _state.update { it.copy(posSaving = true, message = null) }
        val saleType = resourceRoute(actionConfig.optString("target_doctype").ifBlank { "Sale" })
        val projection = JSONObject(context.toString()).apply {
            remove("cart")
            put("items", projectedItems)
            put("_payment_state", "Pending confirmation")
            put("_payment_intent", JSONObject().put("amount", subtotal.toPlainString()).put("method", context.optString("payment_method")).put("register", register))
        }
        val quantityConfig = actionConfig.optJSONObject("related_quantity_updates")
        val stockField = quantityConfig?.optString("target_quantity_field")
            ?: productComponent?.optJSONObject("props")?.optJSONObject("bindings")?.optString("badge").orEmpty()
        val stockType = quantityConfig?.optString("target_doctype") ?: productComponent?.optString("source_doctype").orEmpty()
        val effect = if ((quantityConfig != null || actionConfig.optBoolean("decrement_stock")) && stockField.isNotBlank() && stockType.isNotBlank()) {
            JSONObject().put("doctype", resourceRoute(stockType)).put("quantity_field", stockField)
                .put("lines", JSONArray(lines.map { line -> JSONObject().put("name", line.product.optString("name")).put("quantity", line.quantity) }))
        } else null
        queueViewActionForSync(active, actionId, actionRequest, idempotencyKey, saleType, projection, effect)
    }

    private fun java.math.BigDecimal?.orZero() = this ?: java.math.BigDecimal.ZERO

    private suspend fun queueViewActionForSync(active: Scope, actionId: String, request: JSONObject, idempotencyKey: String, saleType: String, projection: JSONObject, effect: JSONObject?) {
        _state.update { it.copy(posSaving = false, message = "This POS action is not available offline until its module publishes an operation contract") }
    }

    private fun resourceRoute(doctype: String): String = _state.value.navigation?.modules?.flatMap { it.doctypes }
        ?.firstOrNull { it.name.equals(doctype, true) }?.resourceName
        ?: doctype.lowercase().replace(' ', '-')

    private fun posComponent(type: String): JSONObject? {
        val children = _state.value.posManifest?.optJSONObject("spec")?.optJSONObject("layout")?.optJSONArray("children") ?: return null
        return (0 until children.length()).mapNotNull { children.optJSONObject(it) }.firstOrNull { it.optString("component") == type }
    }

    fun openDoctype(item: DocTypeNavItem) = viewModelScope.launch {
        recordRowsJob?.cancel()
        _state.update { it.copy(selectedDoctype = item, selectedRecord = null, section = "Work", formOpen = false, formValues = emptyMap(), listSearch = "", busy = true, message = null) }
        val active = scope ?: return@launch
        try {
            throw IllegalStateException("This legacy record surface is read-only until its module publishes a query and operation")
            @Suppress("UNREACHABLE_CODE")
            val records = app.workspace.records(active, item.resourceName)
            val recordsCached = app.workspace.lastResponseWasCached
            val schema = app.workspace.schema(active, item.resourceName)
            val schemaCached = app.workspace.lastResponseWasCached
            val fields = parseFields(schema)
            val doctype = schema.optJSONObject("doctype")
            val route = "/" + item.name.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-')
            val manifest = runCatching { app.workspace.pageManifest(active, route) }.getOrNull()
            val manifestCached = app.workspace.lastResponseWasCached
            val recordList = (0 until records.length()).mapNotNull { i -> records.optJSONObject(i) }
            _state.update { it.copy(
                records = recordList,
                schemaFields = fields,
                titleField = doctype?.optString("title_field").orEmpty().ifBlank { "name" },
                doctypeManifest = manifest?.takeIf { it.has("spec") },
                busy = false,
                offline = offlineState(recordsCached || schemaCached || manifestCached),
            ) }
            observeRecordRows(active, item)
            resolveUserLabels(fields, recordList)
        } catch (error: Exception) { _state.update { it.copy(busy = false, offline = offlineState(true), message = error.message) } }
    }

    private fun observeRecordRows(active: Scope, item: DocTypeNavItem) {
        recordRowsJob?.cancel()
        recordRowsJob = viewModelScope.launch {
            app.workspace.observeRecords(active, item.resourceName).collect { rows ->
                _state.update { current ->
                    if (scope?.key != active.key || current.selectedDoctype?.resourceName != item.resourceName) current
                    else current.copy(records = rows, selectedRecord = current.selectedRecord?.let { selected ->
                        rows.firstOrNull { it.optString("_local_id") == selected.optString("_local_id") && selected.has("_local_id") || it.optString("name") == selected.optString("name") } ?: selected
                    })
                }
            }
        }
    }

    fun viewRecord(record: JSONObject) {
        val doctype = _state.value.selectedDoctype ?: return
        val name = record.optString("name")
        _state.update { it.copy(selectedRecord = record, editingRecord = null, formOpen = false, detailLoading = true, detailLinkLabels = emptyMap(), message = null) }
        viewModelScope.launch {
            val active = scope ?: return@launch
            try {
                val fullRecord = app.workspace.record(active, doctype.resourceName, name)
                _state.update { current ->
                    if (current.selectedRecord?.optString("name") != name) current
                    else current.copy(selectedRecord = fullRecord, detailLoading = false, offline = offlineState(current.offline || app.workspace.lastResponseWasCached))
                }
                val detailLabels = resolveDetailLinkLabels(active, fullRecord)
                _state.update { current -> if (current.selectedRecord?.optString("name") == name) current.copy(detailLinkLabels = detailLabels) else current }
                resolveUserLabels(_state.value.schemaFields, listOf(fullRecord))
            } catch (error: Exception) {
                _state.update { current ->
                    if (current.selectedRecord?.optString("name") != name) current
                    else current.copy(detailLoading = false, offline = offlineState(true), message = error.message ?: "Showing the saved list details")
                }
            }
        }
    }

    private suspend fun resolveDetailLinkLabels(active: Scope, record: JSONObject): Map<String, String> {
        val labels = mutableMapOf<String, String>()
        _state.value.schemaFields.filter { it.fieldtype == "Table" }.forEach { table ->
            val childType = table.options ?: return@forEach
            val childSchema = runCatching { app.workspace.schema(active, resourceRoute(childType)) }.getOrNull() ?: return@forEach
            val childFields = parseFields(childSchema)
            _state.update { it.copy(childSchemas = it.childSchemas + (childType to childFields)) }
            val rows = record.optJSONArray(table.fieldname) ?: return@forEach
            childFields.filter { it.fieldtype == "Link" && !it.options.isNullOrBlank() }.forEach { linkField ->
                val targetType = linkField.options ?: return@forEach
                val references = (0 until rows.length()).mapNotNull { index ->
                    rows.optJSONObject(index)?.optString(linkField.fieldname)?.takeIf(String::isNotBlank)
                }.distinct()
                if (references.isEmpty()) return@forEach
                val targetSchema = runCatching { app.workspace.schema(active, resourceRoute(targetType)) }.getOrNull()
                val titleField = targetSchema?.optJSONObject("doctype")?.optString("title_field").orEmpty().ifBlank { "name" }
                references.forEach { reference ->
                    val related = runCatching { app.workspace.record(active, resourceRoute(targetType), reference) }.getOrNull()
                    val label = related?.optString(titleField).orEmpty().ifBlank { reference }
                    labels["$targetType:$reference"] = label
                }
            }
        }
        return labels
    }
    fun closeRecordDetail() { _state.update { it.copy(selectedRecord = null, message = null) } }

    fun startNewRecord() {
        val defaults = _state.value.schemaFields.mapNotNull { field -> field.defaultValue?.let { field.fieldname to parseDefault(field.fieldtype, it) } }.toMap()
        _state.update { it.copy(selectedRecord = null, editingRecord = null, formValues = defaults, formOpen = true, resolvingMutationId = null, message = null) }
    }
    fun editRecord(record: JSONObject) {
        val values = _state.value.schemaFields.mapNotNull { field ->
            if (!record.has(field.fieldname) || record.isNull(field.fieldname)) null else field.fieldname to record.opt(field.fieldname)
        }.toMap()
        _state.update { it.copy(selectedRecord = record, editingRecord = record, formValues = values, formOpen = true, resolvingMutationId = null) }
    }
    fun updateField(name: String, value: Any?) = _state.update { it.copy(formValues = it.formValues + (name to value), message = null) }
    fun updateLinkedField(name: String, value: Any?) = _state.update { current ->
        val changed = current.schemaFields.firstOrNull { it.fieldname == name }
        var values = current.formValues + (name to value)
        if (changed?.fieldtype != "Link" && changed?.fieldtype != "Dynamic Link") {
            current.schemaFields.filter { it.fieldtype == "Dynamic Link" && it.options == name }.forEach { dynamic -> values = values + (dynamic.fieldname to null) }
            return@update current.copy(formValues = values, message = null)
        }
        val target = if (changed.fieldtype == "Dynamic Link") values[changed.options.orEmpty()]?.toString().orEmpty() else changed.options.orEmpty()
        val record = current.linkOptions[target].orEmpty().firstOrNull { it.optString("name") == value?.toString() }
        if (record == null) return@update current.copy(formValues = values, message = null)
        val linked = current.schemaFields.filter { it.linkedField?.startsWith("$name.") == true }.mapNotNull { field ->
            val source = field.linkedField?.substringAfter('.') ?: return@mapNotNull null
            if (!record.has(source) || record.isNull(source)) null else field.fieldname to record.opt(source)
        }.toMap()
        current.copy(formValues = values + linked, message = null)
    }
    fun loadChildSchema(doctype: String) = viewModelScope.launch {
        if (doctype.isBlank() || _state.value.childSchemas.containsKey(doctype)) return@launch
        val active = scope ?: return@launch
        try {
            val schema = app.workspace.schema(active, resourceRoute(doctype))
            _state.update { it.copy(childSchemas = it.childSchemas + (doctype to parseFields(schema))) }
        } catch (error: Exception) {
            _state.update { it.copy(message = error.message ?: "Could not load $doctype fields") }
        }
    }
    fun updateChildLinkedField(tableField: String, childDoctype: String, name: String, value: Any?) = _state.update { current ->
        val rows = (current.formValues[tableField] as? List<*>)?.mapNotNull { row ->
            when (row) {
                is JSONObject -> buildMap { val keys = row.keys(); while (keys.hasNext()) { val key = keys.next(); put(key, row.opt(key)) } }
                is Map<*, *> -> row.entries.associate { it.key.toString() to it.value }
                else -> null
            }
        }.orEmpty()
        val childFields = current.childSchemas[childDoctype].orEmpty()
        val changed = childFields.firstOrNull { it.fieldname == name }
        val target = changed?.options.orEmpty()
        val linkedFields = childFields.filter { it.linkedField?.startsWith("$name.") == true }
        val updatedRows = rows.map { row ->
            if (changed?.fieldtype != "Link" && changed?.fieldtype != "Dynamic Link") row
            else {
                var updated = row + (name to value)
                if (changed.fieldtype == "Dynamic Link") childFields.filter { it.fieldtype == "Dynamic Link" && it.options == name }.forEach { updated = updated + (it.fieldname to null) }
                val matchingLink = current.linkOptions[target].orEmpty().firstOrNull { it.optString("name") == value?.toString() }
                if (matchingLink != null) linkedFields.forEach { field ->
                    val source = field.linkedField?.substringAfter('.') ?: return@forEach
                    if (matchingLink.has(source) && !matchingLink.isNull(source)) updated = updated + (field.fieldname to matchingLink.opt(source))
                }
                updated
            }
        }
        current.copy(formValues = current.formValues + (tableField to updatedRows), message = null)
    }
    fun setListSearch(value: String) = _state.update { it.copy(listSearch = value) }

    fun loadLinkOptions(doctype: String) = viewModelScope.launch {
        if (doctype.isBlank() || _state.value.linkOptions.containsKey(doctype)) return@launch
        val active = scope ?: return@launch
        _state.update { it.copy(linkLoading = it.linkLoading + doctype, linkErrors = it.linkErrors - doctype) }
        try {
            val route = resourceRoute(doctype)
            val records = app.workspace.records(active, route)
            val schema = app.workspace.schema(active, route)
            val titleField = schema.optJSONObject("doctype")?.optString("title_field").orEmpty().ifBlank { "name" }
            val options = (0 until records.length()).mapNotNull { records.optJSONObject(it) }
            _state.update { it.copy(linkOptions = it.linkOptions + (doctype to options), linkTitleFields = it.linkTitleFields + (doctype to titleField), linkLoading = it.linkLoading - doctype) }
        } catch (error: Exception) {
            _state.update { it.copy(linkLoading = it.linkLoading - doctype, linkErrors = it.linkErrors + (doctype to (error.message ?: "Could not load choices."))) }
        }
    }

    private suspend fun resolveUserLabels(fields: List<FieldSchema>, records: List<JSONObject>) {
        val names = fields.filter { it.fieldtype == "User" || (it.fieldtype == "Link" && it.options.equals("User", true)) }
            .flatMap { field -> records.mapNotNull { record -> record.optString(field.fieldname).takeIf(String::isNotBlank) } }
            .distinct().take(100)
        if (names.isEmpty()) return
        val active = scope ?: return
        runCatching { app.workspace.userDirectory(active, names) }.onSuccess { users ->
            val labels = (0 until users.length()).mapNotNull { users.optJSONObject(it) }.associate { user ->
                val id = user.optString("name")
                id to user.optString("full_name").ifBlank { user.optString("email").ifBlank { id } }
            }
            _state.update { it.copy(userLabels = it.userLabels + labels, offline = offlineState(it.offline || app.workspace.lastResponseWasCached)) }
        }
    }

    fun submitRecord() = viewModelScope.launch {
        val active = scope ?: return@launch
        val doctype = _state.value.selectedDoctype ?: return@launch
        val values = _state.value.formValues
        val missing = _state.value.schemaFields.firstOrNull { field ->
            !field.hidden && isFieldVisible(field, values) && isFieldRequired(field, values) && (values[field.fieldname] == null || values[field.fieldname] == JSONObject.NULL || values[field.fieldname].toString().isBlank())
        }
        if (missing != null) { _state.update { it.copy(message = "${missing.label} is required") }; return@launch }
        val name = _state.value.editingRecord?.optString("name")?.takeIf(String::isNotBlank)
        val payload = FormPayloadSerializer.serialize(_state.value.schemaFields, values, _state.value.childSchemas, isNew = name == null)
        _state.update { it.copy(busy = true, message = null) }
        val idempotencyKey = java.util.UUID.randomUUID().toString()
        queueRecordForSync(active, doctype.resourceName, name, payload, idempotencyKey)
    }

    private suspend fun queueRecordForSync(active: Scope, doctype: String, name: String?, payload: JSONObject, idempotencyKey: String) {
        try {
            val titleField = _state.value.titleField
            val displayName = payload.optString(titleField).ifBlank { payload.optString("reference") }.ifBlank { null }
            val correction = _state.value.resolvingMutationId
            if (correction != null) throw IllegalStateException("This legacy record has no published operation contract for correction")
            else {
                throw IllegalStateException("This legacy record is read-only until its module publishes an operation contract")
            }
            _state.update {
                it.copy(busy = false, editingRecord = null, formOpen = false, formValues = emptyMap(),
                    message = "Saved")
            }
        } catch (error: Exception) {
            _state.update { it.copy(busy = false, message = error.message ?: "Could not save on this device") }
        }
    }

    fun backFromForm() = _state.update { it.copy(selectedRecord = it.editingRecord, editingRecord = null, formOpen = false, formValues = emptyMap(), message = null) }
    fun logout() = viewModelScope.launch {
        val previous = scope
        scope = null
        recordRowsJob?.cancel()
        offlineIntentsJob?.cancel()
        app.getSharedPreferences("undakit_session", 0).edit().clear().apply()
        _state.update { AppState(stage = AppStage.SERVER, serverUrl = app.instanceStore.current().origin, siteRef = app.instanceStore.current().siteRef.orEmpty()) }
        previous?.let { app.workspace.logout(it) }
    }

    private fun handleUnauthorized(error: Exception): Boolean {
        val status = (error as? com.undakit.mobile.domain.model.UndakitError)?.status
        if (status != 401 && status != 403) return false
        scope = null
        recordRowsJob?.cancel()
        offlineIntentsJob?.cancel()
        app.getSharedPreferences("undakit_session", 0).edit().clear().apply()
        _state.update {
            it.copy(
                stage = AppStage.LOGIN,
                user = null,
                busy = false,
                offline = false,
                message = "Your session has expired. Sign in again to continue.",
                publishedCatalog = null,
                navigation = null,
            )
        }
        return true
    }

    fun changeServer(url: String) = viewModelScope.launch {
        try {
            val old = app.instanceStore.current()
            val instance = app.instanceStore.save(url, old.siteRef)
            scope = null
            recordRowsJob?.cancel()
            app.getSharedPreferences("undakit_session", 0).edit().clear().apply()
            _state.update { AppState(stage = AppStage.LOGIN, serverUrl = instance.origin, siteRef = instance.siteRef.orEmpty(), message = "Sign in to this server. Saved work stays with its original workspace.") }
        } catch (error: Exception) {
            _state.update { it.copy(message = error.message ?: "Could not update server address") }
        }
    }

    fun restoreUsbServer() = viewModelScope.launch {
        if (scope?.origin != "http://localhost:8000") changeServer("http://localhost:8000")
    }

    private fun restoreCachedSession() = viewModelScope.launch {
        val saved = app.getSharedPreferences("undakit_session", 0)
        val userId = saved.getString("last_user", null) ?: return@launch
        val instance = app.instanceStore.current()
        if (instance.siteRef.isNullOrBlank()) {
            _state.update { it.copy(stage = AppStage.SERVER, message = "Enter a Site ID before signing in") }
            return@launch
        }
        val businessScope = runCatching {
            val kind = saved.getString("active_scope_kind", "tenant").orEmpty()
            if (kind == "legal_entity") com.undakit.mobile.domain.model.BusinessScope(
                saved.getString("active_tenant_id", null) ?: throw IllegalArgumentException("Missing tenant scope"),
                kind,
                saved.getString("active_legal_entity_id", null) ?: throw IllegalArgumentException("Missing legal entity scope"),
            ) else com.undakit.mobile.domain.model.BusinessScope(saved.getString("active_tenant_id", instance.siteRef).orEmpty())
        }.getOrElse { com.undakit.mobile.domain.model.BusinessScope(instance.siteRef.orEmpty()) }
        val restored = Scope(instance.id, instance.origin, instance.siteRef, userId, businessScope)
        scope = restored
        observeOfflineIntents(restored)
        app.activateScope(restored)
        // Restore the locally authenticated workspace immediately. Network validation runs separately.
        val cachedUser = CurrentUser(userId, saved.getString("last_email", "").orEmpty(), saved.getString("last_full_name", "Your workspace").orEmpty())
        _state.update { it.copy(stage = AppStage.WORKSPACE, user = cachedUser, offline = BuildConfig.OFFLINE_FEATURE_ENABLED && app.workspace.offline.value) }
        loadWorkspace()
        if (!app.workspace.networkAvailable) return@launch
        try {
            val user = parseUser(app.workspace.currentUser(restored))
            if (user.name != userId) throw IllegalStateException("Sign in again to sync this workspace")
            _state.update { it.copy(user = user) }
        } catch (error: Exception) {
            if (!handleUnauthorized(error)) {
                _state.update { it.copy(message = null) }
            }
        }
    }

    private fun loadWorkspace() = viewModelScope.launch {
        val active = scope ?: return@launch
        try {
            val catalog = app.workspace.publishedCatalog(active)
            val catalogCached = app.workspace.lastResponseWasCached
            val brandingResponse = runCatching { app.workspace.branding(active) }.getOrNull()
            val brandingJson = brandingResponse?.optJSONObject("branding") ?: brandingResponse
            val tenantBranding = brandingJson?.let { parseBranding(it) }
            val savedTheme = app.getSharedPreferences("undakit_preferences", 0).getString("theme_mode", null)
            val themeMode = (savedTheme ?: tenantBranding?.defaultMode ?: "system").lowercase()
            val entityChoices = (catalog.allowedEntityChoices + catalog.availableScopes.filter { it.kind == "legal_entity" }).distinct()
            _state.update { it.copy(navigation = null, publishedCatalog = catalog, availableEntityChoices = if (entityChoices.isNotEmpty()) entityChoices else it.availableEntityChoices, selectedPublishedQuery = null, selectedProjection = null, selectedPublishedOperation = null, publishedPage = null, tenantBranding = tenantBranding, themeMode = themeMode, posManifest = null, offline = offlineState(catalogCached || app.workspace.lastResponseWasCached), message = null, surfaceError = null) }
            if (BuildConfig.OFFLINE_FEATURE_ENABLED && app.workspace.hasPendingPublishedIntents(active)) enqueueIntentSync(active)
        } catch (error: Exception) {
            if (!handleUnauthorized(error)) {
                _state.update { it.copy(publishedCatalog = null, selectedPublishedQuery = null, selectedProjection = null, selectedPublishedOperation = null, publishedPage = null, offline = offlineState(true), message = null, surfaceError = error.message ?: "Published workspace catalog could not be loaded") }
            }
        }
    }

    private fun loadRequests() = viewModelScope.launch {
        val active = scope ?: return@launch
        try {
            val response = app.workspace.requests(active)
            val items = response.optJSONArray("items") ?: JSONArray()
            _state.update { it.copy(requests = (0 until items.length()).mapNotNull { i -> items.optJSONObject(i) }, offline = offlineState(app.workspace.lastResponseWasCached), message = null) }
        } catch (error: Exception) { _state.update { it.copy(offline = offlineState(true), message = error.message ?: "Could not load requests") } }
    }

    fun refreshRequests() { loadRequests(); loadWorkflowInstances() }

    fun respondToRequest(request: JSONObject, response: String) = viewModelScope.launch {
        val active = scope ?: return@launch
        val requestId = request.optString("id")
        val assignments = request.optJSONArray("assignments")
        val assignment = assignments?.let { rows -> (0 until rows.length()).mapNotNull(rows::optJSONObject).firstOrNull { it.optString("status") == "pending" } }
        val assignmentId = assignment?.optString("id").orEmpty()
        if (requestId.isBlank() || assignmentId.isBlank()) { _state.update { it.copy(message = "This request has no pending assignment to respond to") }; return@launch }
        val key = stableCommandKey("request:${requestId}:${request.optString("revision")}:$assignmentId:$response")
        _state.update { it.copy(workflowBusy = true, message = null) }
        try {
            val receipt = app.workspace.respondToRequest(active, requestId, assignmentId, request.optString("revision"), response, idempotencyKey = key)
            _state.update { it.copy(workflowBusy = false, message = "Response ${receipt.status.replace('_', ' ')}${receipt.continuationState?.let { state -> " · follow-up $state" }.orEmpty()}") }
            loadRequests()
        } catch (error: Exception) { _state.update { it.copy(workflowBusy = false, message = error.message ?: "Request response could not be confirmed") } }
    }

    private fun loadWorkflowInstances() = viewModelScope.launch {
        val active = scope ?: return@launch
        try {
            val instances = app.workspace.workflowInstances(active)
            _state.update { it.copy(workflowInstances = instances, workflowError = null) }
        } catch (error: Exception) { _state.update { it.copy(workflowError = error.message ?: "Workflow status is unavailable") } }
    }

    fun refreshWorkflowDefinitions() = viewModelScope.launch {
        val active = scope ?: return@launch
        try { _state.update { it.copy(workflowDefinitions = app.workspace.workflowDefinitions(active), workflowError = null) } }
        catch (error: Exception) { _state.update { it.copy(workflowError = error.message ?: "Workflow definitions are unavailable") } }
    }

    fun loadWorkflowHistory(id: String) = viewModelScope.launch {
        val active = scope ?: return@launch
        try {
            val result = app.workspace.workflowHistory(active, id)
            val entries = (0 until result.length()).mapNotNull { result.optJSONObject(it) }
            _state.update { it.copy(workflowHistory = it.workflowHistory + (id to entries), workflowError = null) }
        } catch (error: Exception) { _state.update { it.copy(workflowError = error.message ?: "Workflow history is unavailable") } }
    }

    fun startWorkflow(definition: EngineWorkflowDefinitionRef, subjectType: String, subjectId: String, idempotencyKey: String, onStarted: () -> Unit = {}) = viewModelScope.launch {
        val active = scope ?: return@launch
        _state.update { it.copy(workflowBusy = true, workflowError = null) }
        try {
            app.workspace.startWorkflow(active, definition.id, definition.version, subjectType, subjectId, idempotencyKey)
            _state.update { it.copy(workflowBusy = false, message = "Workflow started") }; onStarted(); loadWorkflowInstances()
        } catch (error: Exception) { _state.update { it.copy(workflowBusy = false, workflowError = error.message ?: "Workflow could not be started") } }
    }

    fun reconcileWorkflow(id: String, stepId: String, outcome: String, evidenceRef: String, reason: String) = viewModelScope.launch {
        val active = scope ?: return@launch
        _state.update { it.copy(workflowBusy = true, workflowError = null) }
        try {
            val revision = _state.value.workflowInstances.firstOrNull { it.id == id }?.revision ?: throw IllegalStateException("Refresh workflow status before reconciling")
            app.workspace.reconcileWorkflow(active, id, revision, stepId, outcome, evidenceRef, reason, stableCommandKey("reconcile:$id:$revision:$stepId:$outcome:$evidenceRef:$reason"))
            _state.update { it.copy(workflowBusy = false) }; loadWorkflowInstances()
        } catch (error: Exception) { _state.update { it.copy(workflowBusy = false, workflowError = error.message ?: "Workflow outcome could not be reconciled") } }
    }

    fun cancelWorkflow(id: String, reason: String) = viewModelScope.launch {
        val active = scope ?: return@launch
        _state.update { it.copy(workflowBusy = true, workflowError = null) }
        try {
            val revision = _state.value.workflowInstances.firstOrNull { it.id == id }?.revision ?: throw IllegalStateException("Refresh workflow status before cancelling")
            app.workspace.cancelWorkflow(active, id, revision, reason, stableCommandKey("cancel:$id:$revision:$reason"))
            _state.update { it.copy(workflowBusy = false) }; loadWorkflowInstances()
        } catch (error: Exception) { _state.update { it.copy(workflowBusy = false, workflowError = error.message ?: "Workflow could not be cancelled") } }
    }

    private fun stableCommandKey(command: String): String = java.util.UUID.nameUUIDFromBytes(command.toByteArray(Charsets.UTF_8)).toString()

    private fun parseUser(raw: JSONObject): CurrentUser {
        val obj = raw.optJSONObject("data") ?: raw
        val roles = obj.optJSONArray("roles") ?: JSONArray()
        return CurrentUser(obj.optString("name"), obj.optString("email"), obj.optString("full_name"), (0 until roles.length()).map { roles.optString(it) })
    }

    private fun parseNavigation(raw: JSONObject): NavigationConfig {
        val moduleArray = raw.optJSONArray("modules") ?: JSONArray()
        val modules = (0 until moduleArray.length()).mapNotNull { moduleArray.optJSONObject(it) }.map { module ->
            val docs = module.optJSONArray("doctypes") ?: JSONArray()
            val items = (0 until docs.length()).mapNotNull { docs.optJSONObject(it) }.map { item ->
                val name = item.optString("name")
                DocTypeNavItem(name, item.optString("resource_name", name), item.optString("label", name), item.optString("icon").ifBlank { null }, item.optBoolean("is_child"))
            }
            ModuleGroup(module.optString("module"), module.optString("label", module.optString("module")), items)
        }
        val brandingObj = raw.optJSONObject("branding")
        val user = raw.optJSONObject("user")?.let { obj -> CurrentUser(obj.optString("name"), obj.optString("email"), obj.optString("full_name"), jsonStringArray(obj.optJSONArray("roles"))) }
        return NavigationConfig(modules, brandingObj?.let(::parseBranding), user,
            jsonStringArray(raw.optJSONArray("admin_capabilities")), jsonStringArray(raw.optJSONArray("supported_capabilities")))
    }

    private fun parseBranding(raw: JSONObject) = Branding(
        appName = raw.optString("app_name", "Undakit"),
        primaryColor = raw.optString("primary_color").ifBlank { null },
        accentColor = raw.optString("accent_color").ifBlank { null },
        defaultMode = raw.optString("default_mode").ifBlank { null },
    )

    private fun parseFields(raw: JSONObject): List<FieldSchema> {
        val rows = raw.optJSONArray("fields") ?: raw.optJSONObject("doctype")?.optJSONArray("fields") ?: JSONArray()
        return (0 until rows.length()).mapNotNull { index -> rows.optJSONObject(index)?.let { index to it } }.mapNotNull { (index, field) ->
            val name = field.optString("fieldname").ifBlank { "_layout_$index" }
            FieldSchema(
                fieldname = name,
                label = field.optString("label", name),
                fieldtype = field.optString("fieldtype", "Data"),
                options = field.optString("options").ifBlank { null },
                reqd = field.optBoolean("reqd"),
                readOnly = field.optBoolean("read_only"),
                editableOnCreate = field.optBoolean("editable_on_create") ||
                    (raw.optJSONObject("doctype")?.optString("name") == "Product" && name == "stock_qty"),
                hidden = field.optBoolean("hidden"),
                collapsible = field.optBoolean("collapsible"),
                collapsed = field.optBoolean("collapsed"),
                dependsOn = field.optString("depends_on").ifBlank { null },
                mandatoryDependsOn = field.optString("mandatory_depends_on").ifBlank { null },
                description = field.optString("description").ifBlank { null },
                inListView = field.optBoolean("in_list_view"),
                linkedField = field.optString("linked_field").ifBlank { null },
                bold = field.optBoolean("bold"),
                accept = field.optString("accept").ifBlank { null },
                defaultValue = field.optString("default").ifBlank { null },
                constraints = field.optJSONArray("constraints")?.let { constraints ->
                    (0 until constraints.length()).mapNotNull { i -> constraints.optJSONObject(i)?.let { item ->
                        FieldConstraint(
                            type = item.optString("type"),
                            value = if (item.has("value") && !item.isNull("value")) item.opt("value")?.toString() else null,
                            values = item.optJSONArray("values")?.let { values -> (0 until values.length()).map(values::optString) }.orEmpty(),
                            pattern = item.optString("pattern").ifBlank { null },
                            message = item.optString("message"),
                            condition = item.optString("condition").ifBlank { null },
                        )
                    } }
                }.orEmpty(),
            )
        }
    }

    private fun parseDefault(fieldType: String, raw: String): Any? = when (fieldType) {
        "Check" -> raw == "1" || raw.equals("true", true)
        "Int" -> raw.toIntOrNull() ?: raw
        "Float", "Currency", "Percent" -> raw.toDoubleOrNull() ?: raw
        "Date" -> if (raw == "today" || raw == "__today__") java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date()) else raw
        else -> raw
    }

    private fun isFieldVisible(field: FieldSchema, values: Map<String, Any?>): Boolean =
        !field.hidden && evaluateFieldCondition(field.dependsOn, values, fallback = true)

    private fun isFieldRequired(field: FieldSchema, values: Map<String, Any?>): Boolean =
        field.reqd || evaluateFieldCondition(field.mandatoryDependsOn, values, fallback = false)

    private fun evaluateFieldCondition(condition: String?, values: Map<String, Any?>, fallback: Boolean): Boolean {
        if (condition.isNullOrBlank()) return fallback
        return condition.split(',').map(String::trim).filter(String::isNotBlank).all { token ->
            val expr = token.removePrefix("eval:").removePrefix("doc.")
            if (expr.startsWith('!')) return@all !isTruthy(values[expr.drop(1)])
            val comparator = listOf("==", "!=", ">=", "<=", ">", "<").firstOrNull(expr::contains)
            if (comparator == null) return@all isTruthy(values[expr])
            val parts = expr.split(comparator, limit = 2)
            val left = values[parts[0].trim()]
            val rawRight = parts[1].trim()
            val right: Any? = when {
                rawRight.equals("true", true) -> true
                rawRight.equals("false", true) -> false
                rawRight == "null" -> null
                rawRight.trim('"', '\'').toDoubleOrNull() != null -> rawRight.trim('"', '\'').toDouble()
                else -> rawRight.trim('"', '\'')
            }
            val leftNumber = left.toString().toDoubleOrNull()
            val rightNumber = right?.toString()?.toDoubleOrNull()
            val comparison = if (leftNumber != null && rightNumber != null) leftNumber.compareTo(rightNumber) else left.toString().compareTo(right?.toString().orEmpty(), ignoreCase = true)
            when (comparator) {
                "==" -> left == right || left?.toString() == right?.toString()
                "!=" -> !(left == right || left?.toString() == right?.toString())
                ">" -> comparison > 0
                "<" -> comparison < 0
                ">=" -> comparison >= 0
                "<=" -> comparison <= 0
                else -> false
            }
        }
    }

    private fun isTruthy(value: Any?): Boolean = when (value) {
        null -> false
        is Boolean -> value
        is Number -> value.toDouble() != 0.0
        is List<*> -> value.isNotEmpty()
        else -> value.toString().isNotBlank() && value.toString() != "0" && !value.toString().equals("false", true)
    }

    private fun jsonStringArray(array: JSONArray?): List<String> = array?.let { (0 until it.length()).map(it::optString) }.orEmpty()
}
