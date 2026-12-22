// Deployment-specific configuration. The complete upstream sample is in uptime.config.full.ts.
import type { MaintenanceConfig, PageConfig, WorkerConfig } from './types/config'

const pageConfig: PageConfig = { title: 'Service Status' }
const workerConfig: WorkerConfig = { monitors: [] }
const maintenances: MaintenanceConfig[] = []

export { maintenances, pageConfig, workerConfig }
