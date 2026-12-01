import type { RelayTemplate } from '../../../shared/node-relay/node-relay-types'

const SEED_TS = 1_732_600_000_000

export const BUILTIN_RELAY_TEMPLATES: RelayTemplate[] = [
  {
    id: 'tpl-research-code-verify',
    name: '调研 → 编码 → 可信验收',
    description: '先由远端调研节点出方案，再由编码节点实现，最后可信验收（失败自动打回编码重做）。',
    builtin: true,
    maxHops: 6,
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
    stages: [
      {
        id: 'research',
        name: '1. 方案调研',
        executor: 'remote-mq',
        topic: 'research',
        instruction: '梳理实现背景、约束与可行方案，只交出清晰结论与关键文件路径。',
        leaseSeconds: 900,
        maxAttempts: 2,
        onFail: 'pause_for_human'
      },
      {
        id: 'code',
        name: '2. 编码实现',
        executor: 'remote-mq',
        topic: 'code',
        instruction: '结合上一步结论完成实现，并在 summary 中列出修改点与自检情况。',
        leaseSeconds: 1800,
        maxAttempts: 3,
        onFail: 'pause_for_human'
      },
      {
        id: 'verify',
        name: '3. 可信验收',
        executor: 'remote-mq',
        topic: 'verify',
        instruction: '在可信节点执行验收标准；失败则填写原因以便自动打回编码步重做。',
        leaseSeconds: 900,
        maxAttempts: 2,
        onFail: 'reject_to_step',
        rejectTargetStageId: 'code'
      }
    ]
  },
  {
    id: 'tpl-single-custom',
    name: '单步定向外包',
    description: '单节点领走、完成即结束，适合简单独立的云端执行任务。',
    builtin: true,
    maxHops: 3,
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
    stages: [
      {
        id: 'single',
        name: '1. 单步执行',
        executor: 'remote-mq',
        topic: 'code',
        instruction: '按目标独立完成任务并交出最终结果摘要与产物。',
        leaseSeconds: 1800,
        maxAttempts: 3,
        onFail: 'pause_for_human'
      }
    ]
  }
]
