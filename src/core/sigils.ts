/**
 * 24 original sigils: 6 outer shapes x 4 inner marks.
 * Each mark also has its own colour, so two sigils always differ in shape AND/OR in a mark that has
 * both a distinct glyph and a distinct colour (readable for colour-blind players).
 */
export const SHAPES = ['circle', 'triangle', 'square', 'diamond', 'hexagon', 'star'] as const
export const MARKS = ['dot', 'bar', 'cross', 'ring'] as const
export type Shape = (typeof SHAPES)[number]
export type Mark = (typeof MARKS)[number]

export const MARK_COLOR: Record<Mark, string> = {
  dot: '#38bdf8',
  bar: '#fbbf24',
  cross: '#fb7185',
  ring: '#a78bfa',
}

export interface Sigil {
  id: number
  shape: Shape
  mark: Mark
  color: string
  name: string
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export const SIGILS: readonly Sigil[] = SHAPES.flatMap((shape, si) =>
  MARKS.map((mark, mi) => ({
    id: si * MARKS.length + mi,
    shape,
    mark,
    color: MARK_COLOR[mark],
    name: `${cap(mark)} ${cap(shape)}`,
  })),
)
