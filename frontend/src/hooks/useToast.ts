import { useState, useCallback } from 'react'

export interface ToastData {
  id: string
  title: string
  description?: string
  variant?: 'default' | 'destructive'
}

let listeners: Array<(toasts: ToastData[]) => void> = []
let toasts: ToastData[] = []

function emit() {
  listeners.forEach((l) => l([...toasts]))
}

export function toast(data: Omit<ToastData, 'id'>) {
  const id = Math.random().toString(36).slice(2)
  toasts = [...toasts, { ...data, id }]
  emit()
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id)
    emit()
  }, 5000)
}

export function useToastState() {
  const [state, setState] = useState<ToastData[]>([])

  const subscribe = useCallback(() => {
    listeners.push(setState)
    setState([...toasts])
    return () => {
      listeners = listeners.filter((l) => l !== setState)
    }
  }, [])

  return { subscribe, state }
}

export function dismiss(id: string) {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}
