'use client'
import { useAccount, type Me } from './account'
export { forgetWork, type Me } from './account'
export { post, type Sent } from './post'

/** Who is signed in with a right to work: the control room, a rescuer or a field helper. For everybody else the answer is null. */
export function useStaff(): Me | null | undefined {
  const a = useAccount()
  return a === undefined ? undefined : a && a.role !== 'citizen' ? a : null
}
