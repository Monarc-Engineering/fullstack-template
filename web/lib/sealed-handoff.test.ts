// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createHandoff, seal } from './sealed-handoff'

describe('sealed handoff', () => {
  it('opens what was sealed to its key, and stays URL-safe', async () => {
    const handoff = await createHandoff()
    const sealed = await seal('ya29.token', handoff.key)
    expect(`${handoff.key}${sealed}`).toMatch(/^[\w.-]+$/)
    expect(sealed).not.toContain('ya29')
    await expect(handoff.open(sealed)).resolves.toBe('ya29.token')
  })

  it('rejects what was sealed to another key, or is not sealed at all', async () => {
    const [mine, theirs] = await Promise.all([createHandoff(), createHandoff()])
    await expect(mine.open(await seal('secret', theirs.key))).rejects.toThrow()
    await expect(mine.open('junk')).rejects.toThrow()
  })
})
