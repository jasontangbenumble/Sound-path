import { useLayoutEffect, useRef, useState } from 'react'
import { useExhibitStore } from '../store/useExhibitStore'
import type { Memory } from './memories'

interface Props {
  item: Memory
  onClose: () => void
}

export default function MemoryEditor({ item, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  useLayoutEffect(() => {
    const editor = ref.current!
    const viewport = window.visualViewport
    // Mobile keyboards shrink the visual viewport without necessarily changing
    // CSS vh/dvh. Anchor the modal to the visible rectangle, leaving controls fixed.
    function fit() {
      editor.style.setProperty('--visible-top', (viewport?.offsetTop ?? 0) + 'px')
      editor.style.setProperty('--visible-height', (viewport?.height ?? window.innerHeight) + 'px')
      const active = document.activeElement
      if (active instanceof HTMLElement && editor.contains(active)) {
        const body = editor.querySelector('.ct-fields')!
        const box = body.getBoundingClientRect()
        const field = active.getBoundingClientRect()
        if (field.bottom > box.bottom) body.scrollTop += field.bottom - box.bottom
        if (field.top < box.top) body.scrollTop -= box.top - field.top
      }
    }
    editor.showModal()
    fit()
    viewport?.addEventListener('resize', fit)
    viewport?.addEventListener('scroll', fit)
    window.addEventListener('resize', fit)
    return () => {
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
      window.removeEventListener('resize', fit)
      editor.close()
    }
  }, [])

  return (
    <dialog ref={ref} className="ct-editor" aria-label="编辑回忆"
      onCancel={e => { e.preventDefault(); if (!saving) onClose() }}>
      <form onSubmit={async e => {
        e.preventDefault()
        if (saving) return
        const data = new FormData(e.currentTarget)
        setSaving(true)
        setFailed(false)
        try {
          await useExhibitStore.getState().updateExhibit(item.id, {
            title: String(data.get('title')).trim() || '未命名回忆',
            date: String(data.get('date')).trim(),
            story: String(data.get('story')).trim(),
          })
          onClose()
        } catch {
          setFailed(true)
          setSaving(false)
        }
      }}>
        <div className="ct-edit-header">
          <button type="button" disabled={saving} onClick={onClose}>取消</button>
          <strong>编辑回忆</strong>
          <button type="submit" disabled={saving}>{saving ? '保存中…' : '保存手记'}</button>
        </div>
        {failed && <p role="alert">未能保存，请检查浏览器可用空间后重试。</p>}
        <div className="ct-fields">
          <label>标题<input name="title" defaultValue={item.title} maxLength={100} required /></label>
          <label>日期<input name="date" defaultValue={item.date} maxLength={40} placeholder="年.月.日" /></label>
          <label>回忆手记<textarea name="story" defaultValue={item.story} rows={5} placeholder="记下这一刻…" /></label>
        </div>
      </form>
    </dialog>
  )
}
