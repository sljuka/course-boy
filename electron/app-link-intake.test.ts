import { describe, expect, it, vi } from 'vitest'

import { appImageDesktopEntry, createAppLinkQueue, findAppLinkInArgv, isAcceptableAppLink } from './app-link-intake'

// SLJ-8: links reaching the app from outside it.
describe('findAppLinkInArgv', () => {
  it('finds the link among a launch’s arguments, wherever it is', () => {
    expect(findAppLinkInArgv(['/opt/Znamo/znamo', '--no-sandbox', 'znamo://import/abc'])).toBe('znamo://import/abc')
    expect(findAppLinkInArgv(['C:\\Znamo\\Znamo.exe', 'ZNAMO://import/abc'])).toBe('ZNAMO://import/abc')
    expect(findAppLinkInArgv(['/opt/Znamo/znamo', '--user-data-dir=/tmp/x', '.'])).toBeNull()
  })

  // SLJ-151: a crafted link can't carry anything along, and nothing else in
  // a launch's arguments is ever taken.
  it('takes only a plain link, never one carrying more', () => {
    for (const crafted of [
      'znamo://import/abc" --inspect=9229',
      'znamo://import/abc --user-data-dir=/tmp/evil',
      'znamo://import/abc?then=x',
      'znamo://import/abc#x',
      'znamo://import/%22abc',
      'znamo://import/abc\n--x',
      `znamo://import/${'a'.repeat(600)}`,
      'znamo://',
    ]) {
      expect(isAcceptableAppLink(crafted)).toBe(false)
    }
    expect(
      findAppLinkInArgv(['C:\\Znamo\\Znamo.exe', '--profile=other', 'znamo://import/abc" --inspect=9229']),
    ).toBeNull()
    expect(isAcceptableAppLink('znamo://course/thys2vej6my5mpxt/lesson/lesson-01')).toBe(true)
  })
})

describe('createAppLinkQueue', () => {
  it('keeps links until taken, once each, and says when one arrives', () => {
    const notify = vi.fn()
    const queue = createAppLinkQueue(notify)
    queue.add({ newTab: false, url: 'znamo://import/a' })
    queue.add({ newTab: true, url: 'znamo://lesson/b' })
    expect(notify).toHaveBeenCalledTimes(2)
    expect(queue.take()).toEqual([
      { newTab: false, url: 'znamo://import/a' },
      { newTab: true, url: 'znamo://lesson/b' },
    ])
    expect(queue.take()).toEqual([])
  })

  it('drops a link that is not plain', () => {
    const notify = vi.fn()
    const queue = createAppLinkQueue(notify)
    queue.add({ newTab: false, url: 'znamo://import/abc" --inspect' })
    queue.add({ newTab: false, url: 'https://example.com' })
    expect(queue.take()).toEqual([])
    expect(notify).not.toHaveBeenCalled()
  })

  it('keeps only the last few', () => {
    const queue = createAppLinkQueue(() => {})
    for (let index = 0; index < 15; index += 1) queue.add({ newTab: false, url: `znamo://lesson/l${index}` })
    expect(queue.take().map((request) => request.url)).toEqual(
      Array.from({ length: 10 }, (_, index) => `znamo://lesson/l${index + 5}`),
    )
  })
})

describe('appImageDesktopEntry', () => {
  it('opens znamo:// links with the AppImage, its path quoted', () => {
    const entry = appImageDesktopEntry('/home/ana/Apps/Znamo "new".AppImage')
    expect(entry).toContain('Exec="/home/ana/Apps/Znamo \\"new\\".AppImage" %u')
    expect(entry).toContain('MimeType=x-scheme-handler/znamo;')
  })
})
