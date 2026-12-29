import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, ChevronLeft, ChevronRight, ImagePlus, Images, PencilLine,
  RefreshCw, Sparkles, Trash2, TreePine, X,
} from 'lucide-react'
import { isUserPhoto, useExhibitStore } from '../store/useExhibitStore'
import { displayMemories, type Memory, PAGE_SIZE } from './memories'
import GestureHUD from './GestureHUD'
import type { Pose } from './handPose'
import { TreeScene, type TreeControl } from './TreeScene'
import { useTreeTouch } from './useTreeTouch'
import MemoryEditor from './MemoryEditor'
import './tree.css'

type Selection = { id: string; pinched: boolean } | null

class CanvasBoundary extends Component<{ children: ReactNode; onFailure: () => void }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFailure() }
  render() { return this.state.failed ? null : this.props.children }
}

export default function ChristmasMemoryTree({ onExit }: { onExit: () => void }) {
  const exhibits = useExhibitStore(s => s.exhibits)
  const toast = useExhibitStore(s => s.toastMessage)
  const status = useExhibitStore(s => s.showToast)
  const photos = useMemo(() => exhibits.filter(isUserPhoto).reverse(), [exhibits])
  const [batch, setBatch] = useState(0)
  const page = Math.min(batch, Math.max(0, Math.ceil(photos.length / PAGE_SIZE) - 1))
  const cards = useMemo(() => displayMemories(photos, page), [photos, page])
  const [selection, select] = useState<Selection>(null)
  const current = cards.find(card => card.id === selection?.id)
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState('')
  const [albumOpen, setAlbumOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [flat, setFlat] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const album = useRef<HTMLDialogElement>(null)
  const control = useMemo<TreeControl>(() => ({
    yaw: 0, tilt: 0, nearest: null, dragging: false, hit: () => null,
  }), [])
  const touch = useTreeTouch({
    control, reading: !!current, blocked: !!busy || albumOpen || editorOpen,
    rotate, changeShape, pick, step,
  })

  function changeShape(next: boolean) {
    select(null)
    if (!next) control.tilt = 0
    setExpanded(next)
  }

  function rotate(dx: number, dy: number) {
    control.yaw += dx * 6.2
    const limit = expanded ? 1.5 : .32
    control.tilt = Math.max(-limit, Math.min(limit, control.tilt + dy * (expanded ? 3.4 : 1.15)))
  }

  function onPose(pose: Pose) {
    if (pose === 'pinch' && control.nearest) {
      select({ id: control.nearest, pinched: true })
    } else {
      select(prev => prev?.pinched ? null : prev)
      if (pose === 'fist' || pose === 'open') changeShape(pose === 'open')
    }
  }

  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !albumOpen && !busy && !editorOpen) select(null)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [albumOpen, busy, editorOpen])

  async function upload(files: File[]) {
    if (!files.length || busy) return
    select(null)
    setBatch(0)
    setBusy('正在将 ' + files.length + ' 张照片装入相框…')
    try {
      const { added, failed } = await useExhibitStore.getState().addPhotos(files)
      status('已添加 ' + added.length + ' 张照片' + (failed ? '，' + failed + ' 张未保存，请检查格式、存储空间或空余展墙' : '，美术馆已同步'))
      control.yaw = Math.round(control.yaw / (2 * Math.PI)) * 2 * Math.PI
      control.tilt = 0
    } catch {
      status('相册暂时无法写入，请检查浏览器的本地存储权限。')
    } finally {
      setBusy('')
    }
  }

  function add() {
    album.current?.close()
    input.current?.click()
  }

  function pick(id: string | null) {
    select(id ? { id, pinched: false } : null)
  }

  function step(delta: number) {
    const list = photos.length ? photos : cards
    const i = list.findIndex(c => c.id === current?.id)
    const next = (list.length + i + delta) % list.length
    setBatch(Math.floor(next / PAGE_SIZE))
    pick(list[next].id)
  }

  return (
    <section className="ct-space" aria-label="圣诞记忆树" data-reading={!!current} data-flat={flat}
      onDragOver={e => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false)
      }}
      onDrop={e => {
        e.preventDefault()
        setDragOver(false)
        void upload(Array.from(e.dataTransfer.files))
      }}>
      {flat ? (
        <div className="ct-flat">
          {current ? <button className="ct-flat-print" onClick={() => pick(null)}><img src={current.imageUrl} alt={current.title} /></button> : <>
            <p>此浏览器无法显示 3D，可在这里查看照片和手记。</p>
            <div className="ct-grid">{cards.map(card =>
              <button key={card.id} onClick={() => pick(card.id)}>
                <img loading="lazy" src={card.imageUrl} alt="" /><span>{card.title}</span>
              </button>)}
            </div>
          </>}
        </div>
      ) : <div className="ct-stage" {...touch}
        onWheel={e => { if (!current && Math.abs(e.deltaY) > 1) changeShape(e.deltaY > 0) }}
      >
        <CanvasBoundary onFailure={() => setFlat(true)}>
          <TreeScene control={control} cards={cards} expanded={expanded} selected={current?.id ?? null}
            paused={albumOpen || editorOpen} />
        </CanvasBoundary>
      </div>}
      <button className="ct-exit ct-glass" onClick={onExit} aria-label="返回声途">
        <ArrowLeft size={17}/><span>返回声途</span>
      </button>
      <button className="ct-add" disabled={!!busy} onClick={add} aria-label="添加照片" title="可一次多选多张照片">
        <ImagePlus size={17}/><span>添加照片</span>
      </button>
      <input hidden ref={input} type="file" multiple accept="image/*" aria-label="批量选择照片"
        onChange={e => { void upload(Array.from(e.target.files ?? [])); e.target.value = '' }} />

      <div className="ct-caption" aria-hidden="true">
        <div><span/>✦<span/></div>
        <em>Christmas<br/>Memories</em>
        <p>{photos.length ? '我的收藏 · ' + photos.length + ' 张照片' : '冬日来信 · 预设明信片'}</p>
      </div>
      <div className="ct-controls">
        <p className="ct-tips">拖动旋转 · 点击照片查看 · 滚轮切换形态</p>
        <p className="ct-touch-tips">单指旋转 · 双指开合 · 轻触看照片</p>
        <div className="ct-toggle ct-glass" role="group" aria-label="树形与星河">
          <button aria-pressed={!expanded} onClick={() => changeShape(false)}><TreePine size={16}/>聚拢</button>
          <button aria-pressed={expanded} onClick={() => changeShape(true)}><Sparkles size={16}/>绽放</button>
        </div>
      </div>
      <button className="ct-album ct-glass" aria-label={`我的照片，共 ${photos.length} 张`} onClick={() => { select(null); setAlbumOpen(true); album.current?.showModal() }}>
        <Images size={16}/><span className="ct-album-title">我的照片</span><span className="ct-album-short">相册</span><span className="ct-album-count" hidden={!photos.length}>{photos.length}</span>
      </button>

      {!flat && <GestureHUD suspended={editorOpen || albumOpen || !!busy || (!!current && !selection?.pinched)}
        onPose={onPose} onMove={(dx, dy) => { if (!selection) rotate(dx, dy) }} />}

      <aside className="ct-note ct-glass" aria-label="回忆手记" aria-hidden={!current} inert={!current}>
        {current && <MemoryNote key={current.id} item={current} step={photos.length === 1 ? undefined : step} add={add}
          edit={() => setEditorOpen(true)} pin={() => pick(current.id)} close={() => pick(null)} />}
      </aside>

      {current && editorOpen && <MemoryEditor item={current} onClose={() => setEditorOpen(false)} />}

      <dialog className="ct-library" ref={album} onClose={() => setAlbumOpen(false)} aria-label="我的照片">
        <div className="ct-line"><h2>我的照片 · {photos.length}</h2>
          <button aria-label="关闭相册" onClick={() => album.current?.close()}><X size={20}/></button>
        </div>
        <p>与拾光美术馆共享，保存在当前浏览器。可多选添加，长边自动压缩至 1024 像素以内。</p>
        {photos.length > PAGE_SIZE && <p>每组展示 24 张，点选照片即可切换到所在组。</p>}
        <div className="ct-grid">
          <button className="ct-import" onClick={add} disabled={!!busy}><ImagePlus size={23}/>添加照片</button>
          {photos.map((photo, i) =>
            <button key={photo.id} onClick={() => {
              setBatch(Math.floor(i / PAGE_SIZE))
              pick(photo.id)
              album.current?.close()
            }}>
              <img src={photo.thumbUrl} loading="lazy" alt=""/>
              <span>{photo.title}</span>
            </button>
          )}
        </div>
      </dialog>
      {(busy || toast) && <div className="ct-toast ct-glass" role="status">{busy || toast}</div>}
      {dragOver && <div className="ct-drop"><ImagePlus size={32}/>松开添加到两个展厅</div>}
    </section>
  )
}

