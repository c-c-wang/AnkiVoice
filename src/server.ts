import { createApp } from './app'
import { loadConfig } from './services/config-service'
import { logStartup, getBootstrapPayload } from './services/bootstrap-service'

const config = await loadConfig()
const app = createApp()

app.listen({
  hostname: config.app.host,
  port: config.app.port
})

await logStartup()

const payload = await getBootstrapPayload()

console.log(
  `${payload.config.app.projectName} is running at http://${config.app.host === '0.0.0.0' ? '127.0.0.1' : config.app.host}:${config.app.port}`
)
