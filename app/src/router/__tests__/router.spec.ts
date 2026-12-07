import { beforeEach, describe, it, expect } from 'vitest'

import router from '../index'
import HomeView from '../../views/HomeView.vue'

describe('router', () => {
  beforeEach(async () => {
    await router.push('/')
  })

  it('declares the home and about routes', () => {
    const names = router.getRoutes().map((route) => route.name)

    expect(names).toEqual(expect.arrayContaining(['home', 'about']))
  })

  it('serves HomeView on /', () => {
    const route = router.resolve('/')

    expect(route.name).toBe('home')
    expect(route.matched[0]?.components?.default).toBe(HomeView)
  })

  it('resolves /about to the about route', () => {
    expect(router.resolve('/about').name).toBe('about')
  })

  it('navigates to /about', async () => {
    await router.push({ name: 'about' })

    expect(router.currentRoute.value.fullPath).toBe('/about')
  })

  it('matches no route for an unknown path', () => {
    expect(router.resolve('/does-not-exist').matched).toHaveLength(0)
  })
})
