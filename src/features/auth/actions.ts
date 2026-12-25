'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { isApiError } from '../../shared/api/api-error'
import { serverFetch } from '../../shared/api/server-fetch'
import { tokenResponseSchema } from './dto/auth.dto'
import { loginSchema } from './model/auth.schema'
import { decodeSession, TOKEN_COOKIE } from './session'

export type LoginState = {
  message?: string
  fieldErrors?: { email?: string; password?: string }
  values?: { email: string }
}

// Chỉ chuyển tiếp tới đường dẫn nội bộ (chặn ?redirect=https://trang-la.com)
function safeRedirect(value: FormDataEntryValue | null): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '')
  const password = String(formData.get('password') ?? '')

  const parsed = loginSchema.safeParse({ email, password })
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors
    return {
      fieldErrors: {
        email: flat.email?.[0],
        password: flat.password?.[0],
      },
      values: { email },
    }
  }

  let accessToken: string
  try {
    const res = await serverFetch('/api/auth/login', tokenResponseSchema, {
      method: 'POST',
      body: parsed.data,
    })
    accessToken = res.accessToken
  } catch (error) {
    if (isApiError(error)) {
      return { message: error.message, values: { email } }
    }
    throw error
  }

  const session = decodeSession(accessToken)
  ;(await cookies()).set(TOKEN_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: session?.expiresAt,
  })

  redirect(safeRedirect(formData.get('redirect')))
}

export async function logoutAction(): Promise<void> {
  ;(await cookies()).delete(TOKEN_COOKIE)
  redirect('/')
}