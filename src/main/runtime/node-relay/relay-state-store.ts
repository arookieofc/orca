import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type {
  RelayBrokerConfig,
  RelayChainRun,
  RelayTemplate
} from '../../../shared/node-relay/node-relay-types'
import { BUILTIN_RELAY_TEMPLATES } from './relay-default-templates'

export type RelayPersistedState = {
  config: RelayBrokerConfig
  templates: RelayTemplate[]
  chains: RelayChainRun[]
}

export const DEFAULT_BROKER_CONFIG: RelayBrokerConfig = {
  mode: 'local-mock',
  baseUrl: 'http://127.0.0.1:8080',
  token: '',
  pollIntervalMs: 2000
}

export function normalizeBrokerConfig(config: RelayBrokerConfig): RelayBrokerConfig {
  return {
    mode: config.mode,
    baseUrl: config.baseUrl.trim(),
    token: config.token.trim(),
    pollIntervalMs: Math.max(1000, Math.min(15_000, config.pollIntervalMs || 2000))
  }
}

export function mergeWithBuiltinTemplates(custom: RelayTemplate[]): RelayTemplate[] {
  const byId = new Map<string, RelayTemplate>()
  for (const tpl of BUILTIN_RELAY_TEMPLATES) {
    byId.set(tpl.id, tpl)
  }
  for (const tpl of custom) {
    byId.set(tpl.id, { ...tpl, builtin: BUILTIN_RELAY_TEMPLATES.some((b) => b.id === tpl.id) })
  }
  return [...byId.values()]
}

export class RelayStateStore {
  private readonly filePath: string | null
  state: RelayPersistedState
  private loadPromise: Promise<void> | null = null
  private writeChain: Promise<void> = Promise.resolve()

  constructor(stateDir: string | null) {
    this.filePath = stateDir ? join(stateDir, 'relay-state.json') : null
    this.state = {
      config: { ...DEFAULT_BROKER_CONFIG },
      templates: [...BUILTIN_RELAY_TEMPLATES],
      chains: []
    }
  }

  ensureLoaded(): Promise<void> {
    if (!this.filePath) {
      return Promise.resolve()
    }
    this.loadPromise ??= this.loadFromDisk()
    return this.loadPromise
  }

  private async loadFromDisk(): Promise<void> {
    if (!this.filePath) {
      return
    }
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: validated field-by-field immediately below with defaults and Array.isArray checks.
      const raw = JSON.parse(await readFile(this.filePath, 'utf8')) as Partial<RelayPersistedState>
      this.state = {
        config: normalizeBrokerConfig({ ...DEFAULT_BROKER_CONFIG, ...raw.config }),
        templates: mergeWithBuiltinTemplates(Array.isArray(raw.templates) ? raw.templates : []),
        chains: Array.isArray(raw.chains) ? raw.chains : []
      }
    } catch {
      this.state = {
        config: { ...DEFAULT_BROKER_CONFIG },
        templates: [...BUILTIN_RELAY_TEMPLATES],
        chains: []
      }
    }
  }

  async upsertTemplate(
    input: Omit<RelayTemplate, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
    ts: number
  ): Promise<RelayTemplate> {
    await this.ensureLoaded()
    const id = input.id?.trim() || `tpl-${randomUUID().slice(0, 8)}`
    const existing = this.state.templates.find((t) => t.id === id)
    const tpl: RelayTemplate = {
      id,
      name: input.name.trim(),
      description: input.description.trim(),
      builtin: existing?.builtin ?? false,
      maxHops: Math.max(1, Math.min(20, input.maxHops)),
      stages: input.stages,
      createdAt: existing?.createdAt ?? ts,
      updatedAt: ts
    }
    if (existing) {
      Object.assign(existing, tpl)
    } else {
      this.state.templates.push(tpl)
    }
    await this.save()
    return tpl
  }

  async deleteTemplate(id: string): Promise<boolean> {
    await this.ensureLoaded()
    const idx = this.state.templates.findIndex((t) => t.id === id)
    if (idx === -1 || this.state.templates[idx]?.builtin) {
      return false
    }
    this.state.templates.splice(idx, 1)
    await this.save()
    return true
  }

  save(): Promise<void> {
    const filePath = this.filePath
    if (!filePath) {
      return Promise.resolve()
    }
    const snapshot = JSON.stringify(this.state, null, 2)
    this.writeChain = this.writeChain.then(async () => {
      await mkdir(dirname(filePath), { recursive: true })
      const tmp = `${filePath}.${randomUUID().slice(0, 8)}.tmp`
      await writeFile(tmp, snapshot, 'utf8')
      await rename(tmp, filePath)
    })
    return this.writeChain
  }
}
