import { useMemo } from 'react'
import { useAppStore } from '@/store/index'
import { useWorkflowSelectionStore } from './workflow-presets'
import { useActiveRepo, useRepos } from '@/store/repos/use-repository-catalog'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'

export function useWorkflowTarget(activeWorktreeId: string | null, activePath?: string) {
  const repos = useRepos()
  const activeRepo = useActiveRepo()
  const targetRepoId = useWorkflowSelectionStore((s) => s.targetRepoId)
  const targetFolderId = useWorkflowSelectionStore((s) => s.targetFolderId)
  const targetDir = useWorkflowSelectionStore((s) => s.targetDir)
  const setTarget = useWorkflowSelectionStore((s) => s.setTarget)
  const folders = useAppStore(selectFolderWorkspaces)
  const selectedFolder = folders.find((folder) =>
    targetFolderId
      ? folder.id === targetFolderId
      : !targetRepoId &&
        (targetDir
          ? folder.folderPath === targetDir
          : folderWorkspaceKey(folder.id) === activeWorktreeId)
  )

  const selectedRepo = useMemo(() => {
    if (selectedFolder) {
      return null
    }
    if (targetRepoId) {
      return repos.find((r) => r.id === targetRepoId) ?? null
    }
    if (targetDir) {
      return repos.find((r) => r.path === targetDir) ?? null
    }
    return activeRepo ?? null
  }, [activeRepo, repos, selectedFolder, targetDir, targetRepoId])

  const rootPath =
    selectedFolder?.folderPath ?? targetDir ?? activePath ?? selectedRepo?.path ?? null
  const connectionId = selectedRepo?.connectionId ?? selectedFolder?.connectionId ?? undefined

  return { selectedRepo, selectedFolder, rootPath, connectionId, setTarget }
}
