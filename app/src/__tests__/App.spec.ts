import { beforeEach, describe, it, expect } from 'vitest'

import { flushPromises, mount } from '@vue/test-utils'
import App from '../App.vue'
import router from '../router'

const mountApp = () => mount(App, { global: { plugins: [router] } })

describe('App', () => {
  beforeEach(async () => {
    await router.push('/')
    await router.isReady()
  })

  it('greets the user', () => {
    const wrapper = mountApp()

    expect(wrapper.find('h1').text()).toBe('You did it!!!! Congratulations')
  })

  it('links to the home and about pages', () => {
    const wrapper = mountApp()

    const links = wrapper.findAll('nav a').map((link) => [link.text(), link.attributes('href')])
    expect(links).toEqual([
      ['Home', '/'],
      ['About', '/about'],
    ])
  })

  it('shows the welcome sections on the home page', () => {
    const wrapper = mountApp()

    expect(wrapper.find('main').text()).toContain('Documentation')
  })

  it('shows the about page after navigating to it', async () => {
    const wrapper = mountApp()

    await router.push('/about')
    await flushPromises()

    expect(wrapper.find('.about h1').text()).toBe('This is an about page')
    expect(wrapper.find('nav a.router-link-exact-active').text()).toBe('About')
  })
})