function MemoryNote({ item, step, add, edit, pin, close }: {
  item: Memory; step?: (delta: number) => void; add: () => void; edit: () => void; pin: () => void; close: () => void
}) {
  const [mode, setMode] = useState<'read' | 'delete'>('read')
  const [saving, setSaving] = useState(false)
  const replacement = useRef<HTMLInputElement>(null)
  const store = useExhibitStore.getState()
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (body.current?.parentElement) body.current.parentElement.scrollTop = 0
  }, [item.id, mode])

  async function save(action: () => Promise<void>) {
    if (saving) return
    setSaving(true)
    try {
      await action()
      setMode('read')
    } catch {
      store.showToast('未保存，请检查图片或浏览器可用空间后重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div ref={body} className="ct-note-body">
      <div className="ct-line">
        <small>{item.sample ? '冬日明信片 · 预设' : '我的回忆'}</small>
        <button aria-label="收起回忆" onClick={close}><X size={18}/></button>
      </div>
      {mode === 'delete' ? (
        <>
          <p>确定从圣诞树和美术馆同时删除「{item.title}」及关联手记和音频吗？此操作无法撤销。</p>
          <div className="ct-actions">
            <button disabled={saving} onClick={() => void save(async () => { await store.deleteExhibit(item.id); close() })}>确认删除</button>
            <button onClick={() => setMode('read')}>取消</button>
          </div>
        </>
      ) : (
        <>
          <h2>{item.title}</h2>
          <time>{item.date || '未记录日期'}</time>
          <p>{item.story || '还没有手记，写下这张照片背后的故事吧。'}</p>
          <div className="ct-actions">
            {item.sample ? <button onClick={add}><ImagePlus size={15}/>添加自己的照片</button> : <>
              <button disabled={saving} onClick={() => { pin(); edit() }}><PencilLine size={14}/>编辑</button>
              <button disabled={saving} onClick={() => { pin(); replacement.current?.click() }}><RefreshCw size={14}/>替换</button>
              <button disabled={saving} onClick={() => { pin(); setMode('delete') }}><Trash2 size={14}/>删除</button>
              <input type="file" hidden ref={replacement} aria-label="选择替换照片" accept="image/*"
                onChange={e => {
                  const file = e.target.files?.[0]
                  if (file) void save(() => store.replaceExhibitPhoto(item.id, file))
                  e.target.value = ''
                }}/>
            </>}
          </div>
          {step && <div className="ct-line ct-pages">
            <button onClick={() => step(-1)}><ChevronLeft size={16}/>上一张</button>
            <button onClick={() => step(1)}>下一张<ChevronRight size={16}/></button>
          </div>}
        </>
      )}
    </div>
  )
}
