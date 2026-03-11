import { join } from 'node:path'

export const projectRoot = process.cwd()

export const resolveProjectPath = (...parts: string[]) => join(projectRoot, ...parts)

