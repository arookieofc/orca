import { useAppStore } from '@/store/index'
import { useWorkflowSelectionStore, workflowTargetKey } from './workflow-selection-store'
import { useActiveRepo, useRepos } from '@/store/repos/use-repository-catalog'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { getFolderWorkspaceHostId } from '../../../../shared/folder-workspaces/folder-workspace-host-id'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../../shared/execution-host/execution-host'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'

export function useWorkflowTarget() {
  const repos = useRepos()
  const activeRepo = useActiveRepo()
  const activeWorktree = useActiveWorktree()
  const targetRepoId = useWorkflowSelectionStore((s) => s.targetRepoId)
  const targetFolderId = useWorkflowSelectionStore((s) => s.targetFolderId)
  const targetDir = useWorkflowSelectionStore((s) => s.targetDir)
  const targetHost = useWorkflowSelectionStore((s) => s.targetHostId)
  const setTarget = useWorkflowSelectionStore((s) => s.setTarget)
  const folders = useAppStore(selectFolderWorkspaces)
  const groups = useAppStore((s) => s.projectGroups)
  const host = targetHost ?? activeWorktree?.hostId ?? LOCAL_EXECUTION_HOST_ID
  const selectedFolder = !targetRepoId
    ? folders.find(
        (f) =>
          getFolderWorkspaceHostId(f, groups) === host &&
          (targetFolderId
            ? f.id === targetFolderId
            : targetDir
              ? f.folderPath === targetDir
              : folderWorkspaceKey(f.id) === activeWorktree?.id)
      )
    : undefined
  const selectedRepo =
    selectedFolder || targetFolderId
      ? null
      : targetRepoId || targetDir
        ? (repos.find(
            (r) =>
              getRepoExecutionHostId(r) === host &&
              (targetRepoId ? r.id === targetRepoId : r.path === targetDir)
          ) ?? null)
        : activeRepo
  const rootPath =
    selectedFolder?.folderPath ??
    (targetRepoId || targetFolderId
      ? selectedRepo?.path
      : (targetDir ?? activeWorktree?.path ?? selectedRepo?.path)) ??
    null
  const connectionId = selectedRepo?.connectionId ?? selectedFolder?.connectionId ?? undefined
  const scopeKey = selectedRepo
    ? workflowTargetKey(getRepoExecutionHostId(selectedRepo), 'repo', selectedRepo.id)
    : selectedFolder
      ? workflowTargetKey(host, 'folder', selectedFolder.id)
      : workflowTargetKey(host, 'path', rootPath ?? '')
  const executionHost = selectedRepo ? getRepoExecutionHostId(selectedRepo) : host
  return {
    activeWorktree,
    selectedRepo,
    selectedFolder,
    rootPath,
    connectionId,
    setTarget,
    scopeKey,
    host: executionHost
  }
}
