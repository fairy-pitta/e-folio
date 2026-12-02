// A fairy pitta as pixel art, facing right. Each letter is one pixel of COLORS.
export type Pose = 'stand' | 'blink' | 'crouch' | 'jump'

export const COLORS: Record<string, string> = {
  K: '#34343f', // black stripe and bill, lifted so it reads on a dark page
  C: '#b0602f', // chestnut crown
  Y: '#f1d99b', // buff brow and underparts
  W: '#fff3d6', // pale throat
  E: '#ffffff', // glint in the eye
  G: '#2f9a5f', // green back
  g: '#237a4b', // green in shade
  B: '#35a7f2', // blue wing and rump
  R: '#e2473d', // red belly
  P: '#d08f7c', // legs
}

const HEAD = [
  '........CCCCCC......',
  '.......CCCCCCCCC....',
  '......CYYYYYYYYY....',
  '......KKKKKEKKKKK...',
  '......KKKKKKYYYKKK..',
]
const BODY = [
  '......GGKKWWWWWW....',
  '.....GGGGYYYYYYY....',
  '....GGGGGGYYYYYY....',
  '...BBGGGGGGYYYYY....',
  '..BBBBGGGGGYYYYY....',
  '..BBBBBgGGGYYYYY....',
  '.gGBBKKggYYYYYY.....',
  'KKgg.KKRRRYYYY......',
  'KK....RRRRRY........',
]
// Off the ground the wing lifts behind the back.
const JUMP_BODY = [
  '.BB...GGKKWWWWWW....',
  '.BBBBGGGGYYYYYYY....',
  '..BBBBGGGGYYYYYY....',
  '...KBBBGGGGYYYYY....',
  '....KKGGGGGYYYYY....',
  '.....gGGGGGYYYYY....',
  '.gg.gggggYYYYYY.....',
  'KKgggggRRRYYYY......',
  'KK....RRRRRY........',
]
const EMPTY = '.'.repeat(20)
const LEG = '........P..P........'
const FOOT = '........PP.PP.......'

export const SPRITES: Record<Pose, string[]> = {
  stand: [...HEAD, ...BODY, LEG, LEG, FOOT],
  blink: [...HEAD.map((row) => row.replace('E', 'K')), ...BODY, LEG, LEG, FOOT],
  // Two pixels lower, with its legs folded.
  crouch: [EMPTY, EMPTY, ...HEAD, ...BODY, FOOT],
  jump: [...HEAD, ...JUMP_BODY, '.......P..P.........', '......P..P..........', EMPTY],
}

export const SPRITE_WIDTH = 20
export const SPRITE_HEIGHT = 17
