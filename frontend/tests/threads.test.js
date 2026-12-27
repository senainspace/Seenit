import assert from 'node:assert/strict'
import { test } from 'node:test'
import { threads } from '../src/threads.js'

test('answers follow the reply that started the conversation', () => {
  const rows = threads([
    { replyId: 1, parentId: null },
    { replyId: 2, parentId: null },
    { replyId: 3, parentId: 1, parentUsername: 'ada' },
    { replyId: 4, parentId: 3, parentUsername: 'can' },
    { replyId: 5, parentId: null },
  ])
  assert.deepEqual(rows.map((r) => [r.reply.replyId, r.nested, r.answers]),
    [[1, false, null], [3, true, null], [4, true, 'can'], [2, false, null], [5, false, null]])
})
