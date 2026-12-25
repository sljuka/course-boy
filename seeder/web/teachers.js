// The admin's Teachers section on the seeder's page (SLJ-188): the teachers
// whose Znamo is paired with this seeder, a one-time pairing code for another,
// unpairing, and the codes removed while a teacher had asked for them, which
// their Znamo can't add again until allowed. Drawn from /api/state (kept.js
// passes each report on).
import { element, post, say } from './page.js'
import { shortCode, t, when } from './text.js'

const byId = (id) => document.getElementById(id)
let latest = null
let shown = false

const message = (key, bad = false) => say(byId('teachers-message'), key, { bad })

export function showTeachers(isShown) {
  shown = isShown
  byId('teachers-section').hidden = !isShown
  if (!isShown) byId('pair-code').hidden = true
}

export function renderTeachers(state = latest) {
  latest = state
  if (!shown || !latest) return
  const teachers = latest.teachers ?? []
  byId('teachers').replaceChildren(...teachers.map(teacherRow))
  byId('no-teachers').hidden = teachers.length > 0
  const removed = latest.removed ?? []
  byId('removed').replaceChildren(...removed.map(removedRow))
  byId('removed-section').hidden = removed.length === 0
}

function teacherRow(teacher) {
  const item = element('li')
  const top = element('div', 'row')
  const heading = element('span', 'heading')
  heading.append(element('span', 'name', t('teacher', { id: shortCode(teacher.publisher) })))
  top.append(heading)
  const unpair = element('button', 'quiet', t('unpair'))
  unpair.type = 'button'
  unpair.addEventListener('click', async () => {
    if (!window.confirm(t('confirmUnpair'))) return
    const { ok } = await post('api/unpair', { publisher: teacher.publisher })
    message(ok ? 'unpaired' : 'failed', !ok)
  })
  top.append(unpair)
  item.append(top, element('div', 'meta', `${t('paired', { when: when(teacher.pairedAt) })} · ${t('teacherCount', { count: teacher.count })}`))
  return item
}

function removedRow(entry) {
  const item = element('li')
  const top = element('div', 'row')
  const heading = element('span', 'heading')
  heading.append(element('span', 'name', shortCode(entry.code)))
  top.append(heading)
  const allow = element('button', 'quiet', t('allow'))
  allow.type = 'button'
  allow.addEventListener('click', async () => {
    const { ok } = await post('api/allow', { code: entry.code })
    message(ok ? 'allowed' : 'failed', !ok)
  })
  top.append(allow)
  item.append(top, element('div', 'meta', t('removedWhen', { when: when(entry.at) })))
  return item
}

byId('pair').addEventListener('click', async () => {
  const { body, ok, status } = await post('api/pair')
  if (!ok) {
    message(status === 409 ? 'notServing' : 'failed', true)
    return
  }
  message('')
  byId('pair-code-value').value = body.code
  byId('pair-code').hidden = false
  byId('pair-code-value').select()
})

byId('pair-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(byId('pair-code-value').value)
    message('copied')
  } catch {
    byId('pair-code-value').select()
  }
})
