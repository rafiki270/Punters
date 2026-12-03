import { config } from './config.ts'
import { buildServer } from './app.ts'
import { addresses } from './ops/system.ts'
import { soleVenueId } from './store/venue.ts'

const server = await buildServer()
if (config.mode === 'selfhosted') soleVenueId(server.app.db)
await server.http.listen({ port: config.port, host: config.host })

const local = `http://localhost${config.port === 80 ? '' : `:${config.port}`}`
console.log(`Punters ${config.version} (${config.mode})`)
console.log(`  Admin:  ${local}/`)
for (const address of addresses()) console.log(`  On TVs: ${address}/tv`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void server.close().then(() => process.exit(0))
  })
}
