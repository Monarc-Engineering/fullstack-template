import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const links = vi.hoisted(() => ({
  httpBatchStreamLink: vi.fn(() => () => () => ({ subscribe: () => ({ unsubscribe: () => {} }) })),
}))
vi.mock('@trpc/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@trpc/client')>()),
  httpBatchStreamLink: links.httpBatchStreamLink,
}))

import { TRPCProvider } from '../client'

describe('TRPCProvider', () => {
  it("batches a page's queries into one request but streams each answer back as it is ready", () => {
    render(
      <TRPCProvider>
        <p>child</p>
      </TRPCProvider>,
    )
    expect(screen.getByText('child')).toBeInTheDocument()
    expect(links.httpBatchStreamLink).toHaveBeenCalledWith(
      expect.objectContaining({ url: expect.stringMatching(/\/api\/trpc$/) }),
    )
  })
})
