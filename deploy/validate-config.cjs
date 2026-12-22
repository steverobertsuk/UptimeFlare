const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')

function validateConfig({ pageConfig, workerConfig, maintenances }, { requireMonitors = false } = {}) {
  const errors = []
  const monitors = workerConfig?.monitors
  if (!Array.isArray(monitors)) return ['workerConfig.monitors must be an array']
  if (requireMonitors && monitors.length === 0) errors.push('Configure at least one monitor before deploying')
  const ids = new Set()
  for (const [i, monitor] of monitors.entries()) {
    const label = 'Monitor #' + (i + 1)
    if (!monitor || typeof monitor !== 'object') { errors.push(label + ': must be an object'); continue }
    if (typeof monitor.id !== 'string' || !monitor.id.trim()) errors.push(label + ': id is required')
    else if (ids.has(monitor.id)) errors.push(label + ': duplicate id')
    else ids.add(monitor.id)
    if (typeof monitor.name !== 'string' || !monitor.name.trim()) errors.push(label + ': name is required')
    try {
      if (typeof monitor.target !== 'string') throw Error()
      if (monitor.method === 'TCP_PING') {
        const target = new URL('tcp://' + monitor.target)
        if (!target.hostname || !target.port || Number(target.port) < 1 || Number(target.port) > 65535 || target.username || target.password || target.search || target.hash || !['', '/'].includes(target.pathname)) throw Error()
      } else {
        if (typeof monitor.method !== 'string' || !/^[A-Z]+$/i.test(monitor.method)) throw Error()
        const target = new URL(monitor.target)
        if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) throw Error()
      }
    } catch { errors.push(label + ': invalid HTTP(S) or TCP target/method') }
    if (monitor.timeout !== undefined && (!Number.isInteger(monitor.timeout) || monitor.timeout <= 0)) errors.push(label + ': timeout must be a positive integer')
  }
  for (const list of Object.values(pageConfig?.group ?? {})) {
    if (!Array.isArray(list) || list.some(id => !ids.has(id))) errors.push('Status page group contains an unknown monitor ID')
  }
  if (!Array.isArray(maintenances)) errors.push('maintenances must be an array')
  else for (const item of maintenances) {
    if (!item || !Number.isFinite(new Date(item.start).getTime()) || (item.end !== undefined && (!Number.isFinite(new Date(item.end).getTime()) || new Date(item.end) < new Date(item.start)))) errors.push('Invalid maintenance dates')
    if (item?.monitors && (!Array.isArray(item.monitors) || item.monitors.some(id => !ids.has(id)))) errors.push('Maintenance contains an unknown monitor ID')
  }
  return errors
}

if (require.main === module) {
  const ts = require('typescript')
  const file = path.resolve('uptime.config.ts')
  // The config is trusted repository code, as it already executes during builds.
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true })
  if (source.diagnostics?.length) { console.error('Configuration contains TypeScript syntax errors'); process.exit(1) }
  const config = new Module(file, module)
  config.filename = file
  config.paths = module.paths
  config._compile(source.outputText, file)
  const errors = validateConfig(config.exports, { requireMonitors: process.argv.includes('--require-monitors') })
  if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
  console.log('Monitoring configuration validated.')
}
module.exports = { validateConfig }
