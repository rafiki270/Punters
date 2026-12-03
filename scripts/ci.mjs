// Runs one check step. Going through Node keeps the fleet recipes identical on
// macOS, Linux and Windows, where PowerShell will not run npm's own wrapper.
import { execSync } from 'node:child_process'

const steps = {
  install: 'npm ci',
  typecheck: 'npm run typecheck',
  'typecheck-backend': 'npm run typecheck --workspace shared --workspace server',
  test: 'npm test',
  build: 'npm run build',
}
const command = steps[process.argv[2]]
if (!command) {
  console.error(`Unknown step. Use one of: ${Object.keys(steps).join(', ')}`)
  process.exit(2)
}
execSync(command, { stdio: 'inherit' })
