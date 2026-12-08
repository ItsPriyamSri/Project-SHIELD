import { useOutletContext } from 'react-router'
import type { Me } from '@shield/shared'
import type { words } from './words'

export type Ctx = { me: Me; w: ReturnType<typeof words> }
export const useCtx = () => useOutletContext<Ctx>()
