import { afterEach, describe, it, expect, vi } from 'vitest'

import { mount } from '@vue/test-utils'
import TheWelcome from '../TheWelcome.vue'
import WelcomeItem from '../WelcomeItem.vue'

describe('TheWelcome', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the five welcome sections in order', () => {
    const wrapper = mount(TheWelcome)

    const headings = wrapper.findAllComponents(WelcomeItem).map((item) => item.find('h3').text())
    expect(headings).toEqual(['Documentation', 'Tooling', 'Ecosystem', 'Community', 'Support Vue'])
  })

  it('opens every external link in a new tab safely', () => {
    const wrapper = mount(TheWelcome)

    const externalLinks = wrapper.findAll('a[href^="https://"]')
    expect(externalLinks.length).toBeGreaterThan(0)
    for (const link of externalLinks) {
      expect(link.attributes('target')).toBe('_blank')
      expect(link.attributes('rel')).toContain('noopener')
    }
  })

  it('asks the dev server to open the README when its link is clicked', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response())
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = mount(TheWelcome)

    const readmeLink = wrapper.findAll('a').find((link) => link.text() === 'README.md')
    expect(readmeLink).toBeDefined()
    await readmeLink!.trigger('click')

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/__open-in-editor?file=README.md')
  })
})
