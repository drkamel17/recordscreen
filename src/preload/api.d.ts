import type { KamelRecApi } from './index'

declare global {
  interface Window {
    api: KamelRecApi
  }
}

export {}
