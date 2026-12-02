import { describe, expect, it } from 'vitest'
import { createPitta, poseOf, stepPitta } from './pitta'
import { COLORS, SPRITES, SPRITE_HEIGHT, SPRITE_WIDTH } from './pitta-sprite'

// A small repeatable random source.
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

describe('pitta sprite', () => {
  it.each(Object.entries(SPRITES))('%s_is_a_full_grid_of_known_colours', (_, rows) => {
    expect(rows).toHaveLength(SPRITE_HEIGHT)
    for (const row of rows) {
      expect(row).toHaveLength(SPRITE_WIDTH)
      for (const pixel of row) expect(pixel === '.' || pixel in COLORS).toBe(true)
    }
  })
})

describe('stepPitta', () => {
  it.each([SPRITE_WIDTH, 60, 220])('stays_inside_a_strip_%i_wide_and_never_below_ground', (width) => {
    const random = seeded(7)
    let bird = createPitta(width)
    for (let i = 0; i < 60 * 60; i++) {
      bird = stepPitta(bird, 1 / 60, width, random)
      expect(bird.x).toBeGreaterThanOrEqual(0)
      expect(bird.x).toBeLessThanOrEqual(width - SPRITE_WIDTH)
      expect(bird.y).toBeGreaterThanOrEqual(0)
    }
  })

  it('hops_both_ways_and_rests_between_hops', () => {
    const random = seeded(3)
    let bird = createPitta(220)
    const poses = new Set<string>()
    const directions = new Set<number>()
    for (let i = 0; i < 60 * 30; i++) {
      bird = stepPitta(bird, 1 / 60, 220, random)
      poses.add(poseOf(bird))
      if (bird.phase === 'air') directions.add(Math.sign(bird.to - bird.from))
    }
    expect([...poses].sort()).toEqual(['blink', 'crouch', 'jump', 'stand'])
    expect([...directions].sort()).toEqual([-1, 1])
  })
})
