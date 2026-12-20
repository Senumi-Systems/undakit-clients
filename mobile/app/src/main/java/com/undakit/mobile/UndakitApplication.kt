package com.undakit.mobile

import android.app.Application
import com.undakit.mobile.core.config.InstanceStore
import com.undakit.mobile.core.contracts.EngineContractDecoder
import com.undakit.mobile.core.database.UndakitDatabase
import com.undakit.mobile.core.network.UndakitHttpClient
import com.undakit.mobile.core.security.SecretVault
import com.undakit.mobile.data.WorkspaceRepository
import com.undakit.mobile.domain.model.Scope

class UndakitApplication : Application() {
    lateinit var instanceStore: InstanceStore
        private set
    lateinit var vault: SecretVault
        private set
    lateinit var workspace: WorkspaceRepository
        private set

    override fun onCreate() {
        super.onCreate()
        instanceStore = InstanceStore(this)
        vault = SecretVault(this)
        workspace = WorkspaceRepository(UndakitHttpClient(vault), UndakitDatabase.get(this), vault, EngineContractDecoder.fromAssets(this), ::isActiveScope)
    }

    fun activateScope(scope: Scope) {
        getSharedPreferences("undakit_session", MODE_PRIVATE).edit()
            .putString("active_scope", scope.key)
            .putString("active_tenant_id", scope.businessScope.tenantId)
            .putString("active_scope_kind", scope.businessScope.kind)
            .putString("active_legal_entity_id", scope.businessScope.legalEntityId)
            .apply()
    }

    fun isActiveScope(scope: Scope): Boolean = getSharedPreferences("undakit_session", MODE_PRIVATE).getString("active_scope", null) == scope.key
}
