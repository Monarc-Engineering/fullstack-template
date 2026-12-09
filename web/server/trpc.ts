import { initTRPC, TRPCError } from '@trpc/server'
import { type NextRequest } from 'next/server'
import { getSession, type SessionUser } from '@/lib/session'

export interface TRPCContext {
  req: NextRequest
  session: SessionUser | null
}

export async function createTRPCContext({ req }: { req: NextRequest }): Promise<TRPCContext> {
  const session = await getSession()
  return { req, session }
}

const t = initTRPC.context<TRPCContext>().create()

export const router = t.router
export const createCallerFactory = t.createCallerFactory
export const publicProcedure = t.procedure
export const protectedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED' })
  }
  return next({ ctx: { ...ctx, session: ctx.session } })
})
