interface ImportMetaEnv {
  readonly VITE_BUILD_VERSION?: string
  readonly VITE_PUBLIC_APP_NAME?: string
  readonly VITE_CLOUD_WEB_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
