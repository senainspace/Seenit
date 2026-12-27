/**
 * Orders replies (oldest first) as conversations: each reply is followed by its answers, indented once.
 * `answers` names the person when the answer is not simply to the reply at the top.
 */
export function threads(replies) {
  const top = new Map() // replyId -> the reply its conversation started with
  const groups = new Map()
  for (const r of replies) {
    const start = top.get(r.parentId) ?? r.replyId
    top.set(r.replyId, start)
    const nested = start !== r.replyId
    if (!nested) groups.set(start, [])
    groups.get(start).push({ reply: r, nested, answers: nested && r.parentId !== start ? r.parentUsername : null })
  }
  return [...groups.values()].flat()
}
