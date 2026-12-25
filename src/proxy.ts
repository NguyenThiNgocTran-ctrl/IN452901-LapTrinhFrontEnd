import { NextResponse, type NextRequest } from 'next/server'
import { decodeSession, TOKEN_COOKIE } from './features/auth/session'

export function proxy(request: NextRequest) {
  const session = decodeSession(request.cookies.get(TOKEN_COOKIE)?.value, Date.now())

  if (!session) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', `${request.nextUrl.pathname}${request.nextUrl.search}`)
    return NextResponse.redirect(loginUrl)
  }

  if (request.nextUrl.pathname.startsWith('/admin') && session.role !== 'Admin') {
    return NextResponse.rewrite(new URL('/forbidden', request.url))
  }

  return NextResponse.next()
}

// matcher phải là hằng số (Next đọc lúc build) — đã khai báo sẵn
export const config = {
  matcher: ['/my-events/:path*', '/admin/:path*'],
}