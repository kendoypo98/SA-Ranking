// A readable random password for temporary accounts: no look-alike characters (0/O, 1/l/I), always
// containing a lower-case letter, an upper-case letter and a digit, drawn from the browser's secure RNG.
const LOWER = 'abcdefghjkmnpqrstuvwxyz'
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGIT = '23456789'
const ALL = LOWER + UPPER + DIGIT

const secureRandom = () => crypto.getRandomValues(new Uint32Array(1))[0]

/** Uniform integer in [0, n) with no modulo bias (rejection sampling). */
function randInt(n, rand) {
  const limit = Math.floor(0x100000000 / n) * n
  let v
  do v = rand() >>> 0
  while (v >= limit)
  return v % n
}
const pick = (set, rand) => set[randInt(set.length, rand)]

export function generatePassword(length = 14, rand = secureRandom) {
  const chars = [pick(LOWER, rand), pick(UPPER, rand), pick(DIGIT, rand)]
  while (chars.length < length) chars.push(pick(ALL, rand))
  for (let i = chars.length - 1; i > 0; i--) { // Fisher-Yates shuffle
    const j = randInt(i + 1, rand)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}
