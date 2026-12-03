type SpaceKey = Pick<KeyboardEvent, 'key' | 'repeat' | 'defaultPrevented' | 'isComposing' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>

/** A focused tile takes precedence over the selection. Other controls keep their normal Space action. */
export function screenForSpace(event: SpaceKey, selected: string | undefined, focusedTile: string | undefined, pageFocused: boolean, dialogOpen: boolean) {
  if (event.key !== ' ' || event.defaultPrevented || event.isComposing || event.repeat || dialogOpen) return
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  return focusedTile ?? (pageFocused ? selected : undefined)
}
