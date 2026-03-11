import { Elysia } from 'elysia'
import { cors } from '@elysiajs/cors'
import { apiRoutes } from './routes/api'
import { webRoutes } from './routes/web'

export const createApp = () =>
  new Elysia()
    .use(cors())
    .use(apiRoutes)
    .use(webRoutes)
