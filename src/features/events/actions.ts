'use server'

import { updateTag } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { isApiError } from '../../shared/api/api-error'
import { serverFetch } from '../../shared/api/server-fetch'
import { getSession } from '../auth/session.server'
import { eventDtoSchema } from './dto/event.dto'
import { eventFormSchema, type EventFormInput } from './model/event-form.schema'
import { eventFormFieldFromDto, toCreateEventDto } from './model/event.mapper'

export type EventFormState = {
  message?: string
  fieldErrors?: Partial<Record<keyof EventFormInput, string>>
  values?: Record<string, string>
}

export async function createEventAction(_prev: EventFormState, formData: FormData): Promise<EventFormState> {
  const session = await getSession()
  if (session?.role !== 'Admin') {
    return { message: 'Chỉ Admin được tạo sự kiện.' }
  }

  const values: Record<string, string> = {
    title: String(formData.get('title') ?? ''),
    clubId: String(formData.get('clubId') ?? ''),
    description: String(formData.get('description') ?? ''),
    location: String(formData.get('location') ?? ''),
    startAt: String(formData.get('startAt') ?? ''),
    capacity: String(formData.get('capacity') ?? ''),
  }

  const rawStartAt = values.startAt.trim()
  const normalizedStartAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(rawStartAt)
    ? `${rawStartAt}:00+07:00`
    : rawStartAt

  const parsed = eventFormSchema.safeParse({
    ...values,
    startAt: normalizedStartAt,
    capacity: values.capacity === '' ? NaN : Number(values.capacity),
  })

  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors
    const fieldErrors: Partial<Record<keyof EventFormInput, string>> = {}
    for (const [key, messages] of Object.entries(flat)) {
      if (messages?.[0]) {
        fieldErrors[key as keyof EventFormInput] = messages[0]
      }
    }
    return { fieldErrors, values }
  }

  try {
    await serverFetch('/api/events', eventDtoSchema, {
      method: 'POST',
      body: toCreateEventDto(parsed.data),
      token: session.token,
    })
  } catch (error) {
    if (isApiError(error)) {
      const fieldErrors: Partial<Record<keyof EventFormInput, string>> = {}
      if (error.fieldErrors) {
        for (const [dtoField, message] of Object.entries(error.fieldErrors)) {
          const formField = eventFormFieldFromDto[dtoField as keyof typeof eventFormFieldFromDto]
          if (formField && message) {
            fieldErrors[formField] = Array.isArray(message) ? message[0] : message
          }
        }
      }
      return {
        message: error.message,
        fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
        values,
      }
    }
    throw error
  }

  updateTag('events')
  redirect('/admin/events')
}

// Mẫu: Server Action xoá sự kiện (kiểm quyền → gọi API → updateTag)
export async function deleteEventAction(eventId: string): Promise<void> {
  const session = await getSession()
  if (session?.role !== 'Admin') throw new Error('Chỉ Admin được xoá sự kiện.')
  await serverFetch(`/api/events/${eventId}`, undefined, { method: 'DELETE', token: session.token })
  updateTag('events')
}