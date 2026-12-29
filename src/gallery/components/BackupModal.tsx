import { useRef, useState } from 'react'
import { Archive, Download, FileJson, FolderArchive, RotateCcw, Upload, X } from 'lucide-react'
import {
  exportGalleryAsJson,
  exportGalleryAsZip,
  importGalleryBackupFile,
} from '../exhibits/exhibitStorage'
import { useExhibitStore } from '../store/useExhibitStore'
import { useGalleryStore, type GalleryPreferences } from '../store/useGalleryStore'

interface BackupModalProps {
  open: boolean
  onClose: () => void
}

/**
 * 展厅本地持久化、重置默认展品与完整备份（.zip / .json 导出 & 一键导入恢复）弹窗
 */
export function BackupModal({ open, onClose }: BackupModalProps) {
  const exhibitsCount = useExhibitStore((s) => s.exhibits.length)
  const reloadFromDB = useExhibitStore((s) => s.reloadFromDB)
  const resetDefaultExhibits = useExhibitStore((s) => s.resetDefaultExhibits)
  const showToast = useExhibitStore((s) => s.showToast)

  const getPreferencesSnapshot = useGalleryStore((s) => s.getPreferencesSnapshot)
  const applyPreferences = useGalleryStore((s) => s.applyPreferences)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!open) return null

  const handleExportZip = async () => {
    setBusy(true)
    setErrorMsg(null)
    try {
      const prefs = getPreferencesSnapshot()
      const count = await exportGalleryAsZip(prefs as unknown as Record<string, unknown>)
      showToast(`已导出完整展厅 ZIP 备份（含 ${count} 幅回忆画作）`)
    } catch {
      setErrorMsg('导出 ZIP 失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  const handleExportJson = async () => {
    setBusy(true)
    setErrorMsg(null)
    try {
      const prefs = getPreferencesSnapshot()
      const count = await exportGalleryAsJson(prefs as unknown as Record<string, unknown>)
      showToast(`已导出便携单文件 JSON 备份（含 ${count} 幅回忆画作）`)
    } catch {
      setErrorMsg('导出 JSON 失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  const handleImportFile = async (file: File) => {
    setBusy(true)
    setErrorMsg(null)
    try {
      const { importedCount, preferences } = await importGalleryBackupFile(file, importMode)
      if (preferences) {
        applyPreferences(preferences as Partial<GalleryPreferences>)
      }
      await reloadFromDB()
      showToast(`已成功导入恢复 ${importedCount} 幅记忆画作与展厅布局`)
      onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '备份文件解析失败')
    } finally {
      setBusy(false)
    }
  }

  const handleResetDefault = async () => {
    setBusy(true)
    setErrorMsg(null)
    try {
      await resetDefaultExhibits()
      setConfirmReset(false)
      onClose()
    } catch {
      setErrorMsg('重置默认展品失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div className="gallery-glass relative w-full max-w-lg overflow-hidden rounded-3xl text-cream-100">
        <div className="flex items-center justify-between border-b border-cream-200/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Archive className="h-4 w-4 text-amberwarm" />
            <h2 className="font-serif text-base tracking-[0.14em] text-cream-50">
              记忆馆藏 · 本地备份与重置
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmReset(false)
              onClose()
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full text-cream-200/70 transition hover:bg-white/10 hover:text-cream-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-xs">
          {/* 当前 IndexedDB 持久化状态 */}
          <div className="flex items-center justify-between rounded-2xl border border-cream-200/10 bg-black/25 px-4 py-3">
            <div>
              <p className="font-medium text-cream-50">IndexedDB 本地持久化已开启</p>
              <p className="mt-0.5 text-[11px] text-cream-200/60">
                所有替换或上传的照片 Blob、宽高比、3D 坐标与法线、画框配置、音频及回忆文字均持久保存，刷新不丢失。
              </p>
            </div>
            <span className="ml-3 shrink-0 rounded-full bg-amberwarm/20 px-3 py-1 font-mono text-xs text-amberwarm">
              {exhibitsCount} 幅
            </span>
          </div>

          {/* 导出整个回忆展厅备份 */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-cream-200/80">
              导出整个回忆展厅备份
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExportZip()}
                className="flex items-center gap-3 rounded-2xl border border-amberwarm/35 bg-amberwarm/12 p-3.5 text-left transition hover:bg-amberwarm/22 disabled:opacity-50"
              >
                <FolderArchive className="h-5 w-5 shrink-0 text-amberwarm" />
                <div>
                  <div className="flex items-center gap-1.5 font-medium text-[#ffebc9]">
                    导出 .zip 完整包
                    <Download className="h-3 w-3" />
                  </div>
                  <div className="mt-0.5 text-[10px] text-cream-200/60">
                    推荐 · 含 photos/、audio/ 与 manifest.json
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExportJson()}
                className="flex items-center gap-3 rounded-2xl border border-cream-200/15 bg-black/20 p-3.5 text-left transition hover:border-amberwarm/45 hover:bg-white/5 disabled:opacity-50"
              >
                <FileJson className="h-5 w-5 shrink-0 text-amberwarm" />
                <div>
                  <div className="flex items-center gap-1.5 font-medium text-cream-50">
                    导出 .json 单文件
                    <Download className="h-3 w-3" />
                  </div>
                  <div className="mt-0.5 text-[10px] text-cream-200/60">
                    照片与布局全部内嵌于单个 JSON 文件
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* 导入恢复 */}
          <div className="space-y-2.5 border-t border-cream-200/10 pt-4">
            <div className="flex items-center justify-between">
              <span className="font-medium text-cream-200/80">导入恢复展厅备份（.zip / .json）</span>
              <div className="flex items-center gap-1 rounded-full border border-cream-200/15 bg-black/25 p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={`rounded-full px-2.5 py-0.5 transition ${
                    importMode === 'replace'
                      ? 'bg-amberwarm/25 text-[#ffebc9]'
                      : 'text-cream-200/60 hover:text-cream-100'
                  }`}
                >
                  覆盖恢复
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className={`rounded-full px-2.5 py-0.5 transition ${
                    importMode === 'merge'
                      ? 'bg-amberwarm/25 text-[#ffebc9]'
                      : 'text-cream-200/60 hover:text-cream-100'
                  }`}
                >
                  合并追加
                </button>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,.json,application/zip,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void handleImportFile(f)
                e.target.value = ''
              }}
            />

            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-cream-200/25 bg-black/20 py-3.5 text-cream-100 transition hover:border-amberwarm/60 hover:bg-amberwarm/10 disabled:opacity-50"
            >
              <Upload className="h-4 w-4 text-amberwarm" />
              <span>{busy ? '正在处理备份文件…' : '选择本地 .zip 或 .json 备份文件导入恢复'}</span>
            </button>
          </div>

          {/* 重置默认展品 */}
          <div className="border-t border-cream-200/10 pt-4">
            {!confirmReset ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-medium text-cream-200/85">重置默认展品</span>
                  <p className="mt-0.5 text-[10px] text-cream-200/50">
                    清空两个展厅共享的照片与手记，恢复 3 幅示范作品
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmReset(true)}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl border border-red-400/25 bg-red-950/25 px-3 py-2 text-[11px] text-red-200/90 transition hover:border-red-400/50 hover:bg-red-950/45"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  重置默认展品
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-red-400/35 bg-red-950/35 p-3">
                <span className="text-[11px] text-red-100">
                  确认清空美术馆与圣诞树的共享馆藏，并恢复默认 3 幅示范作品？（建议先导出备份）
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-cream-200/20 px-2.5 py-1 text-[11px] text-cream-200 hover:bg-white/10"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResetDefault()}
                    className="rounded-lg bg-red-500/85 px-3 py-1 text-[11px] font-medium text-white hover:bg-red-500"
                  >
                    确认重置
                  </button>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-red-400/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
