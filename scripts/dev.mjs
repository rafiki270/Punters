// Starts the server and the web app together for development.
// Server: http://localhost:4400 (restarts on change). Web: http://localhost:4401 (hot reload).
import { spawn } from 'node:child_process'

const run = (args, cwd) => spawn(process.execPath, args, { cwd, stdio: 'inherit', env: process.env })
const children = [
  run(['--watch', '--watch-preserve-output', 'src/index.ts'], 'server'),
  run(['../node_modules/vite/bin/vite.js'], 'web'),
]
const stop = () => children.forEach((child) => child.kill())
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
children.forEach((child) => child.on('exit', stop))
