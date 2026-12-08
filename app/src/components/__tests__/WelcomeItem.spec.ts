import { describe, it, expect } from 'vitest'

import { mount } from '@vue/test-utils'
import WelcomeItem from '../WelcomeItem.vue'

describe('WelcomeItem', () => {
  it('renders each slot in its dedicated place', () => {
    const wrapper = mount(WelcomeItem, {
      slots: {
        icon: '<svg class="test-icon" />',
        heading: 'My heading',
        default: '<p class="test-body">Some details</p>',
      },
    })

    expect(wrapper.find('i .test-icon').exists()).toBe(true)
    expect(wrapper.find('.details h3').text()).toBe('My heading')
    expect(wrapper.find('.details .test-body').text()).toBe('Some details')
  })

  it('renders an empty item when no slot is provided', () => {
    const wrapper = mount(WelcomeItem)

    expect(wrapper.find('.item').exists()).toBe(true)
    expect(wrapper.find('.details h3').text()).toBe('')
  })
})
